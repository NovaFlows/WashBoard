import { beforeEach, describe, expect, it, vi } from 'vitest'

// Du choix du client jusqu'aux lavages posés dans l'agenda, contre une petite base en mémoire : les vraies routes, les vraies règles.

type Ligne = Record<string, unknown>
const { base, admin, verifier, notifier, mails, google } = vi.hoisted(() => {
  const base = { tables: {} as Record<string, Ligne[]>, compteur: 0 }
  const requete = (table: string) => {
    const lignes = () => (base.tables[table] ??= [])
    const filtres: ((l: Ligne) => boolean)[] = []
    let action: 'lire' | 'modifier' | 'inserer' | 'effacer' = 'lire'
    let valeurs: Ligne = {}
    let tri: string | null = null
    const lancer = (): { data: Ligne[]; error: { code: string; message: string } | null } => {
      if (action === 'inserer') {
        if (table === 'contrats' && valeurs.booking_origine && lignes().some(l => l.booking_origine === valeurs.booking_origine)) return { data: [], error: { code: '23505', message: 'doublon' } }
        const l = { created_at: '2027-01-01T00:00:00.000Z', ...valeurs }
        lignes().push(l)
        return { data: [{ ...l }], error: null }
      }
      const trouvees = lignes().filter(l => filtres.every(f => f(l)))
      if (action === 'modifier') trouvees.forEach(l => Object.assign(l, valeurs))
      if (action === 'effacer') base.tables[table] = lignes().filter(l => !trouvees.includes(l))
      const copie = trouvees.map(l => ({ ...l }))
      if (tri) copie.sort((a, b) => String(a[tri!]).localeCompare(String(b[tri!])))
      return { data: copie, error: null }
    }
    const un = async () => { const r = lancer(); return { data: r.data[0] ?? null, error: r.error } }
    const q = {
      select: () => q, limit: () => q,
      order: (c: string) => { tri = c; return q },
      insert: (v: Ligne) => { action = 'inserer'; valeurs = v; return q },
      update: (v: Ligne) => { action = 'modifier'; valeurs = v; return q },
      delete: () => { action = 'effacer'; return q },
      eq: (c: string, v: unknown) => { filtres.push(l => l[c] === v); return q },
      neq: (c: string, v: unknown) => { filtres.push(l => l[c] !== v); return q },
      in: (c: string, v: unknown[]) => { filtres.push(l => v.includes(l[c])); return q },
      not: (c: string, _op: string, v: string) => { filtres.push(l => !v.slice(1, -1).split(',').includes(String(l[c]))); return q },
      gt: (c: string, v: string | number) => { filtres.push(l => (l[c] as string) > v); return q },
      lt: (c: string, v: string | number) => { filtres.push(l => (l[c] as string) < v); return q },
      maybeSingle: un, single: un,
      then: (ok: (r: unknown) => unknown, ko?: (e: unknown) => unknown) => Promise.resolve(lancer()).then(ok, ko),
    }
    return q
  }
  const rpc = async (_nom: string, { p_booking }: { p_booking: Ligne }) => {
    const deja = (base.tables.bookings ??= []).some(b => b.contrat_id === p_booking.contrat_id && b.contrat_date === p_booking.contrat_date)
    if (deja) return { error: { code: '23505', message: 'doublon' } }
    // Comme la vraie fonction peut le faire : tout rendez-vous neuf naît « en attente ».
    base.tables.bookings.push({ ...p_booking, status: 'pending', google_calendar_event_id: null, assigned_member_id: null })
    return { error: null }
  }
  return {
    base, verifier: vi.fn(), notifier: vi.fn().mockResolvedValue(undefined),
    admin: { from: requete, rpc, auth: { admin: { getUserById: async () => ({ data: { user: { email: 'laveur@exemple.fr' } } }) } } },
    google: { createCalendarEvent: vi.fn(), deleteCalendarEvent: vi.fn(), patchCalendarEvent: vi.fn() },
    mails: { sendContratASigner: vi.fn(), sendContratSigne: vi.fn(), sendContratArrete: vi.fn(), sendLaveurContrat: vi.fn() },
  }
})
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => admin }))
vi.mock('@/lib/requireWasher', () => ({ requireWasher: async () => ({ ok: true, ctx: { washerId: 'l1' } }) }))
vi.mock('@/lib/creneauServeur', () => ({ verifierCreneau: verifier }))
vi.mock('@/lib/agendaEmploye', () => ({ evenementApresAnnulation: vi.fn(), evenementApresDeplacement: vi.fn() }))
vi.mock('@/lib/google-calendar', () => google)
vi.mock('@/lib/push', () => ({ notifierLaveur: notifier }))
vi.mock('@/lib/email', () => mails)
vi.mock('@/lib/apresReponse', () => ({ apresReponse: async (_: string, f: () => Promise<void>) => f() }))
vi.mock('@/lib/rateLimit', () => ({ rateLimit: () => ({ ok: true }), clientIp: () => '1.2.3.4' }))

import { GET as proposer, POST as abonner } from '@/app/api/abonnement/[id]/route'
import { POST as client } from '@/app/api/contrat-client/[id]/route'
import { GET as ecran, POST as creer, PUT as enregistrer } from '@/app/api/contrats/route'
import { DELETE as effacer, POST as agir } from '@/app/api/contrats/[id]/route'
import { GET as pdf } from '@/app/api/contrats/[id]/pdf/route'
import { genererJetonReservation, lienAbonnement, lienContrat } from '@/lib/bookingToken'
import { modeleParDefaut } from './contrats'
import { poserTousLesPassages } from './contratsServeur'

const RDV = '11111111-1111-4111-8111-111111111111'
const TRACE = 'M10 10L20 20L30 10L40 20L50 10L60 20'
const MAINTENANT = new Date('2027-01-05T08:00:00.000Z')
const jeton = (lien: string | null) => new URL(lien!).searchParams.get('j')
const ctx = (id: string) => ({ params: Promise.resolve({ id }) })
const post = (url: string, corps: unknown) => new Request(`http://localhost${url}`, { method: 'POST', body: JSON.stringify(corps) })

const signerAbonnement = (corps: Ligne = {}, j = jeton(lienAbonnement(RDV, 'https://x.fr'))) =>
  abonner(post(`/api/abonnement/${RDV}?j=${j}`, { rythme: 'mois', prix: 76, signature: TRACE, accord: true, ...corps }), ctx(RDV))
const parClient = (id: string, corps: unknown, j = jeton(lienContrat(id, 'https://x.fr'))) => client(post(`/api/contrat-client/${id}?j=${j}`, corps), ctx(id))
const contrat = () => base.tables.contrats[0]
const lavages = () => base.tables.bookings.filter(b => b.contrat_date)
const datesPosees = () => lavages().filter(b => b.status !== 'cancelled').map(b => b.contrat_date)

beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers({ now: MAINTENANT, toFake: ['Date'] })
  vi.stubEnv('BOOKING_LINK_SECRET', 'secret-de-test')
  for (const m of Object.values(mails)) m.mockResolvedValue({})
  google.createCalendarEvent.mockResolvedValue('evt-1')
  google.deleteCalendarEvent.mockResolvedValue(undefined)
  verifier.mockResolvedValue({ ok: true, capacite: 1 })
  const signe = (g: 'particulier' | 'entreprise') => ({ ...modeleParDefaut(g), signature: TRACE })
  base.tables = {
    washers: [{ id: 'l1', user_id: 'u1', name: 'Éclat Mobile', slug: 'autonettoyage', account_status: 'active', phone: '+33600000000', plan: 'pro', subscription_status: 'active' }],
    modeles_contrat: [
      { washer_id: 'l1', genre: 'particulier', contenu: signe('particulier'), propose: true },
      { washer_id: 'l1', genre: 'entreprise', contenu: signe('entreprise'), propose: false },
    ],
    contrats: [],
    // Samedi 9 janvier 2027, 10 h à Paris.
    bookings: [{
      id: RDV, washer_id: 'l1', service_id: 's1', status: 'pending', client_name: 'Marie Martin', client_email: 'marie@exemple.fr', client_phone: '+33611111111', address: '1 rue des Lilas, Cergy',
      scheduled_at: '2027-01-09T09:00:00.000Z', ends_at: '2027-01-09T10:30:00.000Z', created_at: '2027-01-05T07:55:00.000Z', booked_price: 80, travel_fee: 0, vehicle_count: 1, vehicles_detail: null,
      selected_addons: [], contrat_id: null, services: { name: 'Lavage complet', price: 80, duration_minutes: 90 },
    }],
  }
})

describe('abonnement après une réservation', () => {
  const offre = async () => (await (await proposer(new Request(`http://localhost/api/abonnement/${RDV}?jeton=${genererJetonReservation(RDV)}`), ctx(RDV))).json()).offre

  it('propose le prix réduit, et rien sans modèle allumé, sans jeton ou sans l’offre Pro', async () => {
    expect(await offre()).toMatchObject({ rythme: 'mois', prix: 76, plein: 80 })
    expect((await (await proposer(new Request(`http://localhost/api/abonnement/${RDV}?jeton=faux`), ctx(RDV))).json()).offre).toBeNull()
    base.tables.modeles_contrat[0].propose = false
    expect(await offre()).toBeNull()
    base.tables.modeles_contrat[0].propose = true
    base.tables.washers[0].plan = 'starter'
    expect(await offre()).toBeNull()
  })

  it('signé : le contrat naît, les lavages des 60 jours sont confirmés au bon prix, tout le monde est prévenu', async () => {
    const r = await signerAbonnement()
    expect(r.status).toBe(201)
    expect(contrat()).toMatchObject({ washer_id: 'l1', statut: 'actif', rythme: 'mois', prix: 76, duree_minutes: 90, signe_nom: 'Marie Martin', booking_origine: RDV })
    expect(base.tables.bookings[0].contrat_id).toBe(contrat().id)
    expect(lavages()).toHaveLength(1)
    expect(lavages()[0]).toMatchObject({ contrat_date: '2027-02-13', scheduled_at: '2027-02-13T09:00:00.000Z', ends_at: '2027-02-13T10:30:00.000Z', status: 'confirmed', booked_price: 76, service_id: 's1' })
    expect(mails.sendContratSigne).toHaveBeenCalledOnce()
    expect(notifier).toHaveBeenCalledOnce()
  })

  it('durée choisie : la date de fin est sur la feuille signée et plus rien ne se pose après elle', async () => {
    expect((await signerAbonnement({ mois: 7 })).status).toBe(400)
    expect((await signerAbonnement({ mois: 3 })).status).toBe(201)
    // Trois mois depuis le premier lavage de l'abonnement, le 13 février.
    expect(contrat().fin_le).toBe('2027-05-12')
    const rythme = (contrat().papier as { articles: { titre: string; texte: string }[] }).articles.find(a => a.titre === 'Rythme')!.texte
    expect(rythme).toContain('jusqu’au mercredi 12 mai 2027')
    vi.setSystemTime(new Date('2027-04-20T08:00:00.000Z'))
    await poserTousLesPassages(admin as never, new Date('2027-04-20T08:00:00.000Z'))
    expect(datesPosees().every(d => String(d) <= '2027-05-12')).toBe(true)
    // Une durée n'enferme pas le particulier : il arrête quand il veut.
    expect((await parClient(contrat().id as string, { action: 'arreter' })).status).toBe(200)
  })

  it('professionnel : contrat et lavages au nom de l’entreprise, PDF compris', async () => {
    const pro = { entreprise: 'Garage du Parc', siret: '732 829 320 00074', facturation: '3 avenue du Parc', fonction: 'gérante' }
    expect((await signerAbonnement({ pro: { ...pro, siret: '12' } })).status).toBe(400)
    Object.assign(base.tables.washers[0], { facture_statut: 'societe', facture_nom_legal: 'Éclat', facture_forme_juridique: 'SASU', facture_capital: '1 000 €', facture_regime_tva: 'assujetti' })
    expect((await signerAbonnement({ pro })).status).toBe(201)
    expect(contrat()).toMatchObject({ entreprise: 'Garage du Parc', papier: { pro: true, client: { siret: '73282932000074', fonction: 'gérante' }, vendeur: { societe: 'SASU, capital 1 000 €' } } })
    expect(JSON.stringify(contrat().papier)).toContain('toutes taxes comprises')
    expect(lavages()[0]).toMatchObject({ is_professional: true, company_name: 'Garage du Parc', siret: '73282932000074', billing_address: '3 avenue du Parc' })
    expect((await pdf(new Request('http://localhost/x'), ctx(String(contrat().id)))).status).toBe(200)
  })

  it('refuse un mauvais jeton, un prix qui a changé, une case non cochée, une signature vide et un second envoi', async () => {
    expect((await signerAbonnement({}, 'faux')).status).toBe(403)
    expect((await signerAbonnement({ prix: 1 })).status).toBe(409)
    expect((await signerAbonnement({ accord: false })).status).toBe(400)
    expect((await signerAbonnement({ signature: '<script>' })).status).toBe(400)
    expect(base.tables.contrats).toHaveLength(0)
    expect((await signerAbonnement()).status).toBe(201)
    expect((await signerAbonnement()).status).toBe(409)
    expect(base.tables.contrats).toHaveLength(1)
  })
})

describe('la tâche de nuit', () => {
  it('prolonge l’agenda sans jamais poser deux fois la même date', async () => {
    await signerAbonnement({ rythme: 'quinzaine', prix: 72 })
    expect(datesPosees()).toEqual(['2027-01-23', '2027-02-06', '2027-02-20', '2027-03-06'])
    expect(await poserTousLesPassages(admin as never, MAINTENANT)).toEqual({ poses: 0, echecs: 0 })
    expect((await poserTousLesPassages(admin as never, new Date('2027-01-20T02:00:00.000Z'))).poses).toBe(1)
    expect(datesPosees().at(-1)).toBe('2027-03-20')
  })

  it('créneau pris : la date attend le laveur, qui la place ou la saute', async () => {
    verifier.mockImplementation(async (_a: unknown, { debut }: { debut: string }) => (debut.startsWith('2027-02-06') || debut.startsWith('2027-02-20') ? { ok: false, statut: 409, erreur: 'pris' } : { ok: true, capacite: 1 }))
    await signerAbonnement({ rythme: 'quinzaine', prix: 72 })
    expect(contrat().a_placer).toEqual(['2027-02-06', '2027-02-20'])
    const id = String(contrat().id)
    const action = (corps: unknown) => agir(post(`/api/contrats/${id}`, corps), ctx(id))
    expect((await action({ action: 'placer', date: '2027-02-06', scheduled_at: '2027-02-07T13:00:00.000Z' })).status).toBe(200)
    expect((await action({ action: 'ignorer', date: '2027-02-20' })).status).toBe(200)
    expect((await action({ action: 'ignorer', date: '2027-02-20' })).status).toBe(409)
    expect(contrat().a_placer).toEqual([])
    expect(lavages().find(b => b.contrat_date === '2027-02-06')).toMatchObject({ scheduled_at: '2027-02-07T13:00:00.000Z', status: 'confirmed' })
  })

  it('agenda illisible : rien n’est perdu, la date est reprise la nuit suivante', async () => {
    verifier.mockResolvedValue({ ok: false, statut: 503, erreur: 'x' })
    await signerAbonnement()
    expect(contrat()).toMatchObject({ a_placer: [], genere_jusquau: '2027-01-09' })
    verifier.mockResolvedValue({ ok: true, capacite: 1 })
    expect((await poserTousLesPassages(admin as never, MAINTENANT)).poses).toBe(1)
  })
})

describe('le client gère son abonnement', () => {
  it('saute et déplace un lavage, mais pas le premier rendez-vous ni à moins de 24 h', async () => {
    await signerAbonnement({ rythme: 'quinzaine', prix: 72 })
    const id = String(contrat().id)
    const [a, b] = lavages()
    expect((await parClient(id, { action: 'sauter', lavage: RDV })).status).toBe(409)
    expect((await parClient(id, { action: 'sauter', lavage: a.id })).status).toBe(200)
    expect(a).toMatchObject({ status: 'cancelled', annulee_par: 'client' })
    expect((await parClient(id, { action: 'deplacer', lavage: b.id, scheduled_at: '2027-02-08T09:00:00.000Z' })).status).toBe(200)
    expect(b).toMatchObject({ scheduled_at: '2027-02-08T09:00:00.000Z', ends_at: '2027-02-08T10:30:00.000Z' })
    vi.setSystemTime(new Date('2027-02-07T12:00:00.000Z'))
    expect((await parClient(id, { action: 'sauter', lavage: b.id })).status).toBe(409)
    expect((await parClient(id, { action: 'arreter' }, 'faux')).status).toBe(403)
  })

  it('arrête : les lavages à venir sont annulés, pas le rendez-vous d’origine, et plus rien ne se pose', async () => {
    await signerAbonnement({ rythme: 'quinzaine', prix: 72 })
    const id = String(contrat().id)
    expect((await parClient(id, { action: 'arreter' })).status).toBe(200)
    expect(contrat()).toMatchObject({ statut: 'arrete', arrete_par: 'client' })
    expect(datesPosees()).toEqual([])
    expect(base.tables.bookings[0].status).toBe('pending')
    expect(mails.sendContratArrete).toHaveBeenCalledOnce()
    expect((await parClient(id, { action: 'arreter' })).status).toBe(409)
    expect((await poserTousLesPassages(admin as never, new Date('2027-02-20T02:00:00.000Z'))).poses).toBe(0)
  })
})

describe('le laveur', () => {
  it('voit ses contrats avec le prochain lavage, et n’allume un modèle que s’il est signé', async () => {
    await signerAbonnement()
    const e = await (await ecran()).json()
    expect(e.contrats).toHaveLength(1)
    expect(e.contrats[0]).toMatchObject({ nom: 'Marie Martin', prix: 76, prochain: '2027-01-09T09:00:00.000Z' })
    expect(e.vendeur).toMatchObject({ nom: 'Éclat Mobile', adresse: null })
    const put = (corps: unknown) => enregistrer(new Request('http://localhost', { method: 'PUT', body: JSON.stringify(corps) }))
    expect((await put({ genre: 'particulier', modele: modeleParDefaut('particulier'), propose: true })).status).toBe(400)
    expect((await put({ genre: 'autre' })).status).toBe(400)
  })

  it('sans l’offre Pro, tout est fermé, même la tâche de nuit', async () => {
    await signerAbonnement()
    base.tables.washers[0].plan = 'starter'
    expect((await ecran()).status).toBe(403)
    expect((await poserTousLesPassages(admin as never, new Date('2027-02-20T02:00:00.000Z'))).poses).toBe(0)
  })

  it('arrête un contrat : le client est prévenu, tous les lavages partent, l’agenda Google suit', async () => {
    base.tables.washers[0].google_refresh_token = 'g'
    await signerAbonnement()
    expect(lavages()[0].google_calendar_event_id).toBe('evt-1')
    const id = String(contrat().id)
    expect((await agir(post(`/api/contrats/${id}`, { action: 'arreter' }), ctx(id))).status).toBe(200)
    expect(contrat()).toMatchObject({ statut: 'arrete', arrete_par: 'laveur' })
    expect(google.deleteCalendarEvent).toHaveBeenCalledWith('g', 'evt-1')
    expect(mails.sendContratArrete).toHaveBeenCalledWith(expect.objectContaining({ to: 'marie@exemple.fr', par: 'laveur', gardes: [] }))
  })

  it('télécharge son PDF ; celui d’un autre laveur est introuvable', async () => {
    await signerAbonnement()
    const id = String(contrat().id)
    const r = await pdf(new Request('http://localhost/x'), ctx(id))
    expect(r.headers.get('Content-Type')).toBe('application/pdf')
    expect(Buffer.from(await r.arrayBuffer()).subarray(0, 5).toString()).toBe('%PDF-')
    contrat().washer_id = 'l2'
    base.tables.washers.push({ ...base.tables.washers[0], id: 'l2' })
    expect((await pdf(new Request('http://localhost/x'), ctx(id))).status).toBe(404)
  })

  it('une date à placer le prévient la nuit', async () => {
    await signerAbonnement()
    notifier.mockClear()
    verifier.mockResolvedValue({ ok: false, statut: 409, erreur: 'pris' })
    await poserTousLesPassages(admin as never, new Date('2027-01-20T02:00:00.000Z'))
    expect(notifier).toHaveBeenCalledWith('l1', expect.objectContaining({ title: '📅 Date à placer' }))
  })
})

describe('quand un envoi rate', () => {
  it('la signature tient quand même', async () => {
    mails.sendContratSigne.mockRejectedValue(new Error('panne'))
    mails.sendLaveurContrat.mockRejectedValue(new Error('panne'))
    notifier.mockRejectedValueOnce(new Error('panne'))
    expect((await signerAbonnement()).status).toBe(201)
    expect(contrat().statut).toBe('actif')
  })
})

describe('déplacer', () => {
  it('refuse un créneau déjà occupé et un créneau fermé', async () => {
    await signerAbonnement({ rythme: 'quinzaine', prix: 72 })
    const id = String(contrat().id)
    const [a, b] = lavages()
    const vers = (scheduled_at: unknown) => parClient(id, { action: 'deplacer', lavage: a.id, scheduled_at })
    expect((await vers(b.scheduled_at)).status).toBe(409)
    expect((await vers('nimporte')).status).toBe(400)
    verifier.mockResolvedValue({ ok: false, statut: 409, erreur: 'fermé' })
    expect(await (await vers('2027-01-25T09:00:00.000Z')).json()).toEqual({ error: 'fermé' })
    expect(a.scheduled_at).toBe('2027-01-23T09:00:00.000Z')
  })
})

describe('contrat entreprise', () => {
  const saisie = {
    entreprise: 'Garage du Parc', nom: 'Alex Morel', email: 'alex@exemple.fr', telephone: '0611111111', adresse: '3 avenue du Parc, Paris', lignes: [{ designation: 'Lavage extérieur', quantite: 3, prix: 35 }],
    rythme: 'semaine', forfait: 400, dureeMinutes: 120, premierLe: '2027-01-11T08:00:00.000Z', mois: 3, envoyer: true,
  }
  const nouveau = async (corps: Ligne = {}) => creer(post('/api/contrats', { ...saisie, ...corps }))

  it('ne pose rien avant la signature, puis un seul lavage par mois porte le forfait', async () => {
    const r = await nouveau()
    expect(r.status).toBe(201)
    expect(await r.json()).toMatchObject({ envoye: true })
    expect(contrat()).toMatchObject({ statut: 'envoye', prix: 400, forfait: true })
    expect(lavages()).toHaveLength(0)
    const id = String(contrat().id)
    expect((await parClient(id, { action: 'signer', nom: 'Alex Morel', signature: TRACE, accord: true })).status).toBe(200)
    // Le mois de forfait court du 11 au 10.
    const prix = lavages().map(b => [b.contrat_date, b.booked_price])
    expect(prix.slice(0, 6)).toEqual([['2027-01-11', 400], ['2027-01-18', 0], ['2027-01-25', 0], ['2027-02-01', 0], ['2027-02-08', 0], ['2027-02-15', 400]])
    // Sauter le lavage qui porte le forfait ne l'efface pas : le suivant du mois le reprend.
    expect((await parClient(id, { action: 'sauter', lavage: lavages()[0].id })).status).toBe(200)
    expect(lavages()[1]).toMatchObject({ contrat_date: '2027-01-18', booked_price: 400 })
    // Durée fixée : pas d'arrêt en ligne par le client.
    expect((await parClient(id, { action: 'arreter' })).status).toBe(409)
  })

  it('le laveur sait quand l’e-mail n’est pas parti, et peut le renvoyer', async () => {
    mails.sendContratASigner.mockResolvedValueOnce({ error: { message: 'panne' } })
    expect(await (await nouveau()).json()).toMatchObject({ envoye: false })
    const id = String(contrat().id)
    expect((await agir(post(`/api/contrats/${id}`, { action: 'envoyer' }), ctx(id))).status).toBe(200)
    expect((await nouveau({ email: '' })).status).toBe(400)
    base.tables.modeles_contrat = []
    expect(await (await nouveau()).json()).toMatchObject({ modele: true })
  })

  it('refusé par le client : effaçable ; signé : jamais', async () => {
    await nouveau()
    const id = String(contrat().id)
    expect((await parClient(id, { action: 'refuser' })).status).toBe(200)
    expect((await parClient(id, { action: 'signer', nom: 'Alex', signature: TRACE, accord: true })).status).toBe(409)
    expect((await effacer(new Request('http://localhost'), ctx(id))).status).toBe(200)
    expect(base.tables.contrats).toHaveLength(0)
    await nouveau()
    const signe = String(contrat().id)
    await parClient(signe, { action: 'signer', nom: 'Alex', signature: TRACE, accord: true })
    expect((await effacer(new Request('http://localhost'), ctx(signe))).status).toBe(409)
  })

  it('déjà signé ailleurs : les lavages se posent tout de suite, sans modèle signé et sans rien envoyer', async () => {
    base.tables.modeles_contrat = []
    verifier.mockResolvedValueOnce({ ok: false, statut: 409, erreur: 'pris' })
    const r = await nouveau({ existant: true, email: '', telephone: '', forfait: null, finLe: '2027-01-31' })
    expect(r.status).toBe(201)
    expect(await r.json()).toMatchObject({ poses: 2, aPlacer: ['2027-01-11'] })
    expect(contrat()).toMatchObject({ statut: 'actif', fin_le: '2027-01-31', papier: { importe: true, signatureLaveur: null } })
    expect(datesPosees()).toEqual(['2027-01-18', '2027-01-25'])
    // L'heure vient du laveur : elle peut être hors de ses horaires de réservation en ligne.
    expect(verifier.mock.calls[0][1]).toMatchObject({ choisiParLaveur: true })
    for (const m of Object.values(mails)) expect(m).not.toHaveBeenCalled()
    expect(notifier).not.toHaveBeenCalled()
    const id = String(contrat().id)
    // Rien à télécharger ici ; effaçable seulement une fois arrêté.
    expect((await pdf(new Request(`http://localhost/api/contrats/${id}/pdf`), ctx(id))).status).toBe(404)
    expect((await effacer(new Request('http://localhost'), ctx(id))).status).toBe(409)
    expect((await agir(post(`/api/contrats/${id}`, { action: 'arreter' }), ctx(id))).status).toBe(200)
    expect(datesPosees()).toEqual([])
    expect((await effacer(new Request('http://localhost'), ctx(id))).status).toBe(200)
    expect(base.tables.contrats).toHaveLength(0)
  })

  it('déjà signé ailleurs : arrêté par le laveur, le client n’est pas prévenu par WashBoard', async () => {
    await nouveau({ existant: true })
    const id = String(contrat().id)
    expect((await agir(post(`/api/contrats/${id}`, { action: 'arreter' }), ctx(id))).status).toBe(200)
    expect(mails.sendContratArrete).not.toHaveBeenCalled()
  })

  it('le contrat d’un autre laveur n’existe pas', async () => {
    await nouveau()
    contrat().washer_id = 'l2'
    base.tables.washers.push({ ...base.tables.washers[0], id: 'l2' })
    const id = String(contrat().id)
    expect((await agir(post(`/api/contrats/${id}`, { action: 'envoyer' }), ctx(id))).status).toBe(404)
    expect((await effacer(new Request('http://localhost'), ctx(id))).status).toBe(404)
  })
})
