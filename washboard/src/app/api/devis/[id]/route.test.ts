import { beforeEach, describe, expect, it, vi } from 'vitest'

// La base est simulée ligne par ligne : ces tests vérifient l'ordre des gestes (un seul rendez-vous par devis, retour en arrière si le créneau est pris).

const { etat, rpc, admin, verifier, notifier } = vi.hoisted(() => {
  const etat = { demande: {} as Record<string, unknown>, document: {} as Record<string, unknown> | null }
  const rpc = vi.fn()
  const requete = (table: string) => {
    const filtres: [string, unknown][] = []
    let valeurs: Record<string, unknown> | null = null
    const ligne = () => (table === 'demandes_devis' ? etat.demande : table === 'documents' ? etat.document : { id: 'l1', user_id: 'u1', name: 'Éclat Mobile', slug: 'autonettoyage', account_status: 'active', phone: '+33600000000' })
    const lancer = () => {
      const l = ligne()
      const trouve = !!l && filtres.every(([c, v]) => l[c] === undefined || l[c] === v)
      if (valeurs) { if (trouve) Object.assign(l!, valeurs); return { data: trouve ? [{ id: l!.id }] : [], error: null } }
      return { data: trouve ? { ...l } : null, error: null }
    }
    const q = {
      select: () => q, update: (v: Record<string, unknown>) => { valeurs = v; return q },
      eq: (c: string, v: unknown) => { filtres.push([c, v]); return q },
      maybeSingle: async () => lancer(),
      then: (ok: (r: unknown) => unknown) => Promise.resolve(lancer()).then(ok),
    }
    return q
  }
  return {
    etat, rpc, verifier: vi.fn(), notifier: vi.fn().mockResolvedValue(undefined),
    admin: { from: requete, rpc, auth: { admin: { getUserById: async () => ({ data: { user: { email: 'laveur@exemple.fr' } } }) } } },
  }
})
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => admin }))
vi.mock('@/lib/creneauServeur', () => ({ verifierCreneau: verifier }))
vi.mock('@/lib/push', () => ({ notifierLaveur: notifier }))
vi.mock('@/lib/email', () => ({ sendBookingRequest: vi.fn().mockResolvedValue({}), sendWasherNotification: vi.fn().mockResolvedValue({}) }))
vi.mock('@/lib/apresReponse', () => ({ apresReponse: async (_: string, f: () => Promise<void>) => f() }))
const { zone, outil } = vi.hoisted(() => ({ zone: vi.fn(), outil: vi.fn() }))
vi.mock('@/lib/zone', () => ({ verdictZone: zone }))
vi.mock('@/lib/liaisonServeur', () => ({ prevenirOutil: outil }))
vi.mock('@/lib/rateLimit', () => ({ rateLimit: () => ({ ok: true }), clientIp: () => '1.2.3.4' }))

import { POST } from './route'
import { genererJetonDevis } from '@/lib/bookingToken'
import { sendBookingRequest } from '@/lib/email'

const ID = '11111111-1111-4111-8111-111111111111'
const CRENEAU = '2027-01-05T09:00:00.000Z'
const envoyer = (corps: unknown, jeton = genererJetonDevis(ID)) => POST(
  new Request(`http://localhost/api/devis/${ID}?j=${jeton}`, { method: 'POST', body: JSON.stringify(corps) }), { params: Promise.resolve({ id: ID }) })

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubEnv('BOOKING_LINK_SECRET', 'secret-de-test')
  etat.demande = { id: ID, washer_id: 'l1', statut: 'devis_envoye', nom: 'Marie Martin', email: 'marie@exemple.fr', telephone: '+33611111111', adresse: '1 rue des Lilas, Cergy', objet: 'Voiture', besoin: 'Très sale', photos: [], document_id: 'd1', booking_id: null, duree_minutes: 120 }
  etat.document = { id: 'd1', statut: 'envoye', numero: 'D-1', valable_jusquau: null, contenu: { client: { entreprise: null, professionnel: false }, lignes: [{ designation: 'Lavage extérieur', quantite: 1 }], totaux: { ttc: 90 } } }
  verifier.mockResolvedValue({ ok: true, capacite: 1 })
  rpc.mockResolvedValue({ error: null })
})

describe('POST /api/devis/[id]', () => {
  it('accepter : rendez-vous au prix, à la durée et à l’adresse du devis, quoi qu’envoie le navigateur', async () => {
    const r = await envoyer({ action: 'accepter', scheduled_at: CRENEAU, booked_price: 1, address: 'ailleurs' })
    expect(r.status).toBe(201)
    const { p_booking: rdv, p_capacity } = rpc.mock.calls[0][1]
    expect(p_capacity).toBe(1)
    expect(rdv).toMatchObject({ washer_id: 'l1', service_id: null, booked_price: 90, address: '1 rue des Lilas, Cergy', scheduled_at: CRENEAU, ends_at: '2027-01-05T11:00:00.000Z' })
    // Exactement les colonnes qu'envoie POST /api/bookings : une clé inconnue de la table fait échouer l'enregistrement (vécu le 2026-12-24).
    expect(Object.keys(rdv).sort()).toEqual([
      'address', 'billing_address', 'booked_price', 'client_email', 'client_name', 'client_phone', 'company_name', 'ends_at', 'id', 'is_professional', 'is_smart_slot',
      'notes', 'scheduled_at', 'selected_addons', 'service_id', 'siret', 'smart_discount', 'travel_fee', 'vehicle_count', 'vehicles_detail', 'washer_id',
    ])
    expect(etat.demande).toMatchObject({ statut: 'acceptee', booking_id: rdv.id })
    expect(etat.document).toMatchObject({ statut: 'accepte' })
    expect(sendBookingRequest).toHaveBeenCalledOnce()
    expect(notifier).toHaveBeenCalledOnce()
  })

  it('professionnel : le SIRET donné dans la demande suit jusqu’au rendez-vous', async () => {
    etat.demande.siret = '73282932000074'
    etat.document = { ...etat.document, contenu: { ...(etat.document!.contenu as object), client: { entreprise: 'Garage du Parc', professionnel: true } } }
    expect((await envoyer({ action: 'accepter', scheduled_at: CRENEAU })).status).toBe(201)
    expect(rpc.mock.calls[0][1].p_booking).toMatchObject({ is_professional: true, company_name: 'Garage du Parc', siret: '73282932000074' })
  })

  it('demande venue d’une pub, sans adresse ni e-mail : le client donne l’adresse, vérifiée, et aucun e-mail ne lui part', async () => {
    Object.assign(etat.demande, { adresse: '', email: '' })
    expect((await envoyer({ action: 'accepter', scheduled_at: CRENEAU })).status).toBe(400)
    zone.mockResolvedValueOnce({ allowed: false })
    expect((await envoyer({ action: 'accepter', scheduled_at: CRENEAU, adresse: '9 rue Loin, Nice' })).status).toBe(409)
    expect(rpc).not.toHaveBeenCalled()
    zone.mockResolvedValueOnce({ allowed: true })
    expect((await envoyer({ action: 'accepter', scheduled_at: CRENEAU, adresse: '4 rue Haute, Cergy' })).status).toBe(201)
    expect(rpc.mock.calls[0][1].p_booking).toMatchObject({ address: '4 rue Haute, Cergy' })
    expect(etat.demande).toMatchObject({ adresse: '4 rue Haute, Cergy' })
    expect(sendBookingRequest).not.toHaveBeenCalled()
    expect(outil).toHaveBeenCalledWith(expect.anything(), 'l1', 'reservation.creee', expect.objectContaining({ adresse: '4 rue Haute, Cergy', prix: 90 }))
  })

  it('un second envoi ne crée pas un second rendez-vous', async () => {
    await envoyer({ action: 'accepter', scheduled_at: CRENEAU })
    expect((await envoyer({ action: 'accepter', scheduled_at: CRENEAU })).status).toBe(409)
    expect(rpc).toHaveBeenCalledOnce()
  })

  it('créneau pris entre-temps : 409, et le devis reste à accepter', async () => {
    rpc.mockResolvedValue({ error: { message: 'SLOT_TAKEN' } })
    expect((await envoyer({ action: 'accepter', scheduled_at: CRENEAU })).status).toBe(409)
    expect(etat.demande).toMatchObject({ statut: 'devis_envoye', booking_id: null })
    expect(sendBookingRequest).not.toHaveBeenCalled()
  })

  it('créneau hors des horaires : refusé avant toute écriture', async () => {
    verifier.mockResolvedValue({ ok: false, statut: 409, erreur: 'non' })
    expect((await envoyer({ action: 'accepter', scheduled_at: CRENEAU })).status).toBe(409)
    expect(rpc).not.toHaveBeenCalled()
    expect(etat.demande.statut).toBe('devis_envoye')
  })

  it('refuser : la demande et le devis sont marqués, le laveur est prévenu', async () => {
    expect((await envoyer({ action: 'refuser' })).status).toBe(200)
    expect(etat.demande.statut).toBe('refusee_client')
    expect(etat.document?.statut).toBe('refuse')
    expect(notifier).toHaveBeenCalledOnce()
  })

  it('mauvais jeton, devis expiré, devis supprimé : rien ne bouge', async () => {
    expect((await envoyer({ action: 'refuser' }, 'faux')).status).toBe(403)
    etat.document!.valable_jusquau = '2020-01-01'
    expect((await envoyer({ action: 'accepter', scheduled_at: CRENEAU })).status).toBe(409)
    etat.demande.document_id = null
    expect((await envoyer({ action: 'refuser' })).status).toBe(409)
    expect(etat.demande.statut).toBe('devis_envoye')
    expect(rpc).not.toHaveBeenCalled()
  })
})
