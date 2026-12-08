import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

// Intervertir deux laveurs : réservé au manager, les deux rendez-vous sont relus filtrés sur son entreprise.
// Refusé si un rendez-vous est annulé/terminé, si les deux ont le même laveur, ou si un laveur est pris sur l'autre créneau.

const A = '11111111-1111-4111-8111-111111111111'
const B = '33333333-3333-4333-8333-333333333333'
const RYAN = '22222222-2222-4222-8222-222222222222'
const YANIS = '44444444-4444-4444-8444-444444444444'

type Ecriture = { id: unknown; valeurs: unknown }
const ecritures: Ecriture[] = []
const filtresLecture: Array<[string, unknown]> = []
let lignes: Array<Record<string, unknown>> = []
let autresRdv: Array<Record<string, unknown>> = []
let echouerSeconde = false

const admin = {
  from: (_table: string) => {
    let op = 'select'
    let valeurs: unknown = null
    let id: unknown = null
    let lecturePrincipale = false
    const chaine: Record<string, unknown> = {
      select: () => chaine,
      update: (v: unknown) => { op = 'update'; valeurs = v; return chaine },
      not: () => chaine,
      neq: () => chaine,
      gte: () => chaine,
      lt: () => chaine,
      limit: () => chaine,
      in: () => { lecturePrincipale = true; return chaine },
      eq: (champ: string, valeur: unknown) => {
        if (op === 'select') filtresLecture.push([champ, valeur])
        if (champ === 'id') id = valeur
        return chaine
      },
      then: (ok: (v: unknown) => unknown) => {
        if (op === 'update') {
          ecritures.push({ id, valeurs })
          const enEchec = echouerSeconde && ecritures.length === 2
          return ok({ data: null, error: enEchec ? { code: 'XX000' } : null })
        }
        return ok({ data: lecturePrincipale ? lignes : autresRdv, error: null })
      },
    }
    return chaine
  },
}

vi.mock('@/lib/requireManager', () => ({
  requireManager: async () => ({ ok: true, ctx: { admin, washerId: 'entreprise-A' } }),
}))
const synchroniser = vi.fn(async () => {})
vi.mock('@/lib/agendaEmploye', () => ({ synchroniserAttribution: (...a: unknown[]) => synchroniser(...(a as [])) }))

import { POST } from './route'

const ctx = (id: string) => ({ params: Promise.resolve({ id }) })
const requete = (corps: unknown) => new NextRequest(`http://localhost/api/bookings/${A}/intervertir`, { method: 'POST', body: JSON.stringify(corps) })
const rdv = (id: string, membre: string | null, extra: Record<string, unknown> = {}) => ({
  id, assigned_member_id: membre, status: 'confirmed', scheduled_at: '2026-12-09T09:00:00.000Z', ends_at: '2026-12-09T10:00:00.000Z', ...extra,
})

beforeEach(() => {
  ecritures.length = 0
  filtresLecture.length = 0
  synchroniser.mockClear()
  echouerSeconde = false
  lignes = [rdv(A, RYAN), rdv(B, YANIS)]
  autresRdv = []
})

describe('POST /api/bookings/[id]/intervertir', () => {
  it('échange les deux laveurs : A passe à Yanis, B passe à Ryan', async () => {
    const r = await POST(requete({ avecId: B }), ctx(A))
    expect(r.status).toBe(200)
    expect(ecritures).toEqual([
      { id: A, valeurs: { assigned_member_id: YANIS } },
      { id: B, valeurs: { assigned_member_id: RYAN } },
    ])
    expect(synchroniser).toHaveBeenCalledTimes(2)
  })

  it('lit les rendez-vous filtrés sur l’entreprise du manager', async () => {
    await POST(requete({ avecId: B }), ctx(A))
    expect(filtresLecture).toContainEqual(['washer_id', 'entreprise-A'])
  })

  it('rendez-vous d’une autre entreprise (introuvable à la lecture) → 404, rien d’écrit', async () => {
    lignes = [rdv(A, RYAN)]
    const r = await POST(requete({ avecId: B }), ctx(A))
    expect(r.status).toBe(404)
    expect(ecritures).toHaveLength(0)
  })

  it('même laveur sur les deux rendez-vous → 409', async () => {
    lignes = [rdv(A, RYAN), rdv(B, RYAN)]
    expect((await POST(requete({ avecId: B }), ctx(A))).status).toBe(409)
    expect(ecritures).toHaveLength(0)
  })

  it('un rendez-vous non attribué → 409 (il faut l’attribuer, pas l’intervertir)', async () => {
    lignes = [rdv(A, RYAN), rdv(B, null)]
    expect((await POST(requete({ avecId: B }), ctx(A))).status).toBe(409)
    expect(ecritures).toHaveLength(0)
  })

  it('un rendez-vous annulé ou terminé → 409', async () => {
    lignes = [rdv(A, RYAN), rdv(B, YANIS, { status: 'cancelled' })]
    expect((await POST(requete({ avecId: B }), ctx(A))).status).toBe(409)
    lignes = [rdv(A, RYAN, { status: 'done' }), rdv(B, YANIS)]
    expect((await POST(requete({ avecId: B }), ctx(A))).status).toBe(409)
    expect(ecritures).toHaveLength(0)
  })

  it('un laveur déjà pris sur l’autre créneau par un troisième rendez-vous → 409, rien d’écrit', async () => {
    // Un autre rendez-vous de Yanis chevauche le créneau de A : il ne peut pas le prendre.
    autresRdv = [{ id: 'autre', assigned_member_id: YANIS, scheduled_at: '2026-12-09T09:30:00.000Z', ends_at: '2026-12-09T10:30:00.000Z' }]
    const r = await POST(requete({ avecId: B }), ctx(A))
    expect(r.status).toBe(409)
    expect(ecritures).toHaveLength(0)
  })

  it('identifiants invalides ou identiques → 400/404, rien d’écrit', async () => {
    expect((await POST(requete({ avecId: 'pas-un-uuid' }), ctx(A))).status).toBe(400)
    expect((await POST(requete({ avecId: A }), ctx(A))).status).toBe(400)
    expect((await POST(requete({}), ctx(A))).status).toBe(400)
    expect((await POST(requete({ avecId: B }), ctx('pas-un-uuid'))).status).toBe(404)
    expect(ecritures).toHaveLength(0)
  })

  it('si la seconde écriture échoue, la première est remise comme avant (pas d’échange à moitié)', async () => {
    echouerSeconde = true
    const r = await POST(requete({ avecId: B }), ctx(A))
    expect(r.status).toBeGreaterThanOrEqual(500)
    expect(ecritures[ecritures.length - 1]).toEqual({ id: A, valeurs: { assigned_member_id: RYAN } })
  })
})
