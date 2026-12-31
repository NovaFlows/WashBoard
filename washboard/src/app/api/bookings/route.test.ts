import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createHmac } from 'crypto'
import { jetonOuverture } from '@/lib/antiRobot'

// Tests de la route de création de réservation — la seule porte d'entrée
// publique en écriture du produit, et donc celle qui concentre les correctifs
// de l'audit du 2026-09-05 : prix recalculé, prestation cloisonnée, date et
// créneau contrôlés, zone respectée, capacité vérifiée sans course.
//
// La couche Supabase est remplacée par un faux client : on vérifie ce que la
// route DÉCIDE, pas ce que la base répond.

const rpcAppels: { nom: string; args: Record<string, unknown> }[] = []
const majAppels: { table: string; valeurs: Record<string, unknown> }[] = []
const insertions: { table: string; valeurs: Record<string, unknown> }[] = []
/** Les lectures faites, dans l'ordre : `table:colonnes`. */
const lectures: string[] = []

type Reponse = { data?: unknown; error?: unknown; count?: number }

let plan: {
  tables: Record<string, Reponse>
  /** Réponse d'une lecture par liste d'identifiants (`.in`), quand elle diffère de celle de la table. */
  tablesIn?: Record<string, Reponse>
  /** Réponse d'une lecture précise (`table:colonnes`), quand elle diffère de celle de la table. */
  parColonnes?: Record<string, Reponse>
  countJour: number
  /** Réservations déjà prises ce mois-ci (quota de l'offre). */
  countMois: number
  /** Panne de lecture sur le comptage mensuel. */
  erreurCountMois: unknown
  rpc: Reponse
  utilisateur: unknown
  /** Session du navigateur (cookies) — distincte du client admin, qui n'en a jamais. */
  session: unknown
}

function nouveauBuilder(table: string) {
  let head = false
  // Les deux comptages de cette route portent sur la même table. Celui du
  // quota mensuel se distingue par son filtre d'annulation : un
  // rendez-vous annulé par le client ne consomme pas le quota du laveur, alors que le
  // plafond anti-spam du jour compte tout.
  let mensuel = false
  let parListe = false
  let colonnes = ''
  const b: Record<string, unknown> = {}
  const self = () => b
  Object.assign(b, {
    select: (cols?: string, opts?: { head?: boolean }) => { head = !!opts?.head; colonnes = cols ?? ''; lectures.push(`${table}:${colonnes}`); return b },
    update: (valeurs: Record<string, unknown>) => { majAppels.push({ table, valeurs }); return b },
    eq: self, gte: self, gt: self, lte: self, in: () => { parListe = true; return b }, order: self, limit: self, ilike: self,
    // Le comptage du quota mensuel se reconnaît à son filtre d'annulation : annulée par le client = ne compte pas.
    or: (filtre?: string) => { if (typeof filtre === 'string' && filtre.includes('annulee_par')) mensuel = true; return b },
    upsert: () => Promise.resolve({ error: null }),
    insert: (valeurs: Record<string, unknown>) => { insertions.push({ table, valeurs }); return Promise.resolve({ error: null }) },
    neq: () => { mensuel = true; return b },
    single:      () => Promise.resolve(plan.parColonnes?.[`${table}:${colonnes}`] ?? plan.tables[table] ?? { data: null, error: null }),
    maybeSingle: () => Promise.resolve(plan.parColonnes?.[`${table}:${colonnes}`] ?? plan.tables[table] ?? { data: null, error: null }),
    then: (ok: (v: Reponse) => unknown, ko?: (e: unknown) => unknown) =>
      Promise.resolve(
        head
          ? (mensuel
              ? { count: plan.countMois, error: plan.erreurCountMois }
              : { count: plan.countJour, error: null })
          : ((parListe ? plan.tablesIn?.[table] : undefined) ?? plan.tables[table] ?? { data: [], error: null }),
      ).then(ok, ko),
  })
  return b
}

const fauxClient = {
  from: (table: string) => nouveauBuilder(table),
  rpc: (nom: string, args: Record<string, unknown>) => {
    rpcAppels.push({ nom, args })
    return Promise.resolve(plan.rpc)
  },
  auth: {
    getUser: async () => ({ data: { user: plan.utilisateur } }),
    admin: { getUserById: async () => ({ data: { user: { email: 'laveur@test.fr' } } }) },
  },
}

vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => fauxClient }))
// Session du navigateur : distincte du client admin (qui n'en a pas). C'est elle qui décide
// si l'auteur est le laveur lui-même, donc libre de forcer ses propres horaires.
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: plan.session } }) } }),
}))
vi.mock('@/lib/email', () => ({
  sendBookingRequest: vi.fn(async () => {}),
  sendWasherNotification: vi.fn(async () => {}),
  sendWasherBookingLocked: vi.fn(async () => {}),
}))
vi.mock('@/lib/push', () => ({ notifierLaveur: vi.fn(async () => {}) }))
// Tâches d'après réponse : exécutées tout de suite, sauf quand un test les met de côté.
const differees: { taches: (() => Promise<unknown>)[] | null } = { taches: null }
vi.mock('@/lib/apresReponse', async (original) => ({
  ...(await original<typeof import('@/lib/apresReponse')>()),
  apresReponse: async (_evenement: string, tache: () => Promise<unknown>) => {
    if (differees.taches) differees.taches.push(tache)
    else await tache()
  },
}))
vi.mock('@/lib/travelFee', () => ({ computeTravelFee: vi.fn(async () => 0) }))
vi.mock('@/lib/googleMaps', () => ({ getMapsApiKey: () => 'cle-test' }))
// Créneau avantageux : analyse de la journée remplacée, le calcul lui-même est testé à part
// (lib/trajetsJournee.test.ts). `avantageux` dit si le créneau demandé en est un.
const journee = { avantageux: false, remise: { type: 'fixed' as 'fixed' | 'percent', value: 10 } }
vi.mock('@/lib/trajetsJournee', () => ({
  dateDuJour: (d: string) => new Date(d),
  analyserJournee: vi.fn(async () => ({ contraintes: [], fenetres: [], remise: journee.remise, actif: true })),
  verdictsCreneaux: (_a: unknown, _j: unknown, heures: string[]) => ({ infaisables: [], avantageux: journee.avantageux ? heures : [] }),
}))

// Recuperes apres les `vi.mock` : ce que le laveur RECOIT est au coeur du
// verrouillage, un test qui ne lirait que le code HTTP passerait a cote.
const { notifierLaveur } = vi.mocked(await import('@/lib/push'))
const { sendWasherNotification, sendWasherBookingLocked, sendBookingRequest } = vi.mocked(await import('@/lib/email'))

const { RETOUR_GRATUIT_POUR_COMPTES_CREES_DES } = await import('@/lib/plan')
const { jetonValide } = await import('@/lib/bookingToken')
const { POST } = await import('./route')

// Vendredi 11 septembre 2026, 08:00 UTC = 10:00 à Paris (heure d'été).
const CRENEAU = '2026-09-11T08:00:00Z'
const WASHER  = '11111111-1111-4111-8111-111111111111'
const SERVICE = '22222222-2222-4222-8222-222222222222'

const SERVICE_DEFAUT = {
  name: 'Lavage complet', price: 60, vehicle_price_overrides: null,
  duration_minutes: 60, addons: [], washer_id: WASHER,
}

function corps(extra: Record<string, unknown> = {}) {
  return {
    washer_id: WASHER, service_id: SERVICE,
    vehicle_type: 'citadine', vehicle_count: 1,
    address: '3 rue Colbert, 89000 Auxerre',
    scheduled_at: CRENEAU,
    client_name: 'Jean Test', client_email: 'jean@test.fr', client_phone: '0612345678',
    // Formulaire ouvert il y a une minute (lib/antiRobot.ts).
    preuve_ouverture: jetonOuverture(Date.now() - 60_000, { SUPABASE_SERVICE_ROLE_KEY: 'secret-de-test' }),
    ...extra,
  }
}

function requete(body: Record<string, unknown>) {
  const ip = `10.0.0.${Math.floor(Math.random() * 250) + 1}`
  return new Request('https://www.washboard.fr/api/bookings', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': ip },
    body: JSON.stringify(body),
  })
}

beforeEach(() => {
  rpcAppels.length = 0
  lectures.length = 0
  // Clés fixées : sans elles, le résultat dépendrait de l'environnement (le build Vercel a les vraies).
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'secret-de-test')
  vi.stubEnv('TURNSTILE_SECRET_KEY', '')
  vi.stubEnv('ANTIROBOT_COMPTEURS', '')
  majAppels.length = 0
  insertions.length = 0
  notifierLaveur.mockClear()
  sendWasherNotification.mockClear()
  sendWasherBookingLocked.mockClear()
  sendBookingRequest.mockClear()
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-09-09T09:00:00Z'))
  plan = {
    countJour: 0,
    countMois: 0,
    erreurCountMois: null,
    utilisateur: null,
    session: null,
    rpc: { data: { id: 'ok' }, error: null },
    tables: {
      washers: { data: {
        name: 'Kooki Clean', phone: '0600000000', user_id: 'user-1',
        google_refresh_token: null, team_size: 1,
        subscription_status: 'active', trial_ends_at: null, subscription_ends_at: null,
        plan: 'pro', grandfathered: false, zone_config: { enabled: false },
        created_at: '2026-01-15T00:00:00.000Z',
      }, error: null },
      services: { data: SERVICE_DEFAUT, error: null },
      unavailabilities: { data: [], error: null },
      availabilities:   { data: [{ day_of_week: 5, start_time: '09:00', end_time: '18:00' }], error: null },
      bookings: { data: [], error: null },
    },
  }
  vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(console, 'info').mockImplementation(() => {})
})

afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllEnvs() })

async function poster(extra: Record<string, unknown> = {}) {
  const res = await POST(requete(corps(extra)))
  return { res, body: await res.json() }
}

function avecWasher(champs: Record<string, unknown>) {
  plan.tables.washers = {
    data: { ...(plan.tables.washers.data as Record<string, unknown>), ...champs },
    error: null,
  }
}

describe('POST /api/bookings — chemin nominal', () => {
  it('accepte une réservation valide et la confie à la fonction atomique', async () => {
    const { res } = await poster()
    expect(res.status).toBe(201)
    expect(rpcAppels).toHaveLength(1)
    expect(rpcAppels[0].nom).toBe('create_booking_atomic')
  })

  it('transmet la fin du créneau, sans quoi la base ne peut rien vérifier', async () => {
    await poster()
    const reserv = rpcAppels[0].args.p_booking as Record<string, unknown>
    // 60 minutes de prestation à partir de 08:00 UTC.
    expect(reserv.ends_at).toBe('2026-09-11T09:00:00.000Z')
  })

  it('multiplie la durée par le nombre de véhicules', async () => {
    await poster({ vehicle_count: 3 })
    const reserv = rpcAppels[0].args.p_booking as Record<string, unknown>
    expect(reserv.ends_at).toBe('2026-09-11T11:00:00.000Z')
  })
})

describe('POST /api/bookings — jeton du PDF', () => {
  beforeEach(() => { vi.stubEnv('BOOKING_LINK_SECRET', 'cle-de-test-pas-un-vrai-secret') })
  afterEach(() => { vi.unstubAllEnvs() })

  it('remet au client un jeton propre à SA réservation, distinct de l’id', async () => {
    const { body } = await poster()
    const reserv = rpcAppels[0].args.p_booking as Record<string, unknown>
    expect(body.data.id).toBe(reserv.id)
    expect(body.data.jeton).not.toBe(body.data.id)
    expect(jetonValide(body.data.id, body.data.jeton)).toBe(true)
  })

  it('ne le remet jamais au laveur qui saisit son propre rendez-vous', async () => {
    plan.session = { id: 'user-1' }
    const { res, body } = await poster({ saisie_par_laveur: true })
    expect(res.status).toBe(201)
    expect(body.data.jeton).toBeNull()
  })

  it('sans clé serveur, la réservation aboutit quand même, sans jeton', async () => {
    vi.stubEnv('BOOKING_LINK_SECRET', '')
    const { res, body } = await poster()
    expect(res.status).toBe(201)
    expect(body.data.jeton).toBeNull()
  })
})

describe('POST /api/bookings — le prix ne vient jamais du navigateur (H1)', () => {
  it('ignore un prix soufflé par le client', async () => {
    // Le cas signalé : `booked_price: 0.01` était enregistré tel quel, reçu
    // PDF et comptabilité du laveur compris.
    await poster({ booked_price: 0.01 })
    const reserv = rpcAppels[0].args.p_booking as Record<string, unknown>
    expect(reserv.booked_price).toBe(60)
  })

  it('ignore une option inventée et retarife celles du catalogue', async () => {
    plan.tables.services = { data: {
      ...SERVICE_DEFAUT,
      addons: [{ id: 'cire', label: 'Cire', price: 15, category: 'exterieur' }],
    }, error: null }

    await poster({ selected_addons: [
      { id: 'cire',  label: 'Cire',   price: 1,    category: 'exterieur' },
      { id: 'bidon', label: 'Cadeau', price: -500, category: 'exterieur' },
    ] })

    const reserv = rpcAppels[0].args.p_booking as Record<string, unknown>
    expect(reserv.booked_price).toBe(75) // 60 + 15, l'option inventée vaut 0
  })
})

describe('POST /api/bookings — promotion en cours', () => {
  it('applique la remise du serveur et la trace sur la réservation', async () => {
    plan.tables.promotions = { data: { id: 'promo-1', nom: 'Saint-Valentin', type_remise: 'pourcentage', valeur: 20, service_ids: null }, error: null }
    await poster({ booked_price: 1 })
    const reserv = rpcAppels[0].args.p_booking as Record<string, unknown>
    expect(reserv.booked_price).toBe(48) // 60 − 20 %
    expect(reserv.promotion_id).toBe('promo-1')
    expect(reserv.promo_remise).toBe(12)
  })

  it('sans promotion, n’envoie aucune colonne de promotion (la base ne les a peut-être pas)', async () => {
    await poster({})
    const reserv = rpcAppels[0].args.p_booking as Record<string, unknown>
    expect(reserv.booked_price).toBe(60)
    expect(reserv).not.toHaveProperty('promotion_id')
    expect(reserv).not.toHaveProperty('promo_remise')
  })

  it('table des promotions absente : la réservation passe sans remise', async () => {
    plan.tables.promotions = { data: null, error: { code: '42P01', message: 'relation "public.promotions" does not exist' } }
    expect((await poster({})).res.status).toBe(201)
    expect((rpcAppels[0].args.p_booking as Record<string, unknown>).booked_price).toBe(60)
  })
})

describe('POST /api/bookings — code promo', () => {
  const CODE = { id: 'code-1', code: 'KOOKII10', type_remise: 'pourcentage', valeur: 10, fin: '2099-01-01T00:00:00Z', service_ids: null, actif: true }
  const reserv = () => rpcAppels[0].args.p_booking as Record<string, unknown>

  it('applique la remise du code, recalculée par le serveur, et la trace sur la réservation', async () => {
    plan.tables.codes_promo = { data: CODE, error: null }
    plan.countMois = 0
    const { res } = await poster({ code_promo: ' kookii10 ', booked_price: 1 })
    expect(res.status).toBe(201)
    expect(reserv().booked_price).toBe(54) // 60 − 10 %
    expect(reserv().code_promo_id).toBe('code-1')
    expect(reserv().code_promo_remise).toBe(6)
    expect(reserv()).not.toHaveProperty('code_promo')
  })

  it('refuse un code qui ne vaut pas, sans rien enregistrer', async () => {
    plan.tables.codes_promo = { data: null, error: null }
    const { res, body } = await poster({ code_promo: 'FAUX' })
    expect(res.status).toBe(400)
    expect(body.error).toBe('Ce code n’existe pas.')
    expect(rpcAppels).toHaveLength(0)
  })

  it('refuse un code déjà utilisé avec ce numéro de téléphone', async () => {
    plan.tables.codes_promo = { data: CODE, error: null }
    plan.countMois = 1 // une réservation non annulée existe déjà avec ce code et ce numéro
    const { res, body } = await poster({ code_promo: 'KOOKII10' })
    expect(res.status).toBe(400)
    expect(body.error).toMatch(/déjà été utilisé/)
    expect(rpcAppels).toHaveLength(0)
  })

  it('face à une promotion moins avantageuse, le code l’emporte (jamais les deux)', async () => {
    plan.tables.codes_promo = { data: CODE, error: null }
    plan.countMois = 0
    plan.tables.promotions = { data: { id: 'promo-1', nom: 'Noël', type_remise: 'pourcentage', valeur: 5, service_ids: null }, error: null }
    await poster({ code_promo: 'KOOKII10' })
    expect(reserv().booked_price).toBe(54)
    expect(reserv().code_promo_id).toBe('code-1')
    expect(reserv()).not.toHaveProperty('promotion_id')
  })

  it('face à une promotion plus avantageuse, la promotion s’applique et le code n’est pas consommé', async () => {
    plan.tables.codes_promo = { data: CODE, error: null }
    plan.countMois = 0
    plan.tables.promotions = { data: { id: 'promo-1', nom: 'Noël', type_remise: 'pourcentage', valeur: 20, service_ids: null }, error: null }
    await poster({ code_promo: 'KOOKII10' })
    expect(reserv().booked_price).toBe(48)
    expect(reserv().promotion_id).toBe('promo-1')
    expect(reserv()).not.toHaveProperty('code_promo_id')
  })

  it('sans code, n’envoie aucune colonne de code (la base ne les a peut-être pas)', async () => {
    await poster({})
    expect(reserv()).not.toHaveProperty('code_promo_id')
    expect(reserv()).not.toHaveProperty('code_promo_remise')
  })
})

describe('POST /api/bookings — page « proposition »', () => {
  it('refuse toute réservation sur une page d\'aperçu', async () => {
    // Ces pages sont construites avant que le laveur ait un compte. Accepter
    // une réservation l'engagerait sur un rendez-vous qu'il n'a jamais accepté.
    avecWasher({ is_preview: true })
    const { res, body } = await poster()
    expect(res.status).toBe(403)
    expect(body.error).toMatch(/aperçu/)
    expect(rpcAppels).toHaveLength(0)
  })

  it('refuse même au laveur lui-même', async () => {
    // Le bouton n'existe pas dans l'interface, mais la route reste appelable
    // directement : le refus doit tenir sans dépendre du navigateur.
    plan.session = { id: 'user-1' }
    avecWasher({ is_preview: true })
    const { res } = await poster()
    expect(res.status).toBe(403)
    expect(rpcAppels).toHaveLength(0)
  })

  it('laisse passer une page normale', async () => {
    avecWasher({ is_preview: false })
    expect((await poster()).res.status).toBe(201)
  })
})

describe('POST /api/bookings — le laveur qui saisit son propre rendez-vous', () => {
  // Il connaît son métier : un lavage à 3 h du matin, un jour de congé ou daté d'hier est un
  // rattrapage légitime, pas une anomalie. La session (cookies) l'identifie, mais ne suffit plus
  // seule depuis la faille du 2026-10-06 (voir le commentaire sur `isOwner` dans la route) : il
  // faut AUSSI que la requête se déclare explicitement comme une saisie d'agenda
  // (`saisie_par_laveur: true`), jamais envoyé par le formulaire public — d'où ce champ sur
  // chaque appel de ce bloc, plutôt que sur la session seule.
  beforeEach(() => { plan.utilisateur = null; plan.session = { id: 'user-1' } })

  it('accepte un créneau hors de ses horaires', async () => {
    const { res } = await poster({ scheduled_at: '2026-09-11T01:00:00Z', saisie_par_laveur: true })
    expect(res.status).toBe(201)
  })

  it('accepte un jour où il est en congé', async () => {
    plan.tables.availabilities = { data: [{ day_of_week: 1, start_time: '09:00', end_time: '18:00' }], error: null }
    const { res } = await poster({ saisie_par_laveur: true })
    expect(res.status).toBe(201)
  })

  it('accepte une date déjà passée', async () => {
    const { res } = await poster({ scheduled_at: '2026-09-01T08:00:00Z', saisie_par_laveur: true })
    expect(res.status).toBe(201)
  })

  it('marque le rendez-vous comme saisi par le laveur, donc jamais masqué ni compté', async () => {
    await poster({ saisie_par_laveur: true })
    expect(majAppels).toEqual([{ table: 'bookings', valeurs: { saisie_par_laveur: true } }])
  })

  it('ne le traite pas comme une réservation au-delà du quota, même en offre Découverte pleine', async () => {
    avecWasher({ plan: 'decouverte' })
    plan.countMois = 5
    await poster({ saisie_par_laveur: true })
    expect(sendWasherBookingLocked).not.toHaveBeenCalled()
  })

  it('la session seule, SANS la déclarer, ne suffit plus : traité comme un visiteur', async () => {
    // La faille corrigée le 2026-10-06 : un laveur connecté qui remplissait le
    // formulaire PUBLIC (même sa propre page, par exemple pour la tester)
    // voyait sa réservation échapper au quota et au masquage, alors qu'elle
    // vient du même endroit qu'une réservation cliente ordinaire.
    const { res } = await poster({ scheduled_at: '2026-09-11T01:00:00Z' })
    expect(res.status).toBe(409)
    expect(majAppels).toHaveLength(0)
  })

  it('ne lève RIEN pour la session d un autre laveur', async () => {
    plan.session = { id: 'quelqu-un-dautre' }
    const { res, body } = await poster({ scheduled_at: '2026-09-11T01:00:00Z', saisie_par_laveur: true })
    expect(res.status).toBe(409)
    expect(body.error).toMatch(/horaires/)
  })

  it('un prix tapé plus bas devient une remise gardée en mémoire', async () => {
    const { res, body } = await poster({ saisie_par_laveur: true, booked_price: 45 })
    expect(res.status).toBe(201)
    const reserv = rpcAppels[0].args.p_booking as Record<string, unknown>
    expect(reserv.booked_price).toBe(45)
    expect(reserv.remise_laveur).toBe(15)
    expect(body.data).toMatchObject({ booked_price: 45, remise_laveur: 15 })
  })

  it('un prix tapé plus haut est ignoré : seulement à la baisse', async () => {
    await poster({ saisie_par_laveur: true, booked_price: 90 })
    const reserv = rpcAppels[0].args.p_booking as Record<string, unknown>
    expect(reserv.booked_price).toBe(60)
    expect(reserv).not.toHaveProperty('remise_laveur')
  })

  it('le prix calculé laissé tel quel : aucune remise, aucune colonne envoyée', async () => {
    await poster({ saisie_par_laveur: true, booked_price: 60 })
    expect(rpcAppels[0].args.p_booking as Record<string, unknown>).not.toHaveProperty('remise_laveur')
  })

  // « Autre option » du formulaire « Nouveau rendez-vous » (lib/optionsRendezVousManuel.ts, 2026-12-31).
  const autreOption = { id: 'supplement:nouveau-1', label: 'Poils d’animaux', price: 15, category: 'supplement' }

  it('une autre option (nom et prix libres) s’ajoute au prix, avec un identifiant refait', async () => {
    const { res, body } = await poster({ saisie_par_laveur: true, booked_price: 75, selected_addons: [autreOption] })
    expect(res.status).toBe(201)
    const reserv = rpcAppels[0].args.p_booking as Record<string, unknown>
    expect(reserv.booked_price).toBe(75)
    expect(reserv).not.toHaveProperty('remise_laveur')
    const options = reserv.selected_addons as { id: string; label: string; price: number }[]
    expect(options).toHaveLength(1)
    expect(options[0]).toMatchObject({ label: 'Poils d’animaux', price: 15, category: 'supplement' })
    expect(options[0].id).toMatch(/^supplement:/)
    expect(options[0].id).not.toBe('supplement:nouveau-1')
    expect(body.data.selected_addons).toEqual(options)
  })

  it('formulaire public : une autre option envoyée est ignorée, le prix ne bouge pas', async () => {
    plan.session = null
    await poster({ selected_addons: [autreOption] })
    const reserv = rpcAppels[0].args.p_booking as Record<string, unknown>
    expect(reserv.booked_price).toBe(60)
    expect(reserv.selected_addons).toEqual([])
  })
})

describe('POST /api/bookings — un client ne fixe jamais son prix, même plus bas', () => {
  it('formulaire public : le prix tapé est ignoré, pas de remise', async () => {
    await poster({ booked_price: 10 })
    const reserv = rpcAppels[0].args.p_booking as Record<string, unknown>
    expect(reserv.booked_price).toBe(60)
    expect(reserv).not.toHaveProperty('remise_laveur')
  })

  it('session d’un autre laveur qui se déclare saisie d’agenda : pas de remise', async () => {
    plan.utilisateur = null
    plan.session = { id: 'quelqu-un-dautre' }
    const { res } = await poster({ saisie_par_laveur: true, booked_price: 10 })
    expect(res.status).toBe(201)
    const reserv = rpcAppels[0].args.p_booking as Record<string, unknown>
    expect(reserv.booked_price).toBe(60)
    expect(reserv).not.toHaveProperty('remise_laveur')
  })
})

describe('POST /api/bookings — email du client facultatif pour le laveur seulement', () => {
  it('la page publique refuse toujours une réservation sans email', async () => {
    const { res, body } = await poster({ client_email: '' })
    expect(res.status).toBe(400)
    expect(body.error).toBe('Email du client requis')
  })

  it('le laveur peut saisir un rendez-vous pris par téléphone sans email, et rien ne part au client', async () => {
    plan.utilisateur = null
    plan.session = { id: 'user-1' }
    sendBookingRequest.mockClear()
    const { res } = await poster({ client_email: '', saisie_par_laveur: true })
    expect(res.status).toBe(201)
    expect(sendBookingRequest).not.toHaveBeenCalled()
  })

  it('un email fourni doit rester valide', async () => {
    const { res } = await poster({ client_email: 'pas-un-email' })
    expect(res.status).toBe(400)
  })
})

describe('POST /api/bookings — un visiteur ne marque rien', () => {
  it('ne pose pas la marque « saisi par le laveur » sur une réservation publique', async () => {
    await poster()
    expect(majAppels).toHaveLength(0)
  })
})

describe('POST /api/bookings — cloisonnement entre laveurs (H2)', () => {
  it('refuse une prestation qui appartient à un autre laveur', async () => {
    plan.tables.services = { data: { ...SERVICE_DEFAUT, washer_id: 'un-autre-laveur' }, error: null }
    const { res, body } = await poster()
    expect(res.status).toBe(404)
    expect(body.error).toBe('Prestation introuvable')
    expect(rpcAppels).toHaveLength(0)
  })
})

describe('POST /api/bookings — réservation le jour même', () => {
  it('refuse un rendez-vous pour aujourd’hui si le laveur n’a pas activé le jour même', async () => {
    // "Maintenant" simulé : 2026-09-09T09:00:00Z (mercredi, 11h à Paris).
    const { res, body } = await poster({ scheduled_at: '2026-09-09T14:00:00Z' })
    expect(res.status).toBe(400)
    expect(body.error).toMatch(/jour même/)
    expect(rpcAppels).toHaveLength(0)
  })

  it('accepte un rendez-vous pour aujourd’hui si le laveur l’a activé', async () => {
    avecWasher({ reservation_jour_meme: true })
    // Le laveur par défaut n'ouvre que le vendredi ; on ouvre aussi le
    // mercredi (day_of_week 3) pour isoler le seul contrôle qui nous intéresse.
    plan.tables.availabilities = { data: [{ day_of_week: 3, start_time: '09:00', end_time: '18:00' }], error: null }
    const { res } = await poster({ scheduled_at: '2026-09-09T14:00:00Z' })
    expect(res.status).toBe(201)
  })

  it('un rendez-vous saisi par le laveur lui-même n’est jamais bloqué par ce contrôle', async () => {
    // Même sans le réglage activé : c'est son métier, pas une anomalie
    // (même principe que verdictDate/creneauDansOuverture juste au-dessus).
    plan.session = { id: 'user-1' }
    plan.tables.availabilities = { data: [{ day_of_week: 3, start_time: '09:00', end_time: '18:00' }], error: null }
    const { res } = await poster({ scheduled_at: '2026-09-09T14:00:00Z', saisie_par_laveur: true })
    expect(res.status).toBe(201)
  })
})

describe('POST /api/bookings — le moment demandé (H3)', () => {
  it('refuse une date déjà passée', async () => {
    const { res } = await poster({ scheduled_at: '2020-06-01T08:00:00Z' })
    expect(res.status).toBe(400)
    expect(rpcAppels).toHaveLength(0)
  })

  it('refuse une date au-delà de l horizon de réservation', async () => {
    const { res } = await poster({ scheduled_at: '2030-06-01T08:00:00Z' })
    expect(res.status).toBe(400)
    expect(rpcAppels).toHaveLength(0)
  })

  it('refuse un créneau hors des horaires du laveur', async () => {
    // 01:00 UTC = 03:00 à Paris, un vendredi : jamais proposé par l'interface.
    const { res, body } = await poster({ scheduled_at: '2026-09-11T01:00:00Z' })
    expect(res.status).toBe(409)
    expect(body.error).toMatch(/horaires/)
    expect(rpcAppels).toHaveLength(0)
  })

  it('refuse un créneau un jour de fermeture', async () => {
    plan.tables.availabilities = { data: [{ day_of_week: 1, start_time: '09:00', end_time: '18:00' }], error: null }
    const { res } = await poster()
    expect(res.status).toBe(409)
    expect(rpcAppels).toHaveLength(0)
  })

  it('refuse une prestation qui déborderait après la fermeture', async () => {
    plan.tables.services = { data: { ...SERVICE_DEFAUT, duration_minutes: 600 }, error: null }
    const { res } = await poster()
    expect(res.status).toBe(409)
    expect(rpcAppels).toHaveLength(0)
  })

  it('refuse plutôt que de réserver à l aveugle si les horaires sont illisibles', async () => {
    plan.tables.availabilities = { data: null, error: { message: 'GRANT manquant' } }
    const { res } = await poster()
    expect(res.status).toBe(503)
    expect(rpcAppels).toHaveLength(0)
  })

  it('refuse plutôt que de réserver à l aveugle si les congés sont illisibles', async () => {
    plan.tables.unavailabilities = { data: null, error: { message: 'GRANT manquant' } }
    const { res } = await poster()
    expect(res.status).toBe(503)
    expect(rpcAppels).toHaveLength(0)
  })

  it('refuse un jour de congé complet, avec un message qui l explique', async () => {
    plan.tables.unavailabilities = { data: [
      { start_date: '2026-09-10', end_date: '2026-09-12', team_members_off: 1 },
    ], error: null }
    const { res, body } = await poster()
    expect(res.status).toBe(409)
    expect(body.error).toMatch(/absent/)
    expect(rpcAppels).toHaveLength(0)
  })
})

describe('POST /api/bookings — zone desservie (H3)', () => {
  it('refuse une adresse hors zone', async () => {
    avecWasher({ zone_config: { enabled: true, type: 'departments', departments: ['89'] } })
    vi.stubGlobal('fetch', vi.fn(async () => ({
      json: async () => ({ features: [{ properties: { context: '13, Bouches-du-Rhône, PACA' } }] }),
    } as unknown as Response)))

    const { res, body } = await poster({ address: '1 rue X, 13001 Marseille' })
    expect(res.status).toBe(409)
    expect(body.error).toMatch(/zone/)
    expect(rpcAppels).toHaveLength(0)
    vi.unstubAllGlobals()
  })

  it('laisse passer une adresse dans la zone', async () => {
    avecWasher({ zone_config: { enabled: true, type: 'departments', departments: ['89'] } })
    vi.stubGlobal('fetch', vi.fn(async () => ({
      json: async () => ({ features: [{ properties: { context: '89, Yonne, Bourgogne' } }] }),
    } as unknown as Response)))

    const { res } = await poster()
    expect(res.status).toBe(201)
    vi.unstubAllGlobals()
  })
})

describe('POST /api/bookings — capacité et concurrence (H4)', () => {
  it('transmet la capacité du jour à la fonction atomique', async () => {
    avecWasher({ team_size: 3, plan: 'business' })
    await poster()
    expect(rpcAppels[0].args.p_capacity).toBe(3)
  })

  it('déduit les absences de la capacité du jour', async () => {
    avecWasher({ team_size: 3, plan: 'business' })
    plan.tables.unavailabilities = { data: [
      { start_date: '2026-09-11', end_date: '2026-09-11', team_members_off: 2 },
    ], error: null }
    await poster()
    expect(rpcAppels[0].args.p_capacity).toBe(1)
  })

  // CRENEAU = vendredi 11/09/2026 à 10h (Paris), 60 min.
  it('refuse un créneau dans une plage horaire bloquée, avec un message qui l explique', async () => {
    plan.tables.unavailabilities = { data: [
      { start_date: '2026-09-11', end_date: '2026-09-11', team_members_off: 1, start_time: '09:00:00', end_time: '12:00:00' },
    ], error: null }
    const { res, body } = await poster()
    expect(res.status).toBe(409)
    expect(body.error).toMatch(/pas disponible sur ce créneau/)
    expect(rpcAppels).toHaveLength(0)
  })

  it('refuse un rendez-vous qui déborde sur la plage bloquée', async () => {
    plan.tables.unavailabilities = { data: [
      { start_date: '2026-09-11', end_date: '2026-09-11', team_members_off: 1, start_time: '10:30:00', end_time: '12:00:00' },
    ], error: null }
    const { res } = await poster()
    expect(res.status).toBe(409)
    expect(rpcAppels).toHaveLength(0)
  })

  it('accepte le même jour hors de la plage bloquée', async () => {
    plan.tables.unavailabilities = { data: [
      { start_date: '2026-09-11', end_date: '2026-09-11', team_members_off: 1, start_time: '14:00:00', end_time: '17:00:00' },
    ], error: null }
    const { res } = await poster()
    expect(res.status).toBe(201)
    expect(rpcAppels[0].args.p_capacity).toBe(1)
  })

  it('équipe : une plage bloquée pour un laveur réduit la capacité du créneau', async () => {
    avecWasher({ team_size: 2, plan: 'business' })
    plan.tables.unavailabilities = { data: [
      { start_date: '2026-09-11', end_date: '2026-09-11', team_members_off: 1, start_time: '09:00:00', end_time: '12:00:00' },
    ], error: null }
    const { res } = await poster()
    expect(res.status).toBe(201)
    expect(rpcAppels[0].args.p_capacity).toBe(1)
  })

  it('le laveur qui saisit lui-même un rendez-vous peut l ajouter sur sa plage bloquée', async () => {
    plan.utilisateur = null; plan.session = { id: 'user-1' }
    plan.tables.unavailabilities = { data: [
      { start_date: '2026-09-11', end_date: '2026-09-11', team_members_off: 1, start_time: '09:00:00', end_time: '12:00:00' },
    ], error: null }
    const { res } = await poster({ saisie_par_laveur: true })
    expect(res.status).toBe(201)
  })

  it('traduit un créneau plein en refus clair, pas en erreur serveur', async () => {
    plan.rpc = { data: null, error: { message: 'SLOT_TAKEN' } }
    const { res, body } = await poster()
    expect(res.status).toBe(409)
    expect(body.error).toMatch(/réservé/)
  })

  it('remonte une vraie panne d écriture comme une erreur serveur', async () => {
    plan.rpc = { data: null, error: { message: 'connexion perdue' } }
    const { res } = await poster()
    expect(res.status).toBe(500)
  })
})

describe('POST /api/bookings — garde-fous existants', () => {
  it('refuse un abonnement expiré au-delà du délai de grâce', async () => {
    avecWasher({ subscription_status: 'past_due', subscription_ends_at: '2026-01-01T00:00:00Z' })
    const { res } = await poster()
    expect(res.status).toBe(403)
    expect(rpcAppels).toHaveLength(0)
  })

  it('refuse au-delà du plafond quotidien du laveur', async () => {
    plan.countJour = 60
    const { res } = await poster()
    expect(res.status).toBe(429)
    expect(rpcAppels).toHaveLength(0)
  })

  it('le plafond quotidien ne bloque jamais le laveur qui saisit son propre rendez-vous (F9)', async () => {
    plan.countJour = 60
    plan.session = { id: 'user-1' }
    const { res } = await poster({ saisie_par_laveur: true })
    expect(res.status).toBe(201)
  })

  it('avale silencieusement une soumission de robot', async () => {
    const { res } = await poster({ hp: 'rempli par un bot' })
    expect(res.status).toBe(201)
    expect(rpcAppels).toHaveLength(0)
  })

  it('refuse un corps de requête invalide', async () => {
    const res = await POST(requete({ washer_id: 'pas-un-uuid' }))
    expect(res.status).toBe(400)
    expect(rpcAppels).toHaveLength(0)
  })
})

// ─────────────────────────────────────────────────────────────────────────────
// Quota mensuel de réservations (grille 2026)
//
// C'est LA limite qui sépare les offres : Découverte 5, Starter 15, Pro et
// Business sans plafond. Elle est vérifiée ici, côté serveur, parce que la
// page de réservation est publique — le formulaire du navigateur ne protège
// rien du tout.
// ─────────────────────────────────────────────────────────────────────────────
// ─────────────────────────────────────────────────────────────────────────────
// Quota mensuel : au-delà, on accepte quand même (grille 2026)
//
// Le refus faisait payer au client la limite d'un logiciel qu'il n'a pas
// choisi : il repartait, et le laveur perdait un lavage sans savoir qu'on
// l'avait sollicité. Désormais la réservation est enregistrée ; ce qui est
// plafonné, c'est ce que le laveur en VOIT.
//
// Ces tests portent donc sur deux choses : la réservation existe bel et bien,
// et le laveur est prévenu SANS rien apprendre.
// ─────────────────────────────────────────────────────────────────────────────
describe('POST /api/bookings — au-delà du quota mensuel', () => {
  describe('offre Découverte — 5 par mois', () => {
    beforeEach(() => { avecWasher({ plan: 'decouverte' }) })

    it('accepte la cinquième réservation du mois', async () => {
      plan.countMois = 4
      const { res } = await poster()
      expect(res.status).toBe(201)
      expect(rpcAppels).toHaveLength(1)
    })

    it('ACCEPTE AUSSI la sixième — le client ne doit jamais être refusé', async () => {
      plan.countMois = 5
      const { res } = await poster()
      expect(res.status).toBe(201)
      expect(rpcAppels).toHaveLength(1)
    })

    it('accepte la centième', async () => {
      plan.countMois = 99
      expect((await poster()).res.status).toBe(201)
    })

    it('ne dit rien au client de la situation du prestataire', async () => {
      // Le visiteur d'une page publique n'a pas à savoir sur quelle offre est
      // le laveur : ce serait une information commerciale sur son dos.
      plan.countMois = 5
      const { body } = await poster()
      expect(JSON.stringify(body)).not.toMatch(/offre|abonnement|quota|bloqu/i)
    })

    it('accepte aussi une saisie manuelle du laveur', async () => {
      plan.countMois = 5
      plan.utilisateur = { id: 'user-1' }   // le propriétaire de la fiche
      const { res } = await poster()
      expect(res.status).toBe(201)
    })
  })

  describe('ce que le laveur apprend', () => {
    it('tait le nom et l’heure, au-delà du quota : le jour seul', async () => {
      // Le nom suffirait à rappeler le client par ses propres moyens — et il
      // s'afficherait sur l'écran verrouillé du téléphone. L'heure permettrait
      // d'honorer le rendez-vous sans jamais payer.
      avecWasher({ plan: 'decouverte' })
      plan.countMois = 5
      await poster()
      const envoi = notifierLaveur.mock.calls.at(-1)![1]
      expect(envoi.title).not.toMatch(/Jean|Test/)
      expect(envoi.body).not.toMatch(/Jean|Test/)
      expect(envoi.body).toMatch(/vendredi 11 septembre/)
      expect(envoi.body).not.toMatch(/\d{1,2}:\d{2}/)
      expect(envoi.body).not.toMatch(/Auxerre|Colbert/)
      expect(envoi.url).toBe('/dashboard/abonnement')
    })

    it('reçoit une notification COMPLÈTE dans le quota', async () => {
      avecWasher({ plan: 'decouverte' })
      plan.countMois = 2
      await poster()
      const envoi = notifierLaveur.mock.calls.at(-1)![1]
      expect(envoi.body).toMatch(/Jean Test/)
      expect(envoi.url).toMatch(/calendrier/)
    })

    it('reçoit un email dédié, sans nom, adresse ni téléphone', async () => {
      // Gabarit à part : l'email complet compose le téléphone, l'adresse et le
      // montant à une dizaine d'endroits, un seul oubli révélerait tout.
      avecWasher({ plan: 'decouverte' })
      plan.countMois = 5
      await poster()
      expect(sendWasherNotification).not.toHaveBeenCalled()
      const envoi = sendWasherBookingLocked.mock.calls.at(-1)![0]
      expect(Object.keys(envoi)).not.toContain('clientName')
      expect(JSON.stringify(envoi)).not.toMatch(/Jean|Test/)
      expect(Object.keys(envoi)).not.toContain('clientPhone')
      expect(Object.keys(envoi)).not.toContain('address')
    })

    it('reçoit un email COMPLET dans le quota', async () => {
      avecWasher({ plan: 'decouverte' })
      plan.countMois = 0
      await poster()
      const envoi = sendWasherNotification.mock.calls.at(-1)![0]
      expect(envoi.clientName).toBe('Jean Test')
      expect(envoi.clientPhone).toBe('0612345678')
    })
  })

  describe('offre Starter — 15 par mois', () => {
    beforeEach(() => { avecWasher({ plan: 'starter' }) })

    it('accepte la quinzième, en clair', async () => {
      plan.countMois = 14
      await poster()
      expect(notifierLaveur.mock.calls.at(-1)![1].url).toMatch(/calendrier/)
    })

    it('accepte la seizième, masquée', async () => {
      plan.countMois = 15
      const { res } = await poster()
      expect(res.status).toBe(201)
      expect(notifierLaveur.mock.calls.at(-1)![1].url).toBe('/dashboard/abonnement')
    })

    it('n’est pas plafonné à 30 — c’est bien 15 qui a été retenu', async () => {
      plan.countMois = 20
      await poster()
      expect(notifierLaveur.mock.calls.at(-1)![1].url).toBe('/dashboard/abonnement')
    })
  })

  describe('offres sans plafond', () => {
    it('ne masque jamais rien au Pro ni au Business', async () => {
      for (const offre of ['pro', 'business']) {
        avecWasher({ plan: offre })
        plan.countMois = 5000
        await poster()
        expect(notifierLaveur.mock.calls.at(-1)![1].url, offre).toMatch(/calendrier/)
      }
    })

    it('ne masque rien à un client historique avec « decouverte » en base', async () => {
      avecWasher({ plan: 'decouverte', grandfathered: true })
      plan.countMois = 5000
      await poster()
      expect(notifierLaveur.mock.calls.at(-1)![1].url).toMatch(/calendrier/)
    })

    it('traite un ancien plan « essentiel » comme le Pro', async () => {
      avecWasher({ plan: 'essentiel' })
      plan.countMois = 5000
      await poster()
      expect(notifierLaveur.mock.calls.at(-1)![1].url).toMatch(/calendrier/)
    })
  })

  describe('lecture du compteur', () => {
    it('accepte EN CLAIR si le comptage échoue', async () => {
      // Il n'y a plus rien à bloquer, donc plus rien à protéger par un refus.
      // Au pire la réservation s'affiche chez un laveur qui aurait dû la voir
      // masquée : on préfère cette erreur à l'inverse, qui lui cacherait un
      // vrai rendez-vous.
      avecWasher({ plan: 'decouverte' })
      plan.countMois = 0
      plan.erreurCountMois = { message: 'RLS' }
      const { res } = await poster()
      expect(res.status).toBe(201)
      expect(notifierLaveur.mock.calls.at(-1)![1].url).toMatch(/calendrier/)
    })

    it('n’interroge pas le compteur mensuel pour une offre sans plafond', async () => {
      // Le comptage coûte une requête à chaque réservation : inutile de la
      // payer pour les offres qui n'ont rien à plafonner.
      avecWasher({ plan: 'pro' })
      plan.erreurCountMois = { message: 'si cette lecture avait lieu, elle masquerait' }
      await poster()
      expect(notifierLaveur.mock.calls.at(-1)![1].url).toMatch(/calendrier/)
    })

    it('traite un plan inconnu en base comme l’offre gratuite', async () => {
      avecWasher({ plan: 'offre_fantome' })
      plan.countMois = 5
      await poster()
      expect(notifierLaveur.mock.calls.at(-1)![1].url).toBe('/dashboard/abonnement')
    })
  })

  describe('ordre des contrôles', () => {
    it('refuse toujours une page « proposition »', async () => {
      avecWasher({ plan: 'pro', is_preview: true })
      const { res } = await poster()
      expect(res.status).toBe(403)
      expect(rpcAppels).toHaveLength(0)
    })

    it('masque même chez un laveur dont l’abonnement est actif', async () => {
      // Le statut d'abonnement dit qu'on a payé ; le plan dit ce qu'on a payé.
      // Les confondre rendrait le plafond inopérant sur tous les comptes actifs.
      avecWasher({ plan: 'decouverte', subscription_status: 'active' })
      plan.countMois = 5
      await poster()
      expect(notifierLaveur.mock.calls.at(-1)![1].url).toBe('/dashboard/abonnement')
    })
  })
})

describe('POST /api/bookings — fin d’essai selon l’âge du compte', () => {
  const BASCULE = new Date(RETOUR_GRATUIT_POUR_COMPTES_CREES_DES).getTime()
  const JOUR = 24 * 60 * 60 * 1000
  // L'horloge des tests est figée au 2026-09-09 (voir beforeEach) : on prend
  // des échéances très antérieures pour que la grâce de 30 jours soit dépassée.
  const ESSAI_FINI_DEPUIS_LONGTEMPS = '2026-01-01T00:00:00.000Z'

  it('coupe encore la page d’un client existant — aucun changement pour lui', () => {
    // L'exigence numéro un de cette livraison : les comptes déjà en place ne
    // changent pas de comportement du jour au lendemain.
    avecWasher({
      plan: 'pro',
      created_at: new Date(BASCULE - 30 * JOUR).toISOString(),
      subscription_status: 'trial',
      trial_ends_at: ESSAI_FINI_DEPUIS_LONGTEMPS,
      subscription_ends_at: null,
    })
    return poster().then(({ res, body }) => {
      expect(res.status).toBe(403)
      expect(body.error).toMatch(/ne sont plus disponibles/)
      expect(rpcAppels).toHaveLength(0)
    })
  })

  it('laisse tourner la page d’un compte neuf, plafonnée à 5 par mois', async () => {
    avecWasher({
      plan: 'pro',
      created_at: new Date(BASCULE + 30 * JOUR).toISOString(),
      subscription_status: 'trial',
      trial_ends_at: ESSAI_FINI_DEPUIS_LONGTEMPS,
      subscription_ends_at: null,
    })
    plan.countMois = 2
    const { res } = await poster()
    expect(res.status).toBe(201)
    expect(rpcAppels).toHaveLength(1)
  })

  it('accepte la sixième, masquée, sur ce même compte neuf', async () => {
    // Retombé sur Découverte, il garde une page qui prend des réservations —
    // il n'en voit simplement plus le détail au-delà de cinq.
    avecWasher({
      plan: 'pro',
      created_at: new Date(BASCULE + 30 * JOUR).toISOString(),
      subscription_status: 'trial',
      trial_ends_at: ESSAI_FINI_DEPUIS_LONGTEMPS,
      subscription_ends_at: null,
    })
    plan.countMois = 5
    const { res } = await poster()
    expect(res.status).toBe(201)
    expect(notifierLaveur.mock.calls.at(-1)![1].url).toBe('/dashboard/abonnement')
  })

  it('ne coupe RIEN à un compte neuf, quel que soit son statut', async () => {
    // Couper la page ET masquer serait punir deux fois — et couper punirait
    // surtout le client, qui n'a rien demandé. Un compte neuf, essai fini,
    // au-delà du quota : sa page réserve quand même.
    avecWasher({
      plan: 'pro',
      created_at: new Date(BASCULE + 30 * JOUR).toISOString(),
      subscription_status: 'expired',
      trial_ends_at: ESSAI_FINI_DEPUIS_LONGTEMPS,
      subscription_ends_at: ESSAI_FINI_DEPUIS_LONGTEMPS,
    })
    plan.countMois = 5
    const { res, body } = await poster()
    expect(res.status).toBe(201)
    expect(JSON.stringify(body)).not.toMatch(/ne sont plus disponibles/)
  })

  it('ne touche pas un compte neuf qui paie', async () => {
    avecWasher({
      plan: 'pro',
      created_at: new Date(BASCULE + 30 * JOUR).toISOString(),
      subscription_status: 'active',
      trial_ends_at: ESSAI_FINI_DEPUIS_LONGTEMPS,
    })
    plan.countMois = 500
    expect((await poster()).res.status).toBe(201)
  })

  it('ne touche pas un compte neuf pendant son essai', async () => {
    avecWasher({
      plan: 'pro',
      created_at: new Date(BASCULE + 30 * JOUR).toISOString(),
      subscription_status: 'trial',
      trial_ends_at: '2027-01-01T00:00:00.000Z',
    })
    plan.countMois = 500
    expect((await poster()).res.status).toBe(201)
  })

  it('ne touche pas un client historique créé après la bascule', async () => {
    avecWasher({
      plan: 'pro', grandfathered: true,
      created_at: new Date(BASCULE + 30 * JOUR).toISOString(),
      subscription_status: 'expired',
      trial_ends_at: ESSAI_FINI_DEPUIS_LONGTEMPS,
    })
    plan.countMois = 500
    expect((await poster()).res.status).toBe(201)
  })
})

describe('POST /api/bookings — acompte', () => {
  const ACOMPTE = { actif: true, type: 'pourcentage', valeur: 30, liens: { sumup: 'https://sumup.me/eclat', paypal: 'https://paypal.me/eclat' }, delai_heures: 24, remboursable: true, remboursement_heures: 48 }

  it('calcule l’acompte sur le total, le trace et renvoie le lien de paiement', async () => {
    avecWasher({ acompte: ACOMPTE })
    const { res, body } = await poster({ acompte_accepte: true })
    expect(res.status).toBe(201)
    const reserv = rpcAppels[0].args.p_booking as Record<string, unknown>
    expect(reserv.acompte_montant).toBe(18) // 30 % de 60
    expect(reserv.acompte_statut).toBe('en_attente')
    expect(typeof reserv.acompte_echeance).toBe('string')
    expect(reserv.acompte_accepte).toBe(true)
    expect(body.data.acompte.montant).toBe(18)
    expect(body.data.acompte.liens).toEqual([
      { cle: 'paypal', libelle: 'PayPal', url: 'https://paypal.me/eclat/18.00EUR', montantExact: true },
      { cle: 'sumup', libelle: 'SumUp', url: 'https://sumup.me/eclat', montantExact: false },
    ])
  })

  it('refuse une réservation avec acompte dont les conditions ne sont pas cochées', async () => {
    avecWasher({ acompte: ACOMPTE })
    const { res, body } = await poster({})
    expect(res.status).toBe(400)
    expect(body.error).toMatch(/conditions de l’acompte/)
    expect(rpcAppels).toHaveLength(0)
    expect((await poster({ acompte_accepte: false })).res.status).toBe(400)
  })

  it('acompte désactivé ou réglages abîmés : aucune colonne d’acompte envoyée', async () => {
    avecWasher({ acompte: { ...ACOMPTE, actif: false } })
    await poster({ acompte_accepte: true })
    expect(rpcAppels[0].args.p_booking).not.toHaveProperty('acompte_montant')
    expect(rpcAppels[0].args.p_booking).not.toHaveProperty('acompte_accepte')
    rpcAppels.length = 0
    avecWasher({ acompte: { ...ACOMPTE, liens: { stripe: 'pas un lien' } } })
    const { body } = await poster({})
    expect(rpcAppels[0].args.p_booking).not.toHaveProperty('acompte_statut')
    expect(body.data).not.toHaveProperty('acompte')
  })
})

describe('POST /api/bookings — carte de fidélité', () => {
  const FIDELITE = { actif: true, tampons: 10, recompense: 'pourcentage', valeur: 50 }
  // La carte suit le téléphone (2026-10-18), mêmes chiffres écrits autrement ; elle ne se montre
  // que si l'email va avec le numéro (2026-10-19) : ici le même, à la casse près.
  const termines = (n: number, vehicle_count = 1, client_email = 'Client@Test.fr') => Array.from({ length: n }, () => ({ status: 'done', fidelite_remise: null, vehicle_count, client_email, client_phone: '06 12 34 56 78' }))

  it('carte pleine : applique la récompense, la trace et renvoie la carte', async () => {
    avecWasher({ fidelite: FIDELITE })
    plan.tables.fidelite_cartes = { data: { jeton: 'a'.repeat(36), ajustement: 0 }, error: null }
    plan.tables.bookings = { data: termines(10), error: null }
    const { res, body } = await poster({ client_email: 'client@test.fr' })
    expect(res.status).toBe(201)
    const reserv = rpcAppels[0].args.p_booking as Record<string, unknown>
    expect(reserv.fidelite_remise).toBe(30) // 50 % de 60
    expect(reserv.booked_price).toBe(30)
    expect(body.data.fidelite).toMatchObject({ jeton: 'a'.repeat(36), remise: 30, etat: { disponibles: 0 } })
  })

  it('carte pas pleine : aucune remise, mais la carte est renvoyée', async () => {
    avecWasher({ fidelite: FIDELITE })
    plan.tables.fidelite_cartes = { data: { jeton: 'b'.repeat(36), ajustement: 0 }, error: null }
    plan.tables.bookings = { data: termines(3), error: null }
    const { body } = await poster({ client_email: 'client@test.fr' })
    expect(rpcAppels[0].args.p_booking).not.toHaveProperty('fidelite_remise')
    expect(body.data.fidelite.etat).toMatchObject({ progression: 3, requis: 10 })
  })

  it('un tampon par véhicule, si le laveur l’a choisi', async () => {
    avecWasher({ fidelite: { ...FIDELITE, tampon_par_vehicule: true } })
    plan.tables.fidelite_cartes = { data: { jeton: 'c'.repeat(36), ajustement: 0 }, error: null }
    plan.tables.bookings = { data: termines(4, 2), error: null }
    const { body } = await poster({ client_email: 'client@test.fr' })
    expect(body.data.fidelite.etat).toMatchObject({ progression: 8, requis: 10 })
    expect(body.data.fidelite.gain).toBe(1)
  })

  it('le numéro d’un autre, avec un autre email : ni sa récompense, ni sa carte', async () => {
    avecWasher({ fidelite: FIDELITE })
    plan.tables.fidelite_cartes = { data: { jeton: 'd'.repeat(36), ajustement: 0 }, error: null }
    plan.tables.bookings = { data: termines(10, 1, 'la-vraie-cliente@exemple.fr'), error: null }
    const { res, body } = await poster({ client_email: 'client@test.fr' })
    expect(res.status).toBe(201)
    const reserv = rpcAppels[0].args.p_booking as Record<string, unknown>
    expect(reserv).not.toHaveProperty('fidelite_remise')
    expect(reserv.booked_price).toBe(60)
    expect(body.data).not.toHaveProperty('fidelite')
  })

  it('un email vu seulement sur une réservation pas encore faite ne suffit pas', async () => {
    // Sinon deux réservations bidon d'affilée suffiraient à se faire reconnaître.
    avecWasher({ fidelite: FIDELITE })
    plan.tables.fidelite_cartes = { data: { jeton: 'e'.repeat(36), ajustement: 0 }, error: null }
    plan.tables.bookings = { data: [...termines(10, 1, 'la-vraie-cliente@exemple.fr'), { status: 'pending', fidelite_remise: null, vehicle_count: 1, client_email: 'client@test.fr', client_phone: '0612345678' }], error: null }
    const { body } = await poster({ client_email: 'client@test.fr' })
    expect(rpcAppels[0].args.p_booking).not.toHaveProperty('fidelite_remise')
    expect(body.data).not.toHaveProperty('fidelite')
  })

  it('sans carte de fidélité chez le laveur : rien ne change', async () => {
    const { body } = await poster({})
    expect(rpcAppels[0].args.p_booking).not.toHaveProperty('fidelite_remise')
    expect(body.data).not.toHaveProperty('fidelite')
  })
})

describe('POST /api/bookings — centre auto', () => {
  const CENTRE = { actif: true, adresse: '8 avenue Foch, 89000 Auxerre', lieux: 'les_deux' }

  it('au centre : adresse du centre en base, ni zone, ni déplacement, ni remise de trajet', async () => {
    const { computeTravelFee } = vi.mocked(await import('@/lib/travelFee'))
    computeTravelFee.mockClear()
    avecWasher({ centre_auto: CENTRE, zone_config: { enabled: true, type: 'departments', departments: ['75'] } })
    const { res } = await poster({ lieu: 'centre', address: '1 rue Inventée, 75001 Paris', is_smart_slot: true, smart_discount: 10 })
    expect(res.status).toBe(201)
    const reserv = rpcAppels[0].args.p_booking as Record<string, unknown>
    expect(reserv.address).toBe(CENTRE.adresse)
    expect(reserv.lieu).toBe('centre')
    expect(reserv.travel_fee).toBe(0)
    expect(reserv.is_smart_slot).toBe(false)
    expect(reserv.smart_discount).toBe(0)
    expect(computeTravelFee).not.toHaveBeenCalled()
    expect(sendBookingRequest).toHaveBeenCalledWith(expect.objectContaining({ lieu: 'centre', address: CENTRE.adresse }))
    expect(sendWasherNotification).toHaveBeenCalledWith(expect.objectContaining({ lieu: 'centre' }))
  })

  it('refuse le centre chez un laveur qui ne le propose pas', async () => {
    const { res } = await poster({ lieu: 'centre' })
    expect(res.status).toBe(409)
    expect(rpcAppels).toHaveLength(0)
  })

  it('centre seulement : refuse le domicile au client, l’accepte du laveur dans son agenda', async () => {
    avecWasher({ centre_auto: { ...CENTRE, lieux: 'centre' } })
    const refus = await poster({})
    expect(refus.res.status).toBe(409)
    expect(refus.body.error).toMatch(/centre auto/)

    plan.session = { id: 'user-1' }
    const { res } = await poster({ saisie_par_laveur: true })
    expect(res.status).toBe(201)
  })

  it('à domicile : la colonne lieu n’est jamais envoyée (valeur par défaut en base)', async () => {
    avecWasher({ centre_auto: CENTRE })
    const { res } = await poster({})
    expect(res.status).toBe(201)
    expect(rpcAppels[0].args.p_booking).not.toHaveProperty('lieu')
  })
})

describe('POST /api/bookings — plusieurs prestations', () => {
  const AUTRE = '33333333-3333-4333-8333-333333333333'
  const supplementaire = (id = AUTRE) => ({ id: `prestation:${id}`, label: 'Truqué', price: 0.01, category: 'prestation', duration_minutes: 1 })
  const JANTES = { id: AUTRE, name: 'Jantes', price: 40, vehicle_price_overrides: { SUV: 55 }, duration_minutes: 30, vehicle_types: ['citadine', 'SUV'], washer_id: WASHER, en_veille: false }
  const vehicule = (type = 'citadine') => ({ type, count: 1, unit_price: 60, addons: [supplementaire()] })

  beforeEach(() => {
    plan.tablesIn = { services: { data: [JANTES], error: null } }
    avecWasher({ plusieurs_prestations: true })
  })

  it('compte la prestation supplémentaire au prix du catalogue et bloque sa durée', async () => {
    const { res } = await poster({ vehicles_detail: [vehicule('SUV')] })
    expect(res.status).toBe(201)
    const reserv = rpcAppels[0].args.p_booking as Record<string, unknown>
    expect(reserv.booked_price).toBe(60 + 55) // le prix « truqué » du navigateur est ignoré
    const detail = reserv.vehicles_detail as { addons: { label: string; price: number; duration_minutes: number }[] }[]
    expect(detail[0].addons[0]).toMatchObject({ label: 'Jantes', price: 55, duration_minutes: 30 })
  })

  it('nomme toutes les prestations dans l’e-mail du client et la notification du laveur', async () => {
    const { res } = await poster({ vehicles_detail: [vehicule('SUV')] })
    expect(res.status).toBe(201)
    expect(sendBookingRequest).toHaveBeenCalledWith(expect.objectContaining({ serviceName: 'Lavage complet + Jantes' }))
    expect(sendWasherNotification).toHaveBeenCalledWith(expect.objectContaining({ serviceName: 'Lavage complet + Jantes' }))
    expect(JSON.stringify(notifierLaveur.mock.calls)).toContain('✨ Lavage complet + Jantes')
  })

  it('refuse quand le laveur n’a pas allumé le réglage', async () => {
    avecWasher({ plusieurs_prestations: false })
    const { res, body } = await poster({ vehicles_detail: [vehicule()] })
    expect(res.status).toBe(400)
    expect(body.error).toMatch(/plusieurs prestations/)
    expect(rpcAppels).toHaveLength(0)
  })

  it('refuse tant que la colonne n’existe pas en base', async () => {
    plan.tables.washers = { data: null, error: { code: '42703', message: 'column washers.plusieurs_prestations does not exist' } }
    const { res } = await poster({ vehicles_detail: [vehicule()] })
    // Sans laveur lisible, la route répond déjà autre chose qu'un succès : jamais de prestation gratuite.
    expect(res.status).not.toBe(201)
  })

  it('refuse une prestation d’un autre laveur', async () => {
    plan.tablesIn = { services: { data: [{ ...JANTES, washer_id: '44444444-4444-4444-8444-444444444444' }], error: null } }
    const { res } = await poster({ vehicles_detail: [vehicule()] })
    expect(res.status).toBe(400)
    expect(rpcAppels).toHaveLength(0)
  })

  it('refuse une prestation non proposée pour le type du véhicule', async () => {
    plan.tablesIn = { services: { data: [{ ...JANTES, vehicle_types: ['SUV'] }], error: null } }
    const { res } = await poster({ vehicles_detail: [vehicule('citadine')] })
    expect(res.status).toBe(400)
    expect(rpcAppels).toHaveLength(0)
  })

  it('refuse des prestations dont les heures de début ne se recoupent pas', async () => {
    plan.tablesIn = { services: { data: [{ ...JANTES, heures_debut: ['13:00'] }, { id: SERVICE, heures_debut: ['10:00'] }], error: null } }
    const { res, body } = await poster({ vehicles_detail: [vehicule()] })
    expect(res.status).toBe(409)
    expect(body.error).toMatch(/pas se faire ensemble/)
    expect(rpcAppels).toHaveLength(0)
  })

  it('accepte des prestations dont les heures se recoupent à l’heure demandée', async () => {
    plan.tablesIn = { services: { data: [{ ...JANTES, heures_debut: ['10:00', '13:00'] }, { id: SERVICE, heures_debut: ['10:00'] }], error: null } }
    const { res } = await poster({ vehicles_detail: [vehicule()] })
    expect(res.status).toBe(201)
  })

  it('une réservation ordinaire ne lit rien de plus', async () => {
    plan.tablesIn = { services: { data: null, error: { message: 'ne doit pas être lu' } } }
    avecWasher({ plusieurs_prestations: false })
    const { res } = await poster()
    expect(res.status).toBe(201)
  })
})

describe('POST /api/bookings — audit Claude Security 2026-11-30', () => {
  const ACOMPTE = { actif: true, type: 'pourcentage', valeur: 30, liens: { sumup: 'https://sumup.me/eclat' }, delai_heures: 24, remboursable: true, remboursement_heures: 48 }
  afterEach(() => { journee.avantageux = false; journee.remise = { type: 'fixed', value: 10 } })

  it('ignore la remise envoyée par le navigateur hors créneau avantageux (F2/F5)', async () => {
    avecWasher({ acompte: ACOMPTE })
    const { res, body } = await poster({ is_smart_slot: true, smart_discount: 100000, acompte_accepte: true })
    expect(res.status).toBe(201)
    const reserv = rpcAppels[0].args.p_booking as Record<string, unknown>
    expect(reserv.is_smart_slot).toBe(false)
    expect(reserv.smart_discount).toBe(0)
    // L'acompte reste dû, calculé sur le vrai prix.
    expect(body.data.acompte.montant).toBe(18)
  })

  it('sur un vrai créneau avantageux, applique la remise du laveur, pas celle reçue (F2/F5)', async () => {
    journee.avantageux = true
    await poster({ is_smart_slot: true, smart_discount: 100000 })
    const reserv = rpcAppels[0].args.p_booking as Record<string, unknown>
    expect(reserv.is_smart_slot).toBe(true)
    expect(reserv.smart_discount).toBe(10)
  })

  it('borne une remise du laveur au prix de la prestation (F2/F5)', async () => {
    journee.avantageux = true
    journee.remise = { type: 'fixed', value: 500 }
    await poster({ is_smart_slot: true })
    const reserv = rpcAppels[0].args.p_booking as Record<string, unknown>
    expect(reserv.smart_discount).toBe(60)
  })

  it('pas de remise sans demande, même sur un créneau avantageux', async () => {
    journee.avantageux = true
    await poster()
    const reserv = rpcAppels[0].args.p_booking as Record<string, unknown>
    expect(reserv.is_smart_slot).toBe(false)
    expect(reserv.smart_discount).toBe(0)
  })

  it('retire une option inventée et sa durée (F3)', async () => {
    await poster({ selected_addons: [{ id: 'x', label: 'x', price: 0, category: 'x', duration_minutes: 100000 }] })
    const reserv = rpcAppels[0].args.p_booking as Record<string, unknown>
    expect(reserv.selected_addons).toEqual([])
    expect(reserv.ends_at).toBe('2026-09-11T09:00:00.000Z')
  })

  it('reprend la durée d’une option du catalogue, pas celle reçue (F3/F18)', async () => {
    plan.tables.services = { data: { ...SERVICE_DEFAUT, addons: [{ id: 'cire', label: 'Cire', price: 15, category: 'ext', duration_minutes: 30 }] }, error: null }
    await poster({ selected_addons: [{ id: 'cire', label: 'Cire', price: 15, category: 'ext', duration_minutes: -100000 }] })
    const reserv = rpcAppels[0].args.p_booking as Record<string, unknown>
    expect(reserv.selected_addons).toEqual([{ id: 'cire', label: 'Cire', price: 15, category: 'ext', duration_minutes: 30 }])
    expect(reserv.ends_at).toBe('2026-09-11T09:30:00.000Z')
  })

  it('recalcule le nombre de véhicules depuis le détail (F3)', async () => {
    await poster({ vehicle_count: 99, vehicles_detail: [{ type: 'citadine', count: 1, unit_price: 0, addons: [] }] })
    const reserv = rpcAppels[0].args.p_booking as Record<string, unknown>
    expect(reserv.vehicle_count).toBe(1)
    expect((reserv.vehicles_detail as { unit_price: number }[])[0].unit_price).toBe(60)
  })
})

describe('POST /api/bookings — anti-robots (lib/antiRobot.ts)', () => {
  it('refuse un formulaire public sans preuve d’ouverture', async () => {
    const { res } = await poster({ preuve_ouverture: undefined })
    expect(res.status).toBe(403)
    expect(rpcAppels).toHaveLength(0)
  })

  it('refuse une demande envoyée moins de 3 s après l’ouverture de la page', async () => {
    const { jetonOuverture } = await import('@/lib/antiRobot')
    const { res } = await poster({ preuve_ouverture: jetonOuverture(Date.now() - 1_000) })
    expect(res.status).toBe(403)
    expect(rpcAppels).toHaveLength(0)
  })

  it('accepte après 3 s, sans jamais enregistrer les preuves', async () => {
    const { jetonOuverture } = await import('@/lib/antiRobot')
    const { res } = await poster({ preuve_ouverture: jetonOuverture(Date.now() - 20_000), preuve_humain: 'jeton-cloudflare' })
    expect(res.status).toBe(201)
    const reserv = rpcAppels[0].args.p_booking as Record<string, unknown>
    expect(reserv).not.toHaveProperty('preuve_ouverture')
    expect(reserv).not.toHaveProperty('preuve_humain')
  })

  it('le laveur qui saisit dans son propre agenda n’a pas de preuve à fournir', async () => {
    plan.session = { id: 'user-1' }
    const { res } = await poster({ saisie_par_laveur: true, preuve_ouverture: undefined })
    expect(res.status).toBe(201)
  })

  it('le champ piège reste prioritaire : faux succès, rien d’enregistré', async () => {
    const { res } = await poster({ hp: 'robot', preuve_ouverture: undefined })
    expect(res.status).toBe(201)
    expect(rpcAppels).toHaveLength(0)
  })
})

describe('POST /api/bookings — compteurs anti-robots (lib/antiRobotCompteurs.ts)', () => {
  const empreinte = (v: string) => createHmac('sha256', 'secret-de-test').update(`compteur:${v}`).digest('hex').slice(0, 32)
  const enAttente = (n: number, client: Record<string, unknown> = { client_email: 'jean@test.fr', client_phone: '0699999999' }) =>
    Array.from({ length: n }, (_, i) => ({ id: `r${i}`, ...client }))
  const passages = (clients: string[]) => ({ data: clients.map(c => ({ client_empreinte: c })), error: null })

  it('interrupteur éteint (CI, aperçus, dev) : rien n’est compté ni écrit', async () => {
    plan.tables.bookings = { data: enAttente(50), error: null }
    const { res } = await poster()
    expect(res.status).toBe(201)
    expect(insertions.filter(i => i.table === 'antirobot_passages')).toHaveLength(0)
  })

  it('refuse la 11e demande en attente du même client, avec le numéro du laveur', async () => {
    vi.stubEnv('ANTIROBOT_COMPTEURS', 'actif')
    plan.tables.bookings = { data: enAttente(10), error: null }
    const { res, body } = await poster()
    expect(res.status).toBe(429)
    expect(body.error).toBe('Vous avez déjà 10 demandes en attente chez ce prestataire. Attendez sa réponse ou contactez-le au 0600000000.')
    expect(rpcAppels).toHaveLength(0)
  })

  it('reconnaît le client par son téléphone, même écrit autrement et avec un autre email', async () => {
    vi.stubEnv('ANTIROBOT_COMPTEURS', 'actif')
    plan.tables.bookings = { data: enAttente(10, { client_email: 'autre@test.fr', client_phone: '+33 6 12 34 56 78' }), error: null }
    const { res } = await poster()
    expect(res.status).toBe(429)
  })

  it('ne compte pas les demandes des autres clients', async () => {
    vi.stubEnv('ANTIROBOT_COMPTEURS', 'actif')
    plan.tables.bookings = { data: enAttente(10, { client_email: 'voisin@test.fr', client_phone: '0611111111' }), error: null }
    const { res } = await poster()
    expect(res.status).toBe(201)
  })

  it('accepte la 10e demande et note le passage sans adresse IP ni coordonnées en clair', async () => {
    vi.stubEnv('ANTIROBOT_COMPTEURS', 'actif')
    plan.tables.bookings = { data: enAttente(9), error: null }
    const { res } = await poster()
    expect(res.status).toBe(201)
    const passage = insertions.find(i => i.table === 'antirobot_passages')!.valeurs
    expect(passage.washer_id).toBe(WASHER)
    expect(passage.ip_empreinte).toMatch(/^[0-9a-f]{32}$/)
    expect(passage.client_empreinte).toMatch(/^[0-9a-f]{32}$/)
    expect(JSON.stringify(passage)).not.toMatch(/10\.0\.0\.|jean|0612345678/)
  })

  it('un professionnel a droit à 30 demandes en attente', async () => {
    vi.stubEnv('ANTIROBOT_COMPTEURS', 'actif')
    plan.tables.bookings = { data: enAttente(29), error: null }
    expect((await poster({ is_professional: true, company_name: 'Flotte SA' })).res.status).toBe(201)
    plan.tables.bookings = { data: enAttente(30), error: null }
    expect((await poster({ is_professional: true, company_name: 'Flotte SA' })).res.status).toBe(429)
  })

  it('refuse un 7e client différent depuis la même connexion dans l’heure', async () => {
    vi.stubEnv('ANTIROBOT_COMPTEURS', 'actif')
    plan.tables.antirobot_passages = passages(['a', 'b', 'c', 'd', 'e', 'f'].map(empreinte))
    const { res, body } = await poster()
    expect(res.status).toBe(429)
    expect(body.error).toBe('Trop de demandes de réservation depuis cette connexion. Réessayez dans une heure ou contactez le prestataire au 0600000000.')
    expect(rpcAppels).toHaveLength(0)
    expect(insertions.filter(i => i.table === 'antirobot_passages')).toHaveLength(0)
  })

  it('le même client qui réessaie depuis cette connexion passe toujours', async () => {
    vi.stubEnv('ANTIROBOT_COMPTEURS', 'actif')
    const moi = empreinte('client:tel:33612345678')
    plan.tables.antirobot_passages = passages(['a', 'b', 'c', 'd', 'e'].map(empreinte).concat(moi))
    const { res } = await poster()
    expect(res.status).toBe(201)
  })

  it('jusqu’à 6 clients différents par connexion, aucun refus', async () => {
    vi.stubEnv('ANTIROBOT_COMPTEURS', 'actif')
    plan.tables.antirobot_passages = passages(['a', 'b', 'c', 'd', 'e'].map(empreinte))
    const { res } = await poster()
    expect(res.status).toBe(201)
  })

  it('comptage en panne : la réservation passe quand même', async () => {
    vi.stubEnv('ANTIROBOT_COMPTEURS', 'actif')
    plan.tables.bookings = { data: null, error: { message: 'base injoignable' } }
    plan.tables.antirobot_passages = { data: null, error: { message: 'base injoignable' } }
    const { res } = await poster()
    expect(res.status).toBe(201)
  })

  it('le laveur qui saisit dans son propre agenda n’est jamais compté', async () => {
    vi.stubEnv('ANTIROBOT_COMPTEURS', 'actif')
    plan.session = { id: 'user-1' }
    plan.tables.bookings = { data: enAttente(50), error: null }
    plan.tables.antirobot_passages = passages(['a', 'b', 'c', 'd', 'e', 'f', 'g'].map(empreinte))
    const { res } = await poster({ saisie_par_laveur: true })
    expect(res.status).toBe(201)
    expect(insertions.filter(i => i.table === 'antirobot_passages')).toHaveLength(0)
  })

  it('message traduit selon la langue du client', async () => {
    vi.stubEnv('ANTIROBOT_COMPTEURS', 'actif')
    plan.tables.bookings = { data: enAttente(10), error: null }
    const { creerTraducteur } = await import('@/lib/i18n/traduire')
    const { antiRobot } = await import('@/lib/i18n/dictionnaires/en/antiRobot')
    const { messageCompteur } = await import('@/lib/antiRobotCompteurs')
    const { phrase, variables } = messageCompteur({ regle: 'client', enAttente: 10 }, '0600000000')
    expect(creerTraducteur(antiRobot)(phrase, variables)).toBe('You already have 10 pending requests with this provider. Wait for their reply or call them on 0600000000.')
  })
})

describe('POST /api/bookings — numéro du client lu sans indice de pays', () => {
  // Le champ téléphone envoie un numéro sans ambiguïté (06… en France et outre-mer, +32… à l'étranger,
  // +689… dans le Pacifique). Avant, le serveur relisait un 06… sous le pays du laveur : chez un laveur
  // belge, suisse ou allemand, 0612345678 devenait +32612345678 et le SMS partait chez un inconnu.
  const laveurs: [string, string][] = [['France', '0600000000'], ['Belgique', '+32470123456'], ['Suisse', '+41791234567'], ['Allemagne', '+4917612345678'], ['Polynésie', '+68987123456']]
  const clients: [string, string, string][] = [
    ['français', '0612345678', '0612345678'],
    ['guyanais', '0694123456', '0694123456'],
    ['belge', '+32470123456', '+32470123456'],
    ['suisse', '+41791234567', '+41791234567'],
    ['allemand', '+4917612345678', '+4917612345678'],
    ['polynésien', '+68987123456', '+68987123456'],
    ['français tapé en +33', '+33 6 12 34 56 78', '0612345678'],
  ]
  for (const [pays, telLaveur] of laveurs) {
    for (const [client, saisie, attendu] of clients) {
      it(`laveur ${pays}, client ${client} : ${attendu}`, async () => {
        avecWasher({ phone: telLaveur })
        // 10 h à Tahiti pour la Polynésie (fuseau du laveur), 10 h à Paris sinon.
        const { res } = await poster({ client_phone: saisie, scheduled_at: pays === 'Polynésie' ? '2026-09-11T20:00:00Z' : CRENEAU })
        expect(res.status).toBe(201)
        expect((rpcAppels[0].args.p_booking as Record<string, unknown>).client_phone).toBe(attendu)
      })
    }
  }

  it('un numéro local sans indicatif est lu comme un numéro français, plus comme celui du pays du laveur', () => {
    // Contrat du champ : le client envoie +32… ; un 0470… brut n'est plus deviné belge.
    return (async () => {
      avecWasher({ phone: '+32470123456' })
      await poster({ client_phone: '0470123456' })
      expect((rpcAppels[0].args.p_booking as Record<string, unknown>).client_phone).toBe('0470123456')
    })()
  })
})

// Les trois lectures de la fiche laveur (lieu, fidélité, acompte) partent ENSEMBLE, mais
// seulement après l'anti-robot et le plafond du jour, et chacune garde sa propre gestion
// d'erreur. Un refus plus haut ne doit coûter aucune de ces lectures.
describe('POST /api/bookings — lectures de la fiche laveur lancées ensemble', () => {
  const CENTRE = 'washers:centre_auto'
  const FIDELITE = 'washers:fidelite, brand_color, logo_url, profile_updated_at'
  const ACOMPTE = 'washers:acompte'
  const TROIS = [CENTRE, FIDELITE, ACOMPTE]
  const evenements = () => vi.mocked(console.error).mock.calls.map(c => JSON.parse(String(c[0])).event as string)

  it('un client : les trois lectures sont faites une fois chacune', async () => {
    const { res } = await poster()
    expect(res.status).toBe(201)
    for (const l of TROIS) expect(lectures.filter(x => x === l)).toHaveLength(1)
  })

  it('elles partent après le plafond du jour, qui part après la lecture principale', async () => {
    await poster()
    const premiere = lectures.findIndex(l => TROIS.includes(l))
    const plafond = lectures.indexOf('bookings:id')
    expect(plafond).toBeGreaterThan(-1)
    expect(lectures[0]).toMatch(/^washers:name, phone, user_id/)
    expect(plafond).toBeLessThan(premiere)
    // Les trois se suivent : lancées ensemble, avant la première lecture de prestation limitée.
    expect(lectures.slice(premiere, premiere + 3).sort()).toEqual([...TROIS].sort())
  })

  it('un robot refusé (preuve absente) ne coûte aucune des trois lectures', async () => {
    const { res } = await poster({ preuve_ouverture: undefined })
    expect(res.status).toBe(403)
    expect(lectures.filter(l => TROIS.includes(l))).toEqual([])
  })

  it('une demande trop rapide (moins de 3 s) ne coûte aucune des trois lectures', async () => {
    const { res } = await poster({ preuve_ouverture: jetonOuverture(Date.now() - 1_000, { SUPABASE_SERVICE_ROLE_KEY: 'secret-de-test' }) })
    expect(res.status).toBe(403)
    expect(lectures.filter(l => TROIS.includes(l))).toEqual([])
  })

  it('le plafond du jour atteint ne coûte aucune des trois lectures', async () => {
    plan.countJour = 60
    const { res } = await poster()
    expect(res.status).toBe(429)
    expect(lectures.filter(l => TROIS.includes(l))).toEqual([])
  })

  it('le laveur qui saisit lui-même ne lit que le lieu, comme avant (ni fidélité ni acompte)', async () => {
    plan.session = { id: 'user-1' }
    const { res } = await poster({ saisie_par_laveur: true, preuve_ouverture: undefined })
    expect(res.status).toBe(201)
    expect(lectures.filter(l => TROIS.includes(l))).toEqual([CENTRE])
  })

  it('trois lectures en panne : chacune est tracée sous son propre nom, dans l’ordre, et la réservation passe', async () => {
    const panne = { data: null, error: { message: 'panne', code: 'XX000' } }
    plan.parColonnes = { [CENTRE]: panne, [FIDELITE]: panne, [ACOMPTE]: panne }
    const { res } = await poster()
    expect(res.status).toBe(201)
    expect(evenements().filter(e => e.endsWith('.read_failed'))).toEqual([
      'bookings.centre_auto.read_failed', 'bookings.fidelite.read_failed', 'bookings.acompte.read_failed',
    ])
  })

  it('une colonne pas encore créée (migration en attente) n’est pas tracée et ne bloque rien', async () => {
    const absente = { data: null, error: { message: 'column does not exist', code: '42703' } }
    plan.parColonnes = { [CENTRE]: absente, [FIDELITE]: absente, [ACOMPTE]: absente }
    const { res } = await poster()
    expect(res.status).toBe(201)
    expect(evenements().filter(e => e.endsWith('.read_failed'))).toEqual([])
  })

  it('une lecture d’acompte en panne ne perd pas le lieu ni la fidélité des deux autres', async () => {
    avecWasher({ centre_auto: { actif: true, adresse: '8 avenue Foch, 89000 Auxerre', lieux: 'les_deux' } })
    plan.parColonnes = { [ACOMPTE]: { data: null, error: { message: 'panne', code: 'XX000' } } }
    const { res } = await poster({ lieu: 'centre' })
    expect(res.status).toBe(201)
    expect((rpcAppels[0].args.p_booking as Record<string, unknown>).lieu).toBe('centre')
    expect(evenements()).toContain('bookings.acompte.read_failed')
  })
})

// Emails, notification et écritures annexes partent une fois la réponse rendue.
describe('POST /api/bookings — ce qui part après la réponse', () => {
  afterEach(() => { differees.taches = null })
  const prestationsLimites = ['services:lieu_restreint', 'services:heures_debut']

  it('le client a sa réponse alors qu’aucun email n’est encore parti, puis tout part', async () => {
    const taches: (() => Promise<unknown>)[] = differees.taches = []
    const { res, body } = await poster({ utm_campaign: 'ete' })
    expect(res.status).toBe(201)
    expect(body.data.id).toBeTruthy()
    expect(sendBookingRequest).not.toHaveBeenCalled()
    expect(notifierLaveur).not.toHaveBeenCalled()
    expect(majAppels).toHaveLength(0)
    await Promise.all(taches.map(t => t()))
    expect(sendBookingRequest).toHaveBeenCalledOnce()
    expect(sendWasherNotification).toHaveBeenCalledOnce()
    expect(notifierLaveur).toHaveBeenCalledOnce()
    expect(majAppels).toEqual([{ table: 'bookings', valeurs: { utm_campaign: 'ete' } }])
  })

  it('un créneau pris entre-temps ne prévient personne', async () => {
    plan.rpc = { data: null, error: { message: 'SLOT_TAKEN' } }
    const { res } = await poster()
    expect(res.status).toBe(409)
    expect(sendBookingRequest).not.toHaveBeenCalled()
    expect(notifierLaveur).not.toHaveBeenCalled()
  })

  it('rendez-vous saisi par le laveur : marqué avant la réponse, pas après', async () => {
    differees.taches = []
    plan.session = { id: 'user-1' }
    const { res } = await poster({ saisie_par_laveur: true })
    expect(res.status).toBe(201)
    expect(majAppels).toEqual([{ table: 'bookings', valeurs: { saisie_par_laveur: true } }])
  })

  it('un robot refusé ne coûte aucune des lectures lancées ensemble', async () => {
    const { res } = await poster({ preuve_ouverture: undefined })
    expect(res.status).toBe(403)
    expect(lectures).toHaveLength(2)
    expect(lectures.filter(l => prestationsLimites.includes(l))).toEqual([])
  })
})

// API Conversions de Meta : ne part qu'avec l'accord du visiteur, et n'entre jamais dans la réservation.
describe('POST /api/bookings — API Conversions de Meta', () => {
  const ACCORD = { evenement: '33333333-3333-4333-8333-333333333333', fbp: 'fb.1.1700000000000.123456789' }
  const appels: { url: string; corps: Record<string, unknown> }[] = []
  beforeEach(() => {
    appels.length = 0
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: { body: string }) => { appels.push({ url, corps: JSON.parse(init.body) }); return new Response('{}', { status: 200 }) }))
    avecWasher({ meta_pixel_id: '123456789012345', slug: 'kooki' })
    plan.tables.meta_conversions = { data: { jeton: 'CLE_SECRETE', etat: 'ok' }, error: null }
  })
  afterEach(() => vi.unstubAllGlobals())
  const versMeta = () => appels.filter(a => a.url.includes('graph.facebook.com'))

  it('avec accord : un seul envoi, prix du serveur, et ni accord ni clé dans la réservation ou la réponse', async () => {
    const { res, body } = await poster({ meta_accord: ACCORD, booked_price: 1 })
    expect(res.status).toBe(201)
    expect(versMeta()).toHaveLength(1)
    expect(versMeta()[0].url).not.toContain('CLE_SECRETE')
    const data = versMeta()[0].corps.data as Record<string, unknown>[]
    expect(data.map(e => e.event_name)).toEqual(['Schedule', 'Purchase'])
    expect(data[1].custom_data).toEqual({ currency: 'EUR', value: 60 })
    expect(JSON.stringify(data)).not.toMatch(/jean|Colbert|612345678/i)
    expect(JSON.stringify(data)).not.toContain(body.data.id)
    expect(rpcAppels[0].args.p_booking).not.toHaveProperty('meta_accord')
    expect(JSON.stringify(body)).not.toContain('CLE_SECRETE')
  })
  it('sans accord : rien ne part', async () => {
    expect((await poster()).res.status).toBe(201)
    expect(versMeta()).toEqual([])
  })
  it('rendez-vous saisi par le laveur : rien ne part', async () => {
    plan.session = { id: 'user-1' }
    expect((await poster({ meta_accord: ACCORD, saisie_par_laveur: true })).res.status).toBe(201)
    expect(versMeta()).toEqual([])
  })
  it('créneau pris entre-temps : rien ne part', async () => {
    plan.rpc = { data: null, error: { message: 'SLOT_TAKEN' } }
    expect((await poster({ meta_accord: ACCORD })).res.status).toBe(409)
    expect(versMeta()).toEqual([])
  })
  it('accord mal formé : ignoré, la réservation passe', async () => {
    for (const meta_accord of ['oui', { evenement: 'x' }, null, 12]) {
      expect((await poster({ meta_accord })).res.status).toBe(201)
    }
    expect(versMeta()).toEqual([])
  })
  it('Meta en panne ou table absente : la réservation passe', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('réseau') }))
    expect((await poster({ meta_accord: ACCORD })).res.status).toBe(201)
    plan.tables.meta_conversions = { data: null, error: { code: 'PGRST205', message: 'absente' } }
    expect((await poster({ meta_accord: ACCORD })).res.status).toBe(201)
  })
  it('clé refusée par Meta : marquée « à refaire »', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: { code: 190 } }), { status: 400 })))
    await poster({ meta_accord: ACCORD })
    expect(majAppels).toContainEqual({ table: 'meta_conversions', valeurs: { etat: 'a_refaire' } })
  })
  it('clé déjà refusée : plus aucun envoi', async () => {
    plan.tables.meta_conversions = { data: { jeton: 'CLE_SECRETE', etat: 'a_refaire' }, error: null }
    await poster({ meta_accord: ACCORD })
    expect(versMeta()).toEqual([])
  })
})

describe('POST /api/bookings — prestation sur devis (prix à 0)', () => {
  const surDevis = () => {
    avecWasher({ slug: 'autonettoyage', demandes_devis: true })
    plan.tables.services = { data: { ...SERVICE_DEFAUT, vehicle_price_overrides: { suv: 0 } }, error: null }
  }

  it('refuse le type sans prix, sans rien enregistrer', async () => {
    surDevis()
    const { res } = await poster({ vehicle_type: 'suv' })
    expect(res.status).toBe(409)
    expect(rpcAppels).toHaveLength(0)
  })

  it('laisse réserver un type qui a un prix', async () => {
    surDevis()
    expect((await poster()).res.status).toBe(201)
  })

  it('ne change rien chez un laveur qui ne propose pas le devis', async () => {
    surDevis()
    avecWasher({ slug: 'autre-laveur', demandes_devis: false })
    expect((await poster({ vehicle_type: 'suv' })).res.status).toBe(201)
  })

  it('laisse le laveur saisir lui-même le rendez-vous', async () => {
    surDevis()
    plan.session = { id: 'user-1' }
    expect((await poster({ vehicle_type: 'suv', saisie_par_laveur: true })).res.status).toBe(201)
  })
})
