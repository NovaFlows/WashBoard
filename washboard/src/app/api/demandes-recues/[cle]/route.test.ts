import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fauxAdmin } from '@/lib/ia/fauxAdmin.test-aide'

const m = vi.hoisted(() => ({ admin: null as unknown, notifier: vi.fn(), email: vi.fn(), limite: vi.fn() }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => m.admin }))
vi.mock('@/lib/push', () => ({ notifierLaveur: m.notifier }))
vi.mock('@/lib/email', () => ({ sendLaveurDemandeDevis: m.email }))
vi.mock('@/lib/rateLimit', () => ({ rateLimit: m.limite, cleanupRateLimit: vi.fn() }))
vi.mock('@/lib/apresReponse', () => ({ apresReponse: async (_: string, f: () => Promise<void>) => f() }))
import { POST } from './route'
import { cleDepot } from '@/lib/bookingToken'

const L = '11111111-1111-4111-8111-111111111111'
let tables: Record<string, Record<string, unknown>[]>
const envoyer = (corps: unknown, cle = cleDepot(L, 1)!, type = 'application/json') => POST(
  new Request('http://localhost/x', { method: 'POST', headers: { 'content-type': type }, body: typeof corps === 'string' ? corps : JSON.stringify(corps) }), { params: Promise.resolve({ cle }) })
const DEMANDE = { nom: 'Camille Durand', telephone: '0600000001', prestation: 'Canapé', reference: 'r1' }

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubEnv('BOOKING_LINK_SECRET', 'secret-de-test')
  tables = {
    liaisons_externes: [{ washer_id: L, version: 1, reception: true }],
    washers: [{ id: L, user_id: 'u1', name: 'Éclat Mobile', slug: 'autonettoyage', account_status: 'active', plan: 'pro', grandfathered: true }],
    demandes_devis: [],
  }
  m.admin = Object.assign(fauxAdmin(tables), { auth: { admin: { getUserById: async () => ({ data: { user: { email: 'laveur@exemple.fr' } } }) } } })
  m.notifier.mockResolvedValue(undefined)
  m.email.mockResolvedValue({ error: null })
  m.limite.mockReturnValue({ ok: true })
})

describe('POST /api/demandes-recues/[cle]', () => {
  it('range la demande chez ce laveur et le prévient ; renvoyée, elle ne compte qu’une fois', async () => {
    expect((await envoyer(DEMANDE)).status).toBe(200)
    expect(tables.demandes_devis).toHaveLength(1)
    expect(tables.demandes_devis[0]).toMatchObject({ washer_id: L, nom: 'Camille Durand', telephone: '0600000001', email: '', adresse: '', photos: [], source: 'Publicité', reference_externe: 'r1' })
    expect(tables.liaisons_externes[0].derniere_demande).toBeTruthy()
    expect([m.notifier.mock.calls.length, m.email.mock.calls.length]).toEqual([1, 1])
    expect(await (await envoyer(DEMANDE)).json()).toMatchObject({ ok: true, deja_recue: true })
    expect(tables.demandes_devis).toHaveLength(1)
  })

  it('un champ interne envoyé de l’extérieur n’est jamais écrit', async () => {
    await envoyer({ ...DEMANDE, washer_id: 'autre', statut: 'acceptee', booking_id: 'b' })
    expect(tables.demandes_devis[0]).toMatchObject({ washer_id: L })
    expect(tables.demandes_devis[0]).not.toHaveProperty('statut')
    expect(tables.demandes_devis[0]).not.toHaveProperty('booking_id')
  })

  it('formulaire classique et liste d’un élément acceptés', async () => {
    expect((await envoyer('nom=Camille&telephone=0600000001', undefined, 'application/x-www-form-urlencoded')).status).toBe(200)
    expect((await envoyer([{ nom: 'Léo', email: 'leo@exemple.fr' }])).status).toBe(200)
  })

  it('mauvaise clé, ancienne clé ou réception coupée : même réponse', async () => {
    const statuts = [await envoyer(DEMANDE, `${L}.faux`), await envoyer(DEMANDE, 'nimporte'), await envoyer(DEMANDE, cleDepot(L, 2)!)]
    tables.liaisons_externes[0].reception = false
    statuts.push(await envoyer(DEMANDE))
    expect(statuts.map(r => r.status)).toEqual([404, 404, 404, 404])
    expect(tables.demandes_devis).toHaveLength(0)
  })

  it('illisible, trop lourd, sans contact, trop fréquent', async () => {
    expect((await envoyer('pas du json')).status).toBe(400)
    expect((await envoyer({ message: 'x'.repeat(40_000) })).status).toBe(413)
    expect((await envoyer({ nom: 'X' })).status).toBe(422)
    m.limite.mockReturnValue({ ok: false, retryAfter: 9 })
    expect((await envoyer(DEMANDE)).status).toBe(429)
  })

  it('offre Découverte, et essai sans rien enregistrer', async () => {
    expect(await (await envoyer({ ...DEMANDE, test: true })).json()).toMatchObject({ test: true, compris: { nom: 'Camille Durand' } })
    Object.assign(tables.washers[0], { slug: 'un-autre', plan: 'decouverte', grandfathered: false })
    expect((await envoyer(DEMANDE)).status).toBe(403)
    expect(tables.demandes_devis).toHaveLength(0)
  })

  it('Google Ads : l’essai se voit sans créer de demande, un vrai client est rangé, et la réponse est « {} »', async () => {
    const essai = await envoyer({ google_key: 'x', is_test: true, user_column_data: [{ column_id: 'FULL_NAME', string_value: 'dummy' }] })
    expect([essai.status, await essai.json()]).toEqual([200, {}])
    expect(tables.demandes_devis).toHaveLength(0)
    expect(tables.liaisons_externes[0].derniere_demande).toBeTruthy()
    expect(m.notifier).not.toHaveBeenCalled()
    const vrai = await envoyer({ google_key: 'x', lead_id: 'g1', user_column_data: [{ column_id: 'EMAIL', string_value: 'zoe@exemple.fr' }] })
    expect([vrai.status, await vrai.json()]).toEqual([200, {}])
    expect(tables.demandes_devis).toHaveLength(1)
  })

  it('panne de la base : 500, rien n’est annoncé au laveur', async () => {
    m.admin = fauxAdmin(tables, ['demandes_devis'])
    expect((await envoyer(DEMANDE)).status).toBe(500)
    expect(m.notifier).not.toHaveBeenCalled()
  })
})
