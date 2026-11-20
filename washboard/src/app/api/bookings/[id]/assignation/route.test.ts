import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

// Cloisonnement de l'attribution : le rendez-vous ET l'employé sont relus filtrés sur le washer_id du manager.
// Autre entreprise, employé inactif, employé déjà occupé ou identifiant invalide → refus, aucune écriture.

const RDV = '11111111-1111-4111-8111-111111111111'
const MEMBRE = '22222222-2222-4222-8222-222222222222'

type Appel = { table: string; op: string; filtres: Array<[string, unknown]> }
const appels: Appel[] = []
let rdvTrouve: Record<string, unknown> | null = null
let membreTrouve: { id: string; active: boolean } | null = null
let autresRdv: Array<Record<string, unknown>> = []

const admin = {
  from: (table: string) => {
    const appel: Appel = { table, op: 'select', filtres: [] }
    appels.push(appel)
    const chaine: Record<string, unknown> = {
      select: () => chaine,
      update: () => { appel.op = 'update'; return chaine },
      not: () => chaine,
      gte: () => chaine,
      lt: () => chaine,
      limit: () => chaine,
      neq: (champ: string, valeur: unknown) => { appel.filtres.push([`!${champ}`, valeur]); return chaine },
      eq: (champ: string, valeur: unknown) => { appel.filtres.push([champ, valeur]); return chaine },
      maybeSingle: async () => ({ data: table === 'bookings' ? rdvTrouve : membreTrouve, error: null }),
      // Lecture de liste (autres rendez-vous du laveur) ou écriture terminée.
      then: (ok: (v: unknown) => unknown) => ok({ data: appel.op === 'select' ? autresRdv : null, error: null }),
    }
    return chaine
  },
}

vi.mock('@/lib/requireManager', () => ({
  requireManager: async () => ({ ok: true, ctx: { admin, washerId: 'entreprise-A' } }),
}))

import { POST } from './route'

const ctx = (id: string) => ({ params: Promise.resolve({ id }) })
const requete = (corps: unknown) => new NextRequest(`http://localhost/api/bookings/${RDV}/assignation`, {
  method: 'POST', body: JSON.stringify(corps),
})
const ecritures = () => appels.filter(a => a.op === 'update')
const plage = (debut: string, fin: string) => ({ id: 'autre', scheduled_at: debut, ends_at: fin, assigned_member_id: MEMBRE })

beforeEach(() => {
  appels.length = 0
  rdvTrouve = { id: RDV, scheduled_at: '2026-11-21T12:30:00.000Z', ends_at: '2026-11-21T13:15:00.000Z' }
  membreTrouve = { id: MEMBRE, active: true }
  autresRdv = []
})

describe('POST /api/bookings/[id]/assignation', () => {
  it('attribue, avec les lectures et l’écriture filtrées sur l’entreprise du manager', async () => {
    const r = await POST(requete({ membreId: MEMBRE }), ctx(RDV))
    expect(r.status).toBe(200)
    for (const a of appels) expect(a.filtres).toContainEqual(['washer_id', 'entreprise-A'])
    expect(ecritures()).toHaveLength(1)
  })

  it('rendez-vous d’une autre entreprise → 404, rien d’écrit', async () => {
    rdvTrouve = null
    const r = await POST(requete({ membreId: MEMBRE }), ctx(RDV))
    expect(r.status).toBe(404)
    expect(ecritures()).toHaveLength(0)
  })

  it('employé d’une autre entreprise → 404, rien d’écrit', async () => {
    membreTrouve = null
    const r = await POST(requete({ membreId: MEMBRE }), ctx(RDV))
    expect(r.status).toBe(404)
    expect(ecritures()).toHaveLength(0)
  })

  it('employé désactivé → refusé, rien d’écrit', async () => {
    membreTrouve = { id: MEMBRE, active: false }
    const r = await POST(requete({ membreId: MEMBRE }), ctx(RDV))
    expect(r.status).toBe(404)
    expect(ecritures()).toHaveLength(0)
  })

  it('employé déjà occupé par un autre rendez-vous qui chevauche → 409, rien d’écrit', async () => {
    autresRdv = [plage('2026-11-21T12:00:00.000Z', '2026-11-21T13:00:00.000Z')]
    const r = await POST(requete({ membreId: MEMBRE }), ctx(RDV))
    expect(r.status).toBe(409)
    expect(ecritures()).toHaveLength(0)
  })

  it('un rendez-vous du même laveur qui se termine pile au début de celui-ci ne gêne pas', async () => {
    autresRdv = [plage('2026-11-21T11:30:00.000Z', '2026-11-21T12:30:00.000Z')]
    const r = await POST(requete({ membreId: MEMBRE }), ctx(RDV))
    expect(r.status).toBe(200)
    expect(ecritures()).toHaveLength(1)
  })

  it('identifiants qui ne sont pas des UUID → refus sans requête', async () => {
    expect((await POST(requete({ membreId: MEMBRE }), ctx('pas-un-uuid'))).status).toBe(404)
    expect((await POST(requete({ membreId: 'x' }), ctx(RDV))).status).toBe(400)
    expect((await POST(requete({ membreId: 42 }), ctx(RDV))).status).toBe(400)
    expect(appels).toHaveLength(0)
  })

  it('membreId null : retire l’attribution sans chercher d’employé ni d’occupation', async () => {
    const r = await POST(requete({ membreId: null }), ctx(RDV))
    expect(r.status).toBe(200)
    expect(appels.some(a => a.table === 'washer_members')).toBe(false)
    expect(ecritures()).toHaveLength(1)
  })
})
