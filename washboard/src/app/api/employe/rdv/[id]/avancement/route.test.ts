import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

// « Je suis arrivé » / « Lavage terminé » : le rendez-vous est retrouvé par la SESSION de l'employé, jamais par une valeur
// de la requête. Un rendez-vous qui n'est pas le sien, un compte désactivé ou une entreprise sans multi-laveurs → refus.

const RDV = '11111111-1111-4111-8111-111111111111'
const MEMBRE = '22222222-2222-4222-8222-222222222222'

let utilisateur: { id: string } | null = { id: 'user-1' }
let membre: { id: string; washer_id: string; name: string; active: boolean } | null = null
let entreprise: Record<string, unknown> | null = null
let rdvTrouve: Record<string, unknown> | null = null
const filtres: Array<[string, unknown]> = []
const ecritures: unknown[] = []

const admin = {
  from: (table: string) => {
    let op = 'select'
    const chaine: Record<string, unknown> = {
      select: () => chaine,
      update: (v: unknown) => { op = 'update'; ecritures.push(v); return chaine },
      eq: (champ: string, valeur: unknown) => { if (table === 'bookings' && op === 'select') filtres.push([champ, valeur]); return chaine },
      maybeSingle: async () => ({ data: table === 'washers' ? entreprise : rdvTrouve, error: null }),
      then: (ok: (v: unknown) => unknown) => ok({ data: null, error: null }),
    }
    return chaine
  },
}

vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth: { getUser: async () => ({ data: { user: utilisateur } }) } }) }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => admin }))
vi.mock('@/lib/membres', async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/membres')>()),
  membreDuUtilisateur: async () => membre,
}))
const notifier = vi.fn(async () => {})
vi.mock('@/lib/push', () => ({ notifierLaveur: (...a: unknown[]) => notifier(...(a as [])) }))

import { POST } from './route'

const ctx = (id: string) => ({ params: Promise.resolve({ id }) })
const requete = (corps: unknown) => new NextRequest(`http://localhost/api/employe/rdv/${RDV}/avancement`, { method: 'POST', body: JSON.stringify(corps) })

beforeEach(() => {
  utilisateur = { id: 'user-1' }
  membre = { id: MEMBRE, washer_id: 'entreprise-A', name: 'Yanis', active: true }
  entreprise = { plan: 'business', grandfathered: false, account_status: 'active' }
  rdvTrouve = { id: RDV, scheduled_at: '2026-12-09T09:00:00.000Z', client_name: 'Dupont', status: 'confirmed', arrivee_at: null, lavage_termine_at: null }
  filtres.length = 0; ecritures.length = 0; notifier.mockClear()
})

describe('POST /api/employe/rdv/[id]/avancement', () => {
  it('arrivée : enregistre l’heure et prévient le manager, un clic mène à la fiche du rendez-vous', async () => {
    const r = await POST(requete({ etape: 'arrive' }), ctx(RDV))
    expect(r.status).toBe(200)
    expect(ecritures).toHaveLength(1)
    expect(Object.keys(ecritures[0] as object)).toEqual(['arrivee_at'])
    expect(notifier).toHaveBeenCalledTimes(1)
    const [washerId, payload] = notifier.mock.calls[0] as unknown as [string, { title: string; url: string }]
    expect(washerId).toBe('entreprise-A')
    expect(payload.title).toContain('Yanis')
    expect(payload.url).toBe(`/dashboard/calendrier?rdv=${RDV}`)
  })

  it('cherche le rendez-vous filtré sur l’entreprise ET sur l’employé connecté', async () => {
    await POST(requete({ etape: 'arrive' }), ctx(RDV))
    expect(filtres).toContainEqual(['washer_id', 'entreprise-A'])
    expect(filtres).toContainEqual(['assigned_member_id', MEMBRE])
  })

  it('fin du lavage : garde la durée réelle et la donne au manager', async () => {
    rdvTrouve = { ...rdvTrouve, arrivee_at: new Date(Date.now() - 72 * 60_000).toISOString() }
    const r = await POST(requete({ etape: 'termine' }), ctx(RDV))
    const j = await r.json()
    expect(r.status).toBe(200)
    expect(j.duree_lavage_min).toBe(72)
    expect(ecritures[0]).toMatchObject({ duree_lavage_min: 72 })
    expect((notifier.mock.calls[0] as unknown as [string, { body: string }])[1].body).toContain('1 h 12')
  })

  it('fin du lavage sans arrivée signalée → 409, rien d’écrit ni notifié', async () => {
    const r = await POST(requete({ etape: 'termine' }), ctx(RDV))
    expect(r.status).toBe(409)
    expect(ecritures).toHaveLength(0)
    expect(notifier).not.toHaveBeenCalled()
  })

  it('double appui : rend l’état sans réécrire ni prévenir une seconde fois', async () => {
    rdvTrouve = { ...rdvTrouve, arrivee_at: '2026-12-09T09:05:00.000Z' }
    const r = await POST(requete({ etape: 'arrive' }), ctx(RDV))
    expect((await r.json()).deja).toBe(true)
    expect(ecritures).toHaveLength(0)
    expect(notifier).not.toHaveBeenCalled()
  })

  it('rendez-vous qui n’est pas le sien (ou d’une autre entreprise) → 404', async () => {
    rdvTrouve = null
    expect((await POST(requete({ etape: 'arrive' }), ctx(RDV))).status).toBe(404)
    expect(ecritures).toHaveLength(0)
  })

  it('rendez-vous annulé → 409', async () => {
    rdvTrouve = { ...rdvTrouve, status: 'cancelled' }
    expect((await POST(requete({ etape: 'arrive' }), ctx(RDV))).status).toBe(409)
  })

  it('non connecté → 401 ; pas un employé ou compte désactivé → 403', async () => {
    utilisateur = null
    expect((await POST(requete({ etape: 'arrive' }), ctx(RDV))).status).toBe(401)
    utilisateur = { id: 'user-1' }
    membre = null
    expect((await POST(requete({ etape: 'arrive' }), ctx(RDV))).status).toBe(403)
    membre = { id: MEMBRE, washer_id: 'entreprise-A', name: 'Yanis', active: false }
    expect((await POST(requete({ etape: 'arrive' }), ctx(RDV))).status).toBe(403)
    expect(ecritures).toHaveLength(0)
  })

  it('entreprise qui n’a plus le multi-laveurs → 403', async () => {
    entreprise = { plan: 'pro', grandfathered: false, account_status: 'active' }
    expect((await POST(requete({ etape: 'arrive' }), ctx(RDV))).status).toBe(403)
    expect(ecritures).toHaveLength(0)
  })

  it('étape inconnue → 400 ; identifiant invalide → 404', async () => {
    expect((await POST(requete({ etape: 'annule' }), ctx(RDV))).status).toBe(400)
    expect((await POST(requete({ etape: 'arrive' }), ctx('pas-un-uuid'))).status).toBe(404)
    expect(ecritures).toHaveLength(0)
  })
})
