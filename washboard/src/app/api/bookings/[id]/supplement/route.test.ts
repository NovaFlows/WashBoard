import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

// POST / DELETE /api/bookings/[id]/supplement : écrit sur le rendez-vous du laveur, prévient le client.

const C = '11111111-1111-4111-8111-111111111111'
const S2 = '22222222-2222-4222-8222-222222222222'
const S4 = '44444444-4444-4444-8444-444444444444'

let washer: Record<string, unknown> | null
let booking: Record<string, unknown> | null
let service: Record<string, unknown> | null
let ecritureAboutit: boolean
let verrouillee: boolean
let plafond: boolean
let lectures: { table: string; filtres: Record<string, unknown> }[] = []
let ecritures: { valeurs: Record<string, unknown>; filtres: Record<string, unknown> }[] = []

function faux() {
  return {
    auth: { getUser: async () => ({ data: { user: { id: 'user-1' } } }) },
    from: (table: string) => {
      const filtres: Record<string, unknown> = {}
      const b: Record<string, unknown> = {}
      let ecriture: Record<string, unknown> | null = null
      Object.assign(b, {
        select: () => b,
        eq: (c: string, v: unknown) => { filtres[c] = v; return b },
        is: (c: string, v: unknown) => { filtres[`${c} is`] = v; return b },
        neq: (c: string, v: unknown) => { filtres[`${c} neq`] = v; return b },
        update: (valeurs: Record<string, unknown>) => { ecriture = valeurs; ecritures.push({ valeurs, filtres }); return b },
        single: () => Promise.resolve({ data: table === 'washers' ? washer : booking, error: null }),
        maybeSingle: () => {
          if (ecriture) return Promise.resolve({ data: ecritureAboutit ? { id: C, ...ecriture } : null, error: null })
          lectures.push({ table, filtres })
          // Le filtre `washer_id` est la seule barrière entre laveurs : le faux la respecte.
          const trouve = table === 'services' && service && service.washer_id === filtres.washer_id && service.id === filtres.id
          return Promise.resolve({ data: trouve ? service : null, error: null })
        },
      })
      return b
    },
  }
}
const client = faux()
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => client }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => client }))
vi.mock('@/lib/email', () => ({ sendPrestationModifiee: vi.fn(async () => ({})) }))
vi.mock('@/lib/rateLimit', () => ({ rateLimit: () => ({ ok: !plafond, retryAfter: 0 }) }))
vi.mock('@/lib/reservationsVerrouillees', async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/reservationsVerrouillees')>()),
  seuilsVerrouillage: async () => [],
  estVerrouillee: () => verrouillee,
}))

const { POST, DELETE } = await import('./route')
const { sendPrestationModifiee } = await import('@/lib/email')

const requete = (methode: string, body: unknown) => new NextRequest(`https://www.washboard.fr/api/bookings/${C}/supplement`, { method: methode, body: typeof body === 'string' ? body : JSON.stringify(body) })
const params = Promise.resolve({ id: C })
const ajout = (body: unknown = { motif: 'véhicule très sale', montant: 40 }) => POST(requete('POST', body), { params })
const retrait = (body: unknown) => DELETE(requete('DELETE', body), { params })

beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(console, 'info').mockImplementation(() => {})
  vi.spyOn(console, 'log').mockImplementation(() => {})
  ecritures = []
  lectures = []
  ecritureAboutit = true
  verrouillee = false
  plafond = false
  washer = { id: 'washer-1', slug: 'autonettoyage', name: 'Lavage Démo', plan: 'pro', created_at: '2026-01-01T00:00:00.000Z' }
  booking = {
    id: C, washer_id: 'washer-1', service_id: S4, status: 'pending', client_name: 'Client Démo', client_email: 'client@example.com',
    scheduled_at: '2026-11-27T07:30:00.000Z', ends_at: '2026-11-27T09:30:00.000Z', created_at: '2026-11-10T09:00:00.000Z', saisie_par_laveur: false,
    booked_price: 150, is_smart_slot: false, smart_discount: 0, remise_laveur: 0, facture_numero: null, vehicle_count: 1,
    vehicles_detail: [{ type: 'voiture', count: 1, unit_price: 150, addons: [] }], selected_addons: [],
    services: { name: 'Peinture 4 étriers', price: 150, duration_minutes: 120 },
  }
  service = { id: S2, washer_id: 'washer-1', name: 'Peinture 2 étriers', price: 80, vehicle_price_overrides: {}, duration_minutes: 60, vehicle_types: ['voiture'], en_veille: false }
})

describe('/api/bookings/[id]/supplement', () => {
  it('ajoute le supplément et prévient le client', async () => {
    const res = await ajout()
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ booked_price: 190, client_prevenu: true })
    expect(ecritures[0].filtres).toMatchObject({ id: C, washer_id: 'washer-1', 'facture_numero is': null, booked_price: 150, selected_addons: '[]' })
    expect(sendPrestationModifiee).toHaveBeenCalledWith(expect.objectContaining({ supplement: true, ajout: true, prestation: 'Supplément : véhicule très sale', ancienPrix: 150, nouveauPrix: 190 }))
  })

  it('le retire', async () => {
    booking = { ...booking, booked_price: 190, selected_addons: [{ id: 'supplement:a', label: 'Supplément : sale', price: 40, category: 'supplement' }] }
    expect(await (await retrait({ id: 'supplement:a' })).json()).toMatchObject({ booked_price: 150, selected_addons: [] })
  })

  it('email en panne : le supplément reste, sans prétendre que le client est prévenu', async () => {
    vi.mocked(sendPrestationModifiee).mockResolvedValueOnce({ data: null, error: { message: 'panne', name: 'internal_server_error' } } as never)
    const res = await ajout()
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ booked_price: 190, client_prevenu: false })
  })

  it('rendez-vous saisi par le laveur, ou trop d’emails : aucun message', async () => {
    booking = { ...booking, saisie_par_laveur: true }
    await ajout()
    booking = { ...booking, saisie_par_laveur: false }
    plafond = true
    expect(await (await ajout()).json()).toMatchObject({ client_prevenu: false })
    expect(sendPrestationModifiee).not.toHaveBeenCalled()
  })

  it.each([
    ['compte sans page (ouvert à tous les laveurs depuis le 2027-01-02)', () => { washer = { ...washer, slug: null } }, 404],
    ['modifié entre-temps', () => { ecritureAboutit = false }, 409],
    ['rendez-vous verrouillé', () => { verrouillee = true }, 403],
    ['rendez-vous introuvable', () => { booking = null }, 404],
    ['déjà facturé', () => { booking = { ...booking, facture_numero: 'F-1' } }, 409],
  ])('refuse : %s', async (_nom, preparer, statut) => {
    preparer()
    expect((await ajout()).status).toBe(statut)
    expect(sendPrestationModifiee).not.toHaveBeenCalled()
  })
})
