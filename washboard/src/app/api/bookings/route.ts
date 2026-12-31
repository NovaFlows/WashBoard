import { createAdminClient } from '@/lib/supabase/admin'
import { emailSurPourFiltre } from '@/lib/demandesAbandonnees'
import { capaciteEquipe } from '@/lib/capaciteEquipe'
import { normalizePhone } from '@/lib/phone'
import { createClient as createSessionClient } from '@/lib/supabase/server'
import { sendBookingRequest, sendWasherNotification, sendWasherBookingLocked } from '@/lib/email'
import { notifierLaveur } from '@/lib/push'
import { estReservationDeTest } from '@/lib/e2e'
import { formatHeure } from '@/lib/dateUtils'
import { lireFuseauLaveur } from '@/lib/fuseauLaveur'
import { computeTravelFee } from '@/lib/travelFee'
import { vehiclePrice, dureeReservation, optionsParVehicule, finalDisplayPrice, formatPrice, smartDiscountAmount } from '@/lib/pricing'
import { optionsAuCatalogue, nombreVehicules, MAX_VEHICULES } from '@/lib/optionsReservation'
import { analyserJournee, dateDuJour, verdictsCreneaux } from '@/lib/trajetsJournee'
import { dateStrParis, minuitParisUTC } from '@/lib/dateUtils'
import { remisePromotion } from '@/lib/promotion'
import { departager } from '@/lib/codesPromo'
import { verifierCode } from '@/lib/codesPromoServeur'
import { carteVisible, cleFidelite, etatCarte, phraseCarte, remiseFidelite, tamponsPour, type EtatCarte, type ReglagesFidelite, type ReservationCarte } from '@/lib/fidelite'
import { fideliteActive } from '@/lib/fideliteSchema'
import { apparenceCarte, assurerCarte, reservationsDuClient, type ApparenceCarte, type Carte } from '@/lib/fideliteServeur'
import { SITE_URL_FALLBACK } from '@/lib/plan'
import { conditionsAcompte, echeanceAcompte, liensDePaiement, montantAcompte, virementPour, weroPour, type ReglagesAcompte } from '@/lib/acompte'
import { acompteActif } from '@/lib/acompteSchema'
import { migrationEnAttente } from '@/lib/migrationEnAttente'
import { centresDe, centreRestreint, centreParAdresse, identifiantsCentresValides, lieuAccepte, lieuRestreintValide, lieuxPossibles, libelleCentre } from '@/lib/centreAuto'
import { centreAutoPublic } from '@/lib/centreAutoSchema'
import { effectiveTeamSize, capaciteCreneau } from '@/lib/slots'
import { lireBlocages } from '@/lib/blocagesServeur'
import { heureAutorisee, heuresDebutValides } from '@/lib/heuresPrestation'
import { nomsPrestations } from '@/lib/detailRendezVous'
import { estPrestationSupplementaire, idsPrestationsSupplementaires, limitesCombinees, normaliserPrestationsSupplementaires, type PrestationCatalogue } from '@/lib/plusieursPrestations'
import { verdictDate, creneauDansOuverture, estAujourdhuiParis } from '@/lib/bookingWindow'
import { plagesPourLieu } from '@/lib/horairesCentre'
import { verdictZone } from '@/lib/zone'
import { devisPropose } from '@/lib/demandesDevisServeur'
import { typeSurDevis } from '@/lib/surDevis'
import { getMapsApiKey } from '@/lib/googleMaps'
import type { ZoneConfig } from '@/types'
import { rateLimit, cleanupRateLimit, clientIp } from '@/lib/rateLimit'
import { refusAntiRobot, MESSAGE_REFUS_ROBOT } from '@/lib/antiRobot'
import { refusCompteurs, messageCompteur } from '@/lib/antiRobotCompteurs'
import { graceEnded, quotaReservations, quotaDepasse, debutPeriodeQuota, debutSoumisAuPlafond, suitRetourGratuit } from '@/lib/plan'
import { withErrorHandling, errorResponse } from '@/lib/apiError'
import { logger } from '@/lib/logger'
import { apresReponse, lancer } from '@/lib/apresReponse'
import { prevenirOutil } from '@/lib/liaisonServeur'
import { AccordMetaSchema, signalerReservation } from '@/lib/metaConversions'
import { genererJetonReservation, lienAnnulation } from '@/lib/bookingToken'
import { remiseALaSaisie } from '@/lib/remiseLaveur'
import { supplementsALaSaisie } from '@/lib/supplement'
import { randomUUID } from 'crypto'
import { z } from 'zod'
import { getT } from '@/lib/i18n/serveur'
import { sansMarque } from '@/lib/noteLaveur'

// Plafonds anti-spam (réservation publique)
const IP_LIMIT = 8           // réservations max par IP
const IP_WINDOW_MS = 10 * 60 * 1000  // sur 10 minutes
const WASHER_DAILY_CAP = 60  // réservations max par laveur et par jour

const BookingSchema = z.object({
  hp:              z.string().optional(),   // honeypot : doit rester vide
  // Preuves anti-robots du formulaire public (lib/antiRobot.ts), jamais enregistrées.
  preuve_ouverture: z.string().max(200).optional(),
  preuve_humain:   z.string().max(4096).optional(),
  // Accord du visiteur pour l'API Conversions de Meta (lib/metaConversions.ts), jamais enregistré.
  meta_accord:     AccordMetaSchema,
  washer_id:       z.string().uuid(),
  // Campagne publicitaire d'origine (voir campagne.ts). Facultative, bornée,
  // et nettoyée côté client — mais la valeur vient d'une URL publique, donc
  // de n'importe qui : on la reborne ici, là où elle entre vraiment.
  utm_campaign:    z.string().max(64).regex(/^[a-z0-9-]*$/).optional(),
  // La création (la vidéo) qui a produit le clic. Même borne que la
  // campagne : ces deux valeurs arrivent d'une URL publique.
  utm_content:     z.string().max(64).regex(/^[a-z0-9-]*$/).optional(),
  service_id:      z.string().uuid(),
  vehicle_type:    z.string().min(1),
  vehicle_count:   z.number().int().min(1).max(99).optional().default(1),
  booked_price:    z.number().min(0).optional(),
  address:         z.string().min(5),
  // Au centre auto du laveur (lib/centreAuto.ts) : l'adresse envoyée est alors remplacée par
  // celle du centre, lue en base.
  lieu:            z.enum(['domicile', 'centre']).optional().default('domicile'),
  scheduled_at:    z.string().datetime(),
  client_name:     z.string().min(2),
  // Vide autorisé, mais seulement pour un rendez-vous saisi par le laveur dans son agenda
  // (pris par téléphone, le client n'a pas toujours d'email) — voir le contrôle après `isOwner`.
  client_email:    z.union([z.string().trim().email(), z.literal('')]),
  client_phone:    z.string().min(10),
  notes:           z.string().max(1000).optional(),
  is_smart_slot:   z.boolean().optional().default(false),
  smart_discount:  z.number().min(0).optional().default(0),
  is_professional: z.boolean().optional().default(false),
  company_name:    z.string().optional(),
  // SIRET français (14 chiffres), numéro d'entreprise belge, BCE (10 chiffres), ou numéro IDE
  // suisse (CHE + 9 chiffres) : un client professionnel belge ou suisse n'a pas de SIRET
  // (ouverture à la Belgique le 2026-11-11, à la Suisse le 2026-11-13).
  siret:           z.string().regex(/^(\d{14}|[01]\d{9}|CHE\d{9})$/, 'SIRET (14 chiffres), numéro BCE (10 chiffres) ou numéro IDE (CHE + 9 chiffres) invalide').optional(),
  billing_address: z.string().optional(),
  // Le client a coché « j'accepte les conditions de l'acompte » (2026-10-19) : exigé quand
  // un acompte est demandé, voir plus bas.
  acompte_accepte: z.boolean().optional(),
  // Code promo tapé par le client (lib/codesPromo.ts) : contrôlé et converti en remise plus bas.
  code_promo:      z.string().max(60).optional(),
  vehicles_detail: z.array(z.object({
    type:       z.string(),
    count:      z.number().int().min(1).max(MAX_VEHICULES),
    unit_price: z.number().min(0),
    label:      z.string().optional(),
    models:     z.array(z.string()).optional(),
    // Options propres à CE véhicule. Sans cette ligne, le schéma les écarterait
    // en silence — le client choisirait ses options voiture par voiture et
    // elles n'arriveraient jamais en base.
    addons:     z.array(z.object({
      id:               z.string(),
      label:            z.string(),
      price:            z.number(),
      category:         z.string(),
      duration_minutes: z.number().optional(),
    })).max(50).optional(),
  })).max(20).optional(),
  selected_addons: z.array(z.object({
    id:               z.string(),
    label:            z.string(),
    price:            z.number(),
    category:         z.string(),
    duration_minutes: z.number().optional(),
  })).max(50).optional(),
  travel_fee: z.number().min(0).optional().default(0),
  // Le laveur saisit-il CE rendez-vous lui-même, depuis son tableau de bord ?
  // Jamais déduit de la session seule (voir `isOwner` plus bas) : sans ce
  // champ explicite, un laveur connecté qui ouvrait sa PROPRE page publique
  // dans le même navigateur — pour la montrer à un prospect, ou simplement la
  // tester — voyait sa réservation échapper au quota et au masquage, alors
  // qu'elle vient du formulaire public, pas de son agenda. Repéré le
  // 2026-10-06 : un compte Découverte au-delà de son plafond de 5 voyait
  // quand même son propre test apparaître en clair dans l'agenda.
  saisie_par_laveur: z.boolean().optional().default(false),
})

/** Le laveur connecté, s'il y en a un. Une réservation publique n'a pas de session : ce n'est
 *  pas une erreur, et surtout pas un motif de refus. */
async function utilisateurConnecte() {
  try {
    const session = await createSessionClient()
    const { data: { user } } = await session.auth.getUser()
    return user
  } catch {
    return null
  }
}

export const POST = withErrorHandling('bookings.create', async (req: Request) => {
  const tCarte = await getT()
  // ── Anti-spam #1 : rate-limit par IP ────────────────────────────────────
  cleanupRateLimit()
  const ip = clientIp(req)
  const rl = rateLimit(`book:${ip}`, IP_LIMIT, IP_WINDOW_MS)
  if (!rl.ok) {
    // Tracé comme les autres refus anti-abus : sans trace, un robot qui
    // s'acharne sur une page de réservation passait totalement inaperçu.
    logger.warn('bookings.rate_limited', { ip })
    return Response.json(
      { error: 'Trop de réservations en peu de temps. Réessayez dans quelques minutes.' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfter) } },
    )
  }

  const body = await req.json().catch(() => null)
  const parsed = BookingSchema.safeParse(body)

  if (!parsed.success) {
    return Response.json(
      { error: 'Données invalides', details: parsed.error.flatten() },
      { status: 400 }
    )
  }

  // ── Anti-spam #2 : honeypot (champ piège rempli uniquement par les bots) ──
  const { hp, preuve_ouverture, preuve_humain, ...cleanData } = parsed.data
  if (hp && hp.trim()) {
    // On renvoie un succès factice pour ne pas révéler le piège au bot. Comme
    // rien n'est enregistré, on trace le rejet : un autofill navigateur qui
    // remplirait ce champ ferait perdre de vraies réservations en silence.
    // Pas d'email client dans les journaux : le laveur visé et l'IP suffisent
    // à repérer un robot, sans conserver une donnée personnelle inutile.
    logger.warn('bookings.honeypot_triggered', {
      washerId: cleanData.washer_id,
      ip,
    })
    return Response.json({ data: { id: randomUUID() } }, { status: 201 })
  }

  const {
    // La remise « créneau avantageux » est recalculée plus bas, jamais reprise du navigateur :
    // seule la demande compte (audit Claude Security, 2026-11-30, F2 et F5).
    vehicle_type, vehicle_count: vehicule_count_recu, is_smart_slot: smartDemande, smart_discount: _remiseSmartIgnoree,
    // Vérifié contre les réglages du laveur plus bas, jamais recopié tel quel.
    lieu,
    // Le prix envoyé par le client ne fixe JAMAIS le montant : il est recalculé plus bas depuis
    // le catalogue. Seul le laveur qui saisit son propre rendez-vous peut s'en servir, et
    // seulement pour baisser ce prix calculé (remise, lib/remiseLaveur.ts).
    booked_price: prixSaisi, is_professional, company_name, siret, billing_address,
    vehicles_detail: vehiculesRecus, selected_addons: optionsRecues, travel_fee,
    // Écrite APRÈS la création, pas dans la RPC : la définition de
    // `create_booking_atomic` ne vit qu'en base, pas dans ce dépôt. Lui passer
    // une clé qu'elle ne connaît pas, c'est parier sur une implémentation
    // qu'on ne peut pas lire — et si le pari est perdu, c'est la réservation
    // entière qui échoue, pas seulement l'attribution.
    utm_campaign, utm_content,
    // Écrite seulement avec un acompte (plus bas), jamais recopiée telle quelle.
    acompte_accepte,
    // Contrôlé contre la table `codes_promo` plus bas, jamais recopié tel quel dans la réservation.
    code_promo: codeSaisi,
    meta_accord,
    ...bookingData
  } = cleanData
  const id = randomUUID()
  const admin = createAdminClient()

  // Lecture côté serveur : cette route est appelée par un client anonyme et a
  // besoin du jeton Google du laveur pour la synchronisation d'agenda — une
  // donnée qui ne doit évidemment pas transiter par la clé publique.
  const supabase = createAdminClient()

  // L'auteur est-il le laveur lui-même ? (réservation manuelle = autorisée à forcer)
  //
  // Lu sur la SESSION du navigateur, pas sur le client admin : celui-ci n'a pas de session,
  // `auth.getUser()` y renvoyait donc toujours `null`. Résultat, le laveur qui saisissait un
  // rendez-vous depuis son propre agenda était traité comme un visiteur anonyme, et se voyait
  // refuser un créneau hors de ses horaires, un jour de congé ou une date passée — sur son
  // planning à lui (signalé par Alexandre, 2026-09-26). Les contrôles restent entiers pour
  // tous les autres : c'est bien la session du propriétaire de la fiche qui les lève.
  //
  // Session, fiche et prestation (email, calcul du prix) lues ensemble.
  const [{ data: washer }, { data: service }, authUser] = await Promise.all([
    supabase.from('washers').select('name, phone, user_id, google_refresh_token, team_size, plan, slug, created_at, subscription_status, trial_ends_at, subscription_ends_at, pro_offert_jusqu_au, grandfathered, zone_config, is_preview, reservation_jour_meme').eq('id', bookingData.washer_id).single(),
    // `*` plutôt qu'une liste : `vehicle_duration_overrides` (posée le 2026-12-24) est lue si elle
    // existe, sans faire échouer TOUTES les réservations si le code part avant la colonne.
    supabase.from('services').select('*').eq('id', bookingData.service_id).single(),
    utilisateurConnecte(),
  ])

  // Le client envoie déjà un numéro sans ambiguïté (champ indicatif + numéro) : on le lit sans indice de
  // pays. Lire un 06… sous le pays d'un laveur belge, suisse ou allemand en faisait un numéro local
  // (+32612…), et le SMS partait chez quelqu'un d'autre.
  bookingData.client_phone = normalizePhone(bookingData.client_phone) ?? bookingData.client_phone

  // La prestation doit appartenir au laveur de la réservation.
  //
  // Sans cette vérification, un appel avec le `washer_id` de A et le
  // `service_id` de B créait une réservation chez A portant le nom, le prix et
  // la durée de la prestation de B — fuite de catalogue d'un laveur à l'autre,
  // visible jusque dans l'email et le PDF. Signalé par un audit externe le
  // 2026-09-05.
  if (service && service.washer_id !== bookingData.washer_id) {
    logger.warn('bookings.service_cross_tenant', {
      washerId: bookingData.washer_id,
      serviceId: bookingData.service_id,
    })
    return Response.json({ error: 'Prestation introuvable' }, { status: 404 })
  }

  // ── Plusieurs prestations (lib/plusieursPrestations.ts) ───────────────────
  //
  // Les prestations supplémentaires arrivent comme des options de chaque véhicule. Le nom, le
  // prix et la durée envoyés par le navigateur sont jetés : on relit chaque prestation en base.
  // Réglage du laveur et colonne lus à part : une colonne pas encore créée refuse simplement les
  // prestations multiples, elle ne fait pas échouer les réservations ordinaires.
  const idsSupp = idsPrestationsSupplementaires([...(vehiculesRecus ?? []).flatMap(v => v.addons ?? []), ...(optionsRecues ?? [])])
  let vehicles_detail = vehiculesRecus
  let selected_addons = optionsRecues
  if (idsSupp.length > 0) {
    const [{ data: reglage, error: errReglage }, { data: lignes, error: errLignes }] = await Promise.all([
      supabase.from('washers').select('plusieurs_prestations').eq('id', bookingData.washer_id).maybeSingle(),
      // `*` : la durée par type (`vehicle_duration_overrides`) est lue si la colonne existe.
      supabase.from('services').select('*').in('id', idsSupp),
    ])
    if (errReglage && !migrationEnAttente(errReglage)) logger.error('bookings.plusieurs_prestations.read_failed', { washerId: bookingData.washer_id }, errReglage)
    if (errLignes) {
      logger.error('bookings.plusieurs_prestations.services_read_failed', { washerId: bookingData.washer_id }, errLignes)
      return Response.json({ error: 'Impossible de vérifier les prestations choisies. Réessayez.' }, { status: 503 })
    }
    const catalogue = new Map<string, PrestationCatalogue>((lignes ?? []).map(l => [l.id as string, l as unknown as PrestationCatalogue]))
    const verdict = normaliserPrestationsSupplementaires({
      vehicules: vehiculesRecus, communes: optionsRecues, catalogue,
      washerId: bookingData.washer_id, principaleId: bookingData.service_id,
      autorise: !errReglage && reglage?.plusieurs_prestations === true,
      typeParDefaut: vehicle_type,
    })
    if (!verdict.ok) return Response.json({ error: verdict.message }, { status: 400 })
    vehicles_detail = verdict.vehicules
    selected_addons = verdict.communes
  }

  // Options et véhicules refaits depuis le catalogue (lib/optionsReservation.ts) : prix,
  // libellé et durée relus, options inconnues retirées, nombre de véhicules recalculé. Une
  // durée inventée cachait sinon tous les créneaux d'un laveur pendant des semaines, ou
  // passait sous une plage bloquée (audit Claude Security, 2026-11-30, F3 et F18).
  const catalogueOptions = (service?.addons ?? []) as { id?: string; label?: string; price?: number; category?: string; duration_minutes?: number }[]
  selected_addons = optionsAuCatalogue(selected_addons, catalogueOptions)
  vehicles_detail = vehicles_detail?.map(v => ({
    ...v,
    unit_price: service ? vehiclePrice(service, v.type) : 0,
    ...(Array.isArray(v.addons) ? { addons: optionsAuCatalogue(v.addons, catalogueOptions) } : {}),
  }))
  const vehicle_count = nombreVehicules(vehicles_detail, vehicule_count_recu)

  // Une colonne de limite (`lieu_restreint`, `centres_ids`, `heures_debut`) de la prestation, ou de
  // TOUTES les prestations choisies : la réservation doit respecter chacune. Lue à part, comme avant :
  // sans la colonne, aucune restriction.
  const lireLimite = async (colonne: string): Promise<{ error: { code?: string; message?: string } | null; valeurs: unknown[] }> => {
    if (idsSupp.length === 0) {
      const { data, error } = await supabase.from('services').select(colonne).eq('id', bookingData.service_id).maybeSingle()
      return { error, valeurs: [(data as Record<string, unknown> | null)?.[colonne]] }
    }
    const { data, error } = await supabase.from('services').select(colonne).in('id', [bookingData.service_id, ...idsSupp])
    return { error, valeurs: ((data ?? []) as unknown as Record<string, unknown>[]).map(l => l[colonne]) }
  }
  const prestationsIncompatibles = () => Response.json(
    { error: 'Ces prestations ne peuvent pas se faire ensemble (lieu, centre ou heures différents). Choisissez-en moins ou rechargez la page.' },
    { status: 409 },
  )

  // ── Page « proposition » : aucune réservation, pour personne ──────────────
  //
  // Ces pages sont construites AVANT que le laveur ait un compte, pour qu'il
  // voie son outil pendant l'appel. Accepter une réservation dessus
  // l'engagerait sur un rendez-vous qu'il n'a jamais accepté, à un créneau
  // qu'il n'a jamais donné — quelqu'un se présenterait chez lui.
  //
  // Le refus est ici, et pas seulement dans l'interface : le bouton d'envoi
  // n'existe pas côté navigateur, mais la route reste appelable directement.
  if (washer?.is_preview) {
    logger.info('bookings.rejected.page_proposition', { washerId: bookingData.washer_id })
    return Response.json(
      { error: 'Cette page est un aperçu : elle n\'accepte pas encore de réservation.' },
      { status: 403 },
    )
  }

  // ── Blocage si abonnement expiré depuis plus de 30 jours (sauf laveur lui-même) ──
  //
  // Ce blocage ne s'applique PLUS aux comptes qui suivent la règle 2026 : chez
  // eux, un essai terminé sans formule ne coupe rien, il fait retomber le
  // compte sur Découverte — le plafond mensuel juste en dessous s'en charge.
  // Couper ET plafonner reviendrait à appliquer deux fois la même sanction.
  // La session seule ne suffit pas : elle dit QUI appelle, pas DEPUIS QUEL
  // FORMULAIRE. `saisie_par_laveur` dit l'intention explicitement — c'est
  // l'agenda du tableau de bord (useRendezVousManuel) qui l'envoie, jamais le
  // formulaire public (BookingForm), même rempli par un laveur connecté sur
  // sa propre page.
  const isOwner = !!authUser && washer?.user_id === authUser.id && bookingData.saisie_par_laveur === true
  // Un client ne peut pas écrire une « note du laveur » (lib/noteLaveur.ts) : l'assistant du laveur la relirait comme la sienne.
  if (!isOwner && bookingData.notes) bookingData.notes = sansMarque(bookingData.notes)
  // « Autre option » (nom et prix libres, lib/optionsRendezVousManuel.ts) : seulement quand le laveur saisit lui-même
  // le rendez-vous. Celles qu'enverrait le formulaire public ont déjà été écartées par `optionsAuCatalogue` plus haut.
  const supplements = isOwner ? supplementsALaSaisie(optionsRecues, randomUUID) : []
  if (supplements.length > 0) selected_addons = [...(selected_addons ?? []), ...supplements]
  const prix_supplements = supplements.reduce((total, s) => total + s.price, 0)

  // ── Anti-spam #3 : formulaire public envoyé par un humain (lib/antiRobot.ts) ──
  // Le laveur qui saisit dans son propre agenda n'envoie pas ces preuves.
  if (!isOwner) {
    const refus = await refusAntiRobot({ preuve_ouverture, preuve_humain }, ip, { route: 'bookings', washerId: bookingData.washer_id })
    if (refus) return Response.json({ error: tCarte(MESSAGE_REFUS_ROBOT) }, { status: 403 })
  }

  // ── Anti-spam #4 : plafond de réservations publiques par laveur et par jour ──
  //
  // Ne vaut que pour le formulaire public, et ne compte que ses réservations : un inconnu qui
  // remplissait le plafond empêchait aussi le laveur de saisir ses propres rendez-vous
  // (audit Claude Security, 2026-11-30, F9). Journée de Paris, pas celle du serveur (UTC).
  if (!isOwner) {
    const { count: dailyCount, error: errDailyCount } = await admin
      .from('bookings')
      .select('id', { count: 'exact', head: true })
      .eq('washer_id', bookingData.washer_id)
      .eq('saisie_par_laveur', false)
      .gte('created_at', minuitParisUTC(dateStrParis()).toISOString())
    // Seul comptage du fichier dont l'échec laisse PASSER : refuser toutes les réservations
    // d'un laveur parce qu'un comptage anti-abus a échoué coûterait plus cher que le spam.
    if (errDailyCount) {
      logger.error('bookings.dailyCount.read_failed',
        { washerId: bookingData.washer_id }, errDailyCount)
    }
    if ((dailyCount ?? 0) >= WASHER_DAILY_CAP) {
      logger.warn('bookings.daily_cap_reached', { washerId: bookingData.washer_id, ip })
      return Response.json(
        { error: 'Ce prestataire a atteint sa limite de réservations pour aujourd\'hui. Réessayez demain.' },
        { status: 429 },
      )
    }
  }

  // Trois lectures de la fiche laveur lancées ENSEMBLE, mais seulement ici : après l'anti-robot et le plafond du
  // jour, un refus plus haut ne coûte donc aucune lecture de plus. Elles restent trois requêtes distinctes (une
  // colonne pas encore créée ne doit faire échouer ni les deux autres ni la réservation) et chacune garde sa propre
  // gestion d'erreur, là où le résultat sert (lieu, fidélité, acompte). Fidélité et acompte ne valent que pour un
  // client : le laveur qui saisit lui-même ne les lisait pas, il ne les lit toujours pas.
  const lectureNonFaite = { data: null, error: null }
  const ficheEnCours = lancer(Promise.all([
    supabase.from('washers').select('centre_auto').eq('id', bookingData.washer_id).maybeSingle(),
    isOwner ? lectureNonFaite : supabase.from('washers').select('fidelite, brand_color, logo_url, profile_updated_at').eq('id', bookingData.washer_id).maybeSingle(),
    isOwner ? lectureNonFaite : supabase.from('washers').select('acompte').eq('id', bookingData.washer_id).maybeSingle(),
  ]))
  // Les autres lectures indépendantes partent en même temps. Chacune est attendue plus bas, à sa place : l'ordre des
  // refus, leurs messages et la gestion d'erreur de chaque lecture ne changent pas.
  const maintenantIso = new Date().toISOString()
  const plafondMensuel = quotaReservations(washer)
  const lieuEnCours = isOwner ? null : lancer(lireLimite('lieu_restreint'))
  const centresEnCours = isOwner || lieu !== 'centre' ? null : lancer(lireLimite('centres_ids'))
  const heuresEnCours = isOwner ? null : lancer(lireLimite('heures_debut'))
  const blocagesEnCours = lancer(lireBlocages(admin, bookingData.washer_id))
  const fuseauEnCours = lancer(lireFuseauLaveur(admin, bookingData.washer_id))
  // Offre Business : les employés actifs font monter la capacité (lib/capaciteEquipe.ts) ; sinon, le réglage manuel.
  const capaciteEnCours = washer ? lancer(capaciteEquipe(admin, { ...washer, id: bookingData.washer_id })) : null
  const plagesEnCours = isOwner ? null : lancer(admin
    .from('availabilities')
    // Toutes les colonnes : « centre_id » (horaires propres à un centre) n'existe qu'après la migration.
    .select('*')
    .eq('washer_id', bookingData.washer_id))
  const promotionEnCours = lancer(supabase
    .from('promotions')
    .select('id, nom, type_remise, valeur, service_ids')
    .eq('washer_id', bookingData.washer_id)
    .lte('debut', maintenantIso)
    .gt('fin', maintenantIso)
    .order('debut', { ascending: false })
    .limit(1)
    .maybeSingle())
  const moisEnCours = plafondMensuel === null ? null : lancer(admin
    .from('bookings')
    .select('id', { count: 'exact', head: true })
    .eq('washer_id', bookingData.washer_id)
    // Une annulation faite par le client ne compte pas ; celle du laveur, si.
    .or('status.neq.cancelled,annulee_par.eq.laveur')
    // Les rendez-vous que le laveur a saisis lui-même ne comptent pas : ce ne sont pas des
    // clients venus par WashBoard.
    .eq('saisie_par_laveur', false)
    // Jamais avant l'entrée en vigueur du plafond : sinon l'historique d'un
    // laveur remplirait sa toute première période avant qu'elle commence.
    .gte('created_at', debutSoumisAuPlafond(debutPeriodeQuota(washer?.created_at)).toISOString()))
  const [{ data: ficheCentre, error: errCentre }, lectureFidelite, lectureAcompte] = await ficheEnCours

  // ── Lieu : à domicile ou au centre auto (lib/centreAuto.ts) ───────────────
  //
  // Lu à part de la fiche : sans la colonne, tout reste « à domicile », comme avant. Au
  // centre, l'adresse du rendez-vous est celle du centre en base, jamais celle envoyée ; ni
  // zone, ni frais de déplacement, ni remise de trajet.
  if (errCentre && !migrationEnAttente(errCentre)) logger.error('bookings.centre_auto.read_failed', { washerId: bookingData.washer_id }, errCentre)
  const centre = errCentre ? null : centreAutoPublic(ficheCentre?.centre_auto)
  const auCentre = lieu === 'centre'
  // Le laveur qui saisit lui-même un rendez-vous peut le mettre à domicile même s'il ne le
  // propose plus ; le centre, lui, exige une adresse de centre.
  if (auCentre ? !centre : !lieuAccepte(centre, 'domicile') && !isOwner) {
    logger.warn('bookings.rejected.lieu', { washerId: bookingData.washer_id, lieu })
    return Response.json(
      { error: auCentre
        ? 'Ce prestataire ne reçoit pas en centre auto. Merci de recharger la page.'
        : 'Ce prestataire reçoit uniquement dans son centre auto. Merci de recharger la page.' },
      { status: 409 },
    )
  }
  // Plusieurs centres : le client a choisi l'adresse de l'un d'eux ; toute autre adresse
  // envoyée retombe sur le premier centre, on ne garde jamais une adresse libre.
  // Prestation limitée à un lieu (`services.lieu_restreint`), lue à part : sans la colonne,
  // aucune restriction et les réservations continuent. Le laveur qui saisit lui-même garde la main.
  if (lieuEnCours) {
    const { error: errRestriction, valeurs: valeursLieu } = await lieuEnCours
    if (errRestriction && !migrationEnAttente(errRestriction)) logger.error('bookings.lieu_restreint.read_failed', { washerId: bookingData.washer_id }, errRestriction)
    const limitesLieu = errRestriction ? null : limitesCombinees(valeursLieu.map(v => ({ lieu_restreint: lieuRestreintValide(v) })))
    if (!errRestriction && !limitesLieu) return prestationsIncompatibles()
    const restreint = limitesLieu?.lieu ?? null
    if (!lieuxPossibles(centre, restreint).includes(lieu)) {
      logger.warn('bookings.rejected.lieu_prestation', { washerId: bookingData.washer_id, lieu, restreint })
      return Response.json(
        { error: restreint === 'centre'
          ? 'Cette prestation se fait uniquement en centre auto. Merci de recharger la page.'
          : 'Cette prestation se fait uniquement en déplacement. Merci de recharger la page.' },
        { status: 409 },
      )
    }
  }
  // Le centre choisi (identifiant) : ses horaires propres, s'il en a, remplacent les généraux.
  let centreChoisiId: string | null = null
  if (auCentre && centre) {
    // Plusieurs centres : la prestation peut n'être faite que dans certains (`services.centres_ids`,
    // lu à part : sans la colonne, tous les centres). Le laveur qui saisit lui-même garde la main.
    let centreService = centre
    if (centresEnCours && centresDe(centre).length > 1) {
      const { error: errCentres, valeurs: valeursCentres } = await centresEnCours
      if (errCentres && !migrationEnAttente(errCentres)) logger.error('bookings.centres_ids.read_failed', { washerId: bookingData.washer_id }, errCentres)
      const limitesCentres = errCentres ? null : limitesCombinees(valeursCentres.map(v => ({ centres_ids: identifiantsCentresValides(v) })))
      if (!errCentres && !limitesCentres) return prestationsIncompatibles()
      const ids = limitesCentres?.centres ?? null
      centreService = centreRestreint(centre, ids) ?? centre
    }
    const centreChoisi = centreParAdresse(centreService, bookingData.address)
    centreChoisiId = centreChoisi.id ?? null
    bookingData.address = libelleCentre(centreChoisi)
  }
  // Fixées plus bas, une fois le prix connu (créneau avantageux vérifié côté serveur).
  let is_smart_slot = false
  let smart_discount = 0
  // La page publique exige toujours un email : c'est par lui que le client reçoit sa demande.
  if (!bookingData.client_email && !isOwner) {
    return Response.json({ error: 'Email du client requis' }, { status: 400 })
  }
  if (!isOwner && washer && washer.subscription_status !== 'active'
    && !suitRetourGratuit(washer)
    && graceEnded(washer.subscription_ends_at, washer.trial_ends_at)) {
    return Response.json({ error: 'Les réservations ne sont plus disponibles pour ce prestataire.' }, { status: 403 })
  }

  // ── Anti-spam #5 : compteurs partagés par client et par connexion (lib/antiRobotCompteurs.ts) ──
  if (!isOwner) {
    const refusCompteur = await refusCompteurs(admin, {
      washerId: bookingData.washer_id,
      email: bookingData.client_email,
      telephone: bookingData.client_phone,
      professionnel: is_professional,
      ip,
    })
    if (refusCompteur) {
      const { phrase, variables } = messageCompteur(refusCompteur, washer?.phone)
      return Response.json({ error: tCarte(phrase, variables) }, { status: 429 })
    }
  }

  // ── Quota mensuel : au-delà, on accepte quand même ──────────────────────
  //
  // La réservation N'EST PLUS REFUSÉE. Refuser faisait payer au client la
  // limite d'un logiciel qu'il n'a pas choisi : il repartait, et le laveur
  // perdait un lavage sans même savoir qu'on l'avait sollicité.
  //
  // Ce qui est plafonné, c'est ce que le laveur en VOIT. Au-delà du quota il
  // sait qu'une demande est arrivée, sans le nom, sans le téléphone, sans
  // l'adresse — voir `lib/reservationsVerrouillees`. La pression pèse sur
  // celui qui peut y remédier, pas sur son client.
  //
  // Rien n'est écrit pour marquer ces réservations : le verrouillage se déduit
  // du quota en cours, donc un changement d'offre ouvre tout d'un coup.
  //
  // Le compte porte sur le mois civil parisien de CRÉATION, pas sur la date du
  // rendez-vous : c'est l'usage du logiciel qui est plafonné, pas le
  // remplissage de l'agenda. Les rendez-vous annulés par le client ne comptent pas, ceux annulés par le laveur si.
  let auDelaDuQuota = false
  if (plafondMensuel !== null && moisEnCours) {
    const { count: moisCount, error: errMois } = await moisEnCours

    // Un comptage illisible ne bloque plus rien — il n'y a plus rien à
    // bloquer. Au pire, la réservation s'affiche en clair chez un laveur qui
    // aurait dû la voir masquée : on préfère cette erreur-là à l'inverse, qui
    // lui cacherait un vrai rendez-vous.
    if (errMois) {
      logger.error('bookings.quotaMensuel.read_failed',
        { washerId: bookingData.washer_id }, errMois)
    } else if (!isOwner && quotaDepasse(plafondMensuel, moisCount ?? 0)) {
      auDelaDuQuota = true
      logger.info('bookings.au_dela_du_quota', {
        washerId: bookingData.washer_id,
        plan: washer?.plan ?? null,
        plafond: plafondMensuel,
        utilisees: moisCount ?? 0,
      })
    }
  }

  // Durée réellement bloquée par ce rendez-vous. Calculée ici parce qu'elle
  // sert deux fois : au contrôle des horaires, puis à l'enregistrement de la
  // fin du créneau en base (colonne `ends_at`, cf. réservation atomique).
  // Règle unique, qui lit les deux formes : options rattachées à chaque
  // véhicule (depuis le 20/09/2026) ou liste commune à toute la commande.
  // Durée propre au type de chaque véhicule (SUV plus long qu'une citadine),
  // calquée sur le calcul du prix plus bas. Figée sur le rendez-vous via `ends_at`.
  const dureeMinutes = dureeReservation(
    {
      duration_minutes: service?.duration_minutes ?? 60,
      vehicle_duration_overrides: service?.vehicle_duration_overrides ?? null,
    },
    vehicles_detail,
    selected_addons,
    vehicle_count ?? 1,
    vehicle_type,
  )
  const debutMs = new Date(bookingData.scheduled_at).getTime()
  const finMs   = debutMs + dureeMinutes * 60_000
  if (!(dureeMinutes > 0)) {
    return Response.json({ error: 'Durée de prestation invalide. Merci de recharger la page.' }, { status: 400 })
  }

  // Capacité du jour : nombre de laveurs, moins les absences. Nécessaire même
  // pour une réservation saisie par le laveur, car c'est elle que la fonction
  // de réservation atomique compare au nombre de rendez-vous qui se chevauchent.
  const { data: unavs, error: unavsErr } = await blocagesEnCours

  // Une lecture en echec donnerait `unavs = null`, donc « aucun conge », donc
  // une capacite pleine : on accepterait des RDV pendant les absences du laveur.
  // C'est arrive en prod (GRANT SELECT manquant pour service_role) — on refuse
  // plutot que de reserver a l'aveugle.
  if (unavsErr) {
    logger.error('bookings.unavailabilities.read_failed',
      { washerId: bookingData.washer_id }, unavsErr)
    return Response.json(
      { error: 'Impossible de vérifier les disponibilités. Merci de réessayer dans un instant.' },
      { status: 503 },
    )
  }

  // Jour et heure lus dans le fuseau du laveur (Paris sauf adresse ou numéro d'outre-mer, lib/fuseaux.ts).
  const fuseau = await fuseauEnCours
  const dateStr  = dateStrParis(new Date(bookingData.scheduled_at), fuseau)
  const heureStr = new Date(bookingData.scheduled_at).toLocaleTimeString('en-GB', { timeZone: fuseau, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  const laveursDispo = capaciteEnCours ? await capaciteEnCours : 1
  const capaciteJour = effectiveTeamSize(laveursDispo, unavs ?? [], dateStr)
  // Plage horaire bloquée par le laveur (8h-12h « Autre activité »…) : comptée sur toute la durée du rendez-vous.
  const capacite = capaciteCreneau(laveursDispo, unavs ?? [], dateStr, heureStr, dureeMinutes)

  // ── Le moment et le lieu demandés sont-ils réservables ? ─────────────────
  //
  // Ces trois contrôles n'existaient que dans le navigateur. Un appel direct à
  // cette route créait donc un rendez-vous daté de l'an dernier, à 3h du matin
  // un jour de fermeture, ou à 400 km de la zone desservie — et le laveur le
  // découvrait dans son agenda. Signalé par un audit externe le 2026-09-05.
  //
  // Le laveur qui saisit lui-même un rendez-vous depuis son tableau de bord
  // reste libre de forcer : c'est son métier, pas une anomalie.
  if (plagesEnCours && heuresEnCours) {
    // La réservation le jour même n'existe, pour le formulaire public, que si
    // le laveur l'a explicitement activée (`reservation_jour_meme`) — sans ce
    // verrou, un appel direct à cette route glisserait un rendez-vous pour
    // aujourd'hui chez n'importe quel laveur, y compris ceux qui ne veulent
    // être prévenus qu'à l'avance.
    if (estAujourdhuiParis(bookingData.scheduled_at, undefined, fuseau) && !washer?.reservation_jour_meme) {
      logger.warn('bookings.rejected.jour_meme_non_autorise', {
        washerId: bookingData.washer_id, scheduledAt: bookingData.scheduled_at,
      })
      return Response.json(
        { error: 'La réservation le jour même n\'est pas activée pour ce prestataire. Merci de choisir un autre jour.' },
        { status: 400 },
      )
    }

    const quand = verdictDate(bookingData.scheduled_at)
    if (quand !== 'ok') {
      logger.warn('bookings.rejected.date', {
        washerId: bookingData.washer_id, scheduledAt: bookingData.scheduled_at, verdict: quand,
      })
      return Response.json(
        {
          error: quand === 'passe'
            ? 'Ce créneau est déjà passé. Merci de choisir une autre date.'
            : 'Cette date n\'est pas ouverte à la réservation.',
        },
        { status: 400 },
      )
    }

    if (capaciteJour === 0) {
      // Le dire explicitement, sinon le client réessaie tous les horaires du
      // même jour et se heurte au même refus sans jamais comprendre pourquoi.
      return Response.json(
        { error: 'Le prestataire est absent ce jour-là. Merci de choisir une autre date.' },
        { status: 409 },
      )
    }

    if (capacite === 0) {
      logger.warn('bookings.rejected.plage_bloquee', {
        washerId: bookingData.washer_id, scheduledAt: bookingData.scheduled_at, dureeMinutes,
      })
      return Response.json(
        { error: 'Le prestataire n\'est pas disponible sur ce créneau. Merci de choisir un autre horaire.' },
        { status: 409 },
      )
    }

    const { data: plages, error: plagesErr } = await plagesEnCours

    // Même raisonnement que pour les congés : sans les horaires, on ne sait
    // pas si le créneau est ouvert. Accepter reviendrait à ne rien vérifier.
    if (plagesErr) {
      logger.error('bookings.availabilities.read_failed',
        { washerId: bookingData.washer_id }, plagesErr)
      return Response.json(
        { error: 'Impossible de vérifier les disponibilités. Merci de réessayer dans un instant.' },
        { status: 503 },
      )
    }

    if (!creneauDansOuverture(bookingData.scheduled_at, dureeMinutes, plagesPourLieu(plages ?? [], centreChoisiId), undefined, fuseau)) {
      logger.warn('bookings.rejected.hors_ouverture', {
        washerId: bookingData.washer_id, scheduledAt: bookingData.scheduled_at, dureeMinutes,
      })
      return Response.json(
        { error: 'Ce créneau ne fait pas partie des horaires du prestataire.' },
        { status: 409 },
      )
    }

    // Heures de début limitées pour cette prestation (`services.heures_debut`), lues à part :
    // sans la colonne, aucune restriction et les réservations continuent.
    const { error: errHeures, valeurs: valeursHeures } = await heuresEnCours
    if (errHeures && !migrationEnAttente(errHeures)) logger.error('bookings.heures_debut.read_failed', { washerId: bookingData.washer_id }, errHeures)
    const limitesHeures = errHeures ? null : limitesCombinees(valeursHeures.map(v => ({ heures_debut: heuresDebutValides(v) })))
    if (!errHeures && !limitesHeures) return prestationsIncompatibles()
    const heuresPermises = limitesHeures?.heures ?? null
    if (!heureAutorisee(heureStr, heuresPermises)) {
      logger.warn('bookings.rejected.heure_prestation', { washerId: bookingData.washer_id, heure: heureStr })
      return Response.json(
        { error: 'Cette prestation n’est pas proposée à cette heure. Merci de choisir un autre créneau.' },
        { status: 409 },
      )
    }

  }

  // Trajet facturé, journée du laveur (créneau avantageux) et zone desservie : calculés ensemble.
  const fraisEnCours = !auCentre && bookingData.address
    ? lancer(computeTravelFee(admin, bookingData.washer_id, bookingData.address, bookingData.scheduled_at))
    : null
  const journeeEnCours = smartDemande && !auCentre && !isOwner
    ? lancer(analyserJournee(admin, bookingData.washer_id, bookingData.address, dateStr, fuseau, { pourRemise: true }))
    : null
  // Sans prix chez un laveur qui propose le devis : la page n'offre pas de créneau, un appel direct non plus.
  if (!isOwner && service && washer && (vehicles_detail?.length ? vehicles_detail.map(v => v.type) : [vehicle_type]).some(t => typeSurDevis(service, t))
    && await devisPropose(admin, { ...washer, id: bookingData.washer_id })) {
    return Response.json({ error: 'Cette prestation est sur devis : demandez votre devis depuis la page de réservation.' }, { status: 409 })
  }
  if (!isOwner) {
    const zone = auCentre ? { allowed: true as const } : await verdictZone(
      washer?.zone_config as ZoneConfig | null,
      bookingData.address,
      getMapsApiKey(),
      { washerId: bookingData.washer_id },
    )
    if (!zone.allowed) {
      logger.warn('bookings.rejected.hors_zone', {
        washerId: bookingData.washer_id, distanceKm: zone.distance_km, departement: zone.department,
      })
      return Response.json(
        { error: 'Cette adresse est en dehors de la zone desservie par ce prestataire.' },
        { status: 409 },
      )
    }
  }

  // Calcul des frais de déplacement (mode base ou RDV précédent)
  const computed_travel_fee = auCentre ? 0 : fraisEnCours ? await fraisEnCours : (travel_fee ?? 0)

  // ── Prix : recalculé intégralement côté serveur ────────────────────────
  //
  // Le montant envoyé par le navigateur REMPLAÇAIT le calcul serveur. Un
  // simple appel avec `booked_price: 0.01` enregistrait une prestation à un
  // centime, reçu PDF et comptabilité annuelle du laveur compris. Signalé par
  // un audit externe le 2026-09-05.
  //
  // Tout est désormais dérivé du catalogue en base. Le champ reçu du client
  // n'est plus lu du tout — il reste accepté par le schéma pour ne pas casser
  // les clients existants, mais il est ignoré.
  const count = vehicle_count ?? 1

  // Plusieurs véhicules de types différents : on retarife chaque ligne au
  // catalogue plutôt que de faire confiance au `unit_price` transmis.
  const prix_vehicules = vehicles_detail?.length
    ? vehicles_detail.reduce(
        (total, v) => total + (service ? vehiclePrice(service, v.type) * v.count : 0),
        0,
      )
    : (service ? vehiclePrice(service, vehicle_type) * count : 0)

  // Options : seules celles réellement proposées par la prestation comptent,
  // et à LEUR prix. Sans cette vérification, un client pouvait inventer une
  // option à prix négatif pour faire chuter le total.
  const cataloguePrix = new Map<string, number>(
    ((service?.addons ?? []) as { id?: string; label?: string; price?: number }[])
      .map(a => [String(a.id ?? a.label ?? ''), Number(a.price ?? 0)]),
  )
  // Une prestation supplémentaire a déjà été retarifée en base (normaliserPrestationsSupplementaires).
  const prixAuCatalogue = (a: { id?: string; label?: string; price?: number }) =>
    estPrestationSupplementaire(a) ? Number(a.price ?? 0) : cataloguePrix.get(String(a.id ?? a.label ?? '')) ?? 0

  // Quand les options sont rattachées aux véhicules, c'est cette liste qui fait
  // foi : s'appuyer sur la liste commune laisserait passer une réservation où
  // les deux ne concordent pas — plus de temps bloqué que de temps facturé.
  const prix_options = optionsParVehicule(vehicles_detail)
    ? (vehicles_detail ?? []).reduce(
        (total, v) =>
          total + (v.addons ?? []).reduce((s, a) => s + prixAuCatalogue(a), 0) * Math.max(1, v.count),
        0,
      )
    : (selected_addons ?? []).reduce((total, a) => total + prixAuCatalogue(a), 0)

  // ── Créneau avantageux (lib/trajetsJournee.ts) ─────────────────────────
  //
  // Le navigateur dit seulement qu'il pense être sur un créneau avantageux. Le serveur le
  // vérifie avec le même calcul que la page (un rendez-vous tout proche ce jour-là) et fixe
  // lui-même la remise, d'après les réglages du laveur, bornée au prix. Une remise envoyée
  // par le navigateur faisait tomber le prix à 0 € et sautait l'acompte (F2 et F5).
  if (journeeEnCours) {
    try {
      const analyse = await journeeEnCours
      const { avantageux } = verdictsCreneaux(analyse, dateDuJour(dateStr), [heureStr], dureeMinutes, fuseau)
      const base = prix_vehicules + prix_options
      if (avantageux.includes(heureStr) && analyse.remise.value > 0 && base > 0) {
        is_smart_slot = true
        smart_discount = Math.round(Math.min(base, smartDiscountAmount(base, analyse.remise)) * 100) / 100
      }
    } catch (e) {
      // Sans vérification possible, pas de remise : la réservation passe au prix normal.
      logger.error('bookings.smart.check_failed', { washerId: bookingData.washer_id }, e)
    }
  }

  // ── Promotion en cours (lib/promotion.ts) ─────────────────────────────
  //
  // Lue et appliquée ICI, jamais reprise du navigateur : même règle que le prix.
  // Elle porte sur la prestation et ses options, pas sur le déplacement, et vaut pour
  // les réservations PRISES pendant la période. `booked_price` devient le prix remisé :
  // tout ce qui s'appuie dessus (emails, facture, Chiffres) montre ce que le client paie.
  // Table absente ou lecture en échec : pas de remise, la réservation passe quand même.
  let promotion: { id: string; nom: string; remise: number } | null = null
  {
    const { data: promo, error: errPromo } = await promotionEnCours
    if (errPromo) {
      if (!migrationEnAttente(errPromo)) logger.error('bookings.promotion.read_failed', { washerId: bookingData.washer_id }, errPromo)
    } else if (promo) {
      const remise = remisePromotion({ type_remise: promo.type_remise, valeur: Number(promo.valeur), service_ids: promo.service_ids }, bookingData.service_id, prix_vehicules + prix_options)
      if (remise > 0) promotion = { id: promo.id, nom: promo.nom, remise }
    }
  }

  // ── Code promo (lib/codesPromo.ts) ──────────────────────────────────────
  //
  // Un code que le client a tapé et qui ne vaut pas est REFUSÉ (il croit payer moins : mieux vaut le lui dire que de
  // lui facturer plein tarif sans prévenir). Face à la promotion en cours, la remise la plus avantageuse l'emporte,
  // jamais les deux ; si la promotion gagne, le code n'est pas consommé. Un laveur qui saisit son propre rendez-vous
  // n'utilise pas de code (il a sa propre remise).
  let codePromo: { id: string; code: string; remise: number } | null = null
  if (!isOwner && codeSaisi?.trim()) {
    const verdict = await verifierCode(admin, {
      washerId: bookingData.washer_id, code: codeSaisi, telephone: bookingData.client_phone,
      serviceId: bookingData.service_id, prix: prix_vehicules + prix_options,
    })
    if (!verdict.ok) return Response.json({ error: verdict.raison }, { status: 400 })
    if (departager(promotion?.remise ?? 0, verdict.remise) === 'code') {
      promotion = null
      codePromo = { id: verdict.code.id, code: verdict.code.code, remise: verdict.remise }
    }
  }

  // ── Carte de fidélité (lib/fidelite.ts) ────────────────────────────────
  //
  // Une récompense disponible s'applique d'elle-même à la réservation d'un CLIENT (pas à un
  // rendez-vous saisi par le laveur), sur le prix après promotion, jamais sur le
  // déplacement. Recalculée ici, comme le prix. Réglages lus à part de la fiche : une
  // colonne pas encore créée ne fait pas échouer la réservation.
  let fidelite: { reglages: ReglagesFidelite; carte: Carte; etat: EtatCarte; reservations: ReservationCarte[]; remise: number; apparence: ApparenceCarte } | null = null
  if (!isOwner) {
    const cle = cleFidelite(bookingData.client_email, bookingData.client_phone)
    const { data: ficheFidelite, error: errFidelite } = lectureFidelite
    if (errFidelite && !migrationEnAttente(errFidelite)) logger.error('bookings.fidelite.read_failed', { washerId: bookingData.washer_id }, errFidelite)
    const reglages = errFidelite ? null : fideliteActive(ficheFidelite?.fidelite)
    if (reglages && cle) {
      const [carte, reservations] = await Promise.all([
        assurerCarte(supabase, bookingData.washer_id, cle),
        reservationsDuClient(supabase, bookingData.washer_id, cle),
      ])
      // Carte montrée et récompense appliquée seulement si l'email va avec le numéro
      // (`carteVisible`, 2026-10-19) : réserver avec le numéro d'un autre ne lui prend plus son
      // lavage offert, et ne renvoie ni sa carte ni son lien.
      if (carte && reservations && carteVisible(reservations, bookingData.client_email)) {
        const etat = etatCarte(reservations, carte.ajustement, reglages.tampons, reglages.tampon_par_vehicule)
        // La promotion porte sur prestation + options : on la retire d'abord de la prestation.
        const prestationApresPromo = Math.max(0, prix_vehicules - (promotion?.remise ?? 0))
        const optionsApresPromo = Math.max(0, prix_options - Math.max(0, (promotion?.remise ?? 0) - prix_vehicules))
        const remise = etat.disponibles > 0
          ? remiseFidelite(reglages, { prestation: prestationApresPromo, options: optionsApresPromo, deplacement: computed_travel_fee })
          : 0
        // De quoi dessiner la carte sur l'écran de confirmation (couleur, logo…).
        const apparence = apparenceCarte({ ...washer, ...ficheFidelite, name: washer?.name ?? '' }, reglages, carte.jeton)
        fidelite = { reglages, carte, etat, reservations, remise, apparence }
      }
    }
  }

  const prix_calcule = prix_vehicules + prix_options + prix_supplements - (promotion?.remise ?? 0) - (codePromo?.remise ?? 0) - (fidelite?.remise ?? 0)
  // Le prix tapé par le laveur se compare au prix de la prestation, hors frais de déplacement :
  // c'est ce que montre son formulaire.
  const remise_laveur = isOwner ? remiseALaSaisie(prix_calcule, prixSaisi) : 0
  const base_price = prix_calcule - remise_laveur
  const booked_price = base_price + computed_travel_fee

  // ── Acompte (lib/acompte.ts) ───────────────────────────────────────────
  //
  // Demandé sur le total réellement dû (après promotion et créneau avantageux), et jamais
  // quand le laveur saisit lui-même le rendez-vous. Lu à part de la fiche : une colonne
  // pas encore créée ne doit pas faire échouer la lecture du laveur, donc la réservation.
  let acompte: { montant: number; echeance: string | null; reglages: ReglagesAcompte } | null = null
  if (!isOwner) {
    const { data: ficheAcompte, error: errAcompte } = lectureAcompte
    if (errAcompte) {
      if (!migrationEnAttente(errAcompte)) logger.error('bookings.acompte.read_failed', { washerId: bookingData.washer_id }, errAcompte)
    } else {
      const reglages = acompteActif(ficheAcompte?.acompte)
      const montantAcompteDu = reglages ? montantAcompte(reglages, finalDisplayPrice(booked_price, is_smart_slot ?? false, smart_discount ?? 0)) : 0
      if (reglages && montantAcompteDu > 0) acompte = { montant: montantAcompteDu, echeance: echeanceAcompte(reglages), reglages }
    }
  }
  // Preuve d'acceptation (conseil du `legal`, décision d'Alexandre le 2026-10-19) : une
  // réservation avec acompte n'existe que si le client a coché les conditions. Une page ouverte
  // avant la mise en ligne de la case ne l'envoie pas : d'où le « rechargez la page ».
  if (acompte && acompte_accepte !== true) {
    return Response.json({ error: 'Cochez la case pour accepter les conditions de l’acompte (rechargez la page si elle n’apparaît pas).' }, { status: 400 })
  }

  // L'événement Google Agenda est créé uniquement à la confirmation du RDV
  // (voir PATCH /api/bookings/[id] quand status passe à 'confirmed'),
  // pas à la création — les RDV en attente ne sont pas ajoutés à l'agenda.

  // ── Enregistrement ────────────────────────────────────────────────────────
  //
  // Le comptage des chevauchements et l'insertion passent par une seule
  // fonction SQL. Avant, on comptait en JavaScript puis on insérait : entre les
  // deux, une autre réservation pouvait s'intercaler. Deux clients qui
  // validaient le même créneau à quelques millisecondes d'intervalle voyaient
  // tous les deux « zéro conflit » et étaient tous les deux acceptés — le
  // laveur se retrouvait avec deux rendez-vous simultanés à honorer.
  // Fenêtre étroite mais parfaitement atteignable en la provoquant, et c'est
  // exactement ce que fait un créneau publié sur les réseaux. Signalé par un
  // audit externe le 2026-09-05.
  //
  // `p_capacity: null` = pas de plafond : le laveur qui saisit lui-même un
  // rendez-vous garde le droit de surcharger sa journée.
  const { error } = await supabase.rpc('create_booking_atomic', {
    p_booking: {
      id, ...bookingData,
      ends_at:         new Date(finMs).toISOString(),
      is_smart_slot:   is_smart_slot ?? false,
      smart_discount:  smart_discount ?? 0,
      booked_price,
      vehicle_count:   count,
      is_professional: is_professional ?? false,
      company_name:    company_name ?? null,
      siret:           siret ?? null,
      billing_address: billing_address ?? null,
      vehicles_detail:  vehicles_detail ?? null,
      selected_addons:  selected_addons ?? [],
      travel_fee:       computed_travel_fee,
      // Seulement au centre : à domicile, la valeur par défaut de la colonne suffit, et une
      // colonne pas encore créée ne fait pas échouer les réservations à domicile.
      ...(auCentre ? { lieu: 'centre' } : {}),
      // Seulement quand une remise s'applique : la fonction SQL insère chaque clé reçue,
      // une colonne absente ferait échouer TOUTES les réservations.
      ...(promotion ? { promotion_id: promotion.id, promo_remise: promotion.remise } : {}),
      // Colonnes `code_promo_id` et `code_promo_remise` : ne partent que si un code s'applique (voir plus haut).
      ...(codePromo ? { code_promo_id: codePromo.id, code_promo_remise: codePromo.remise } : {}),
      // Même prudence : les colonnes d'acompte ne partent que s'il y a un acompte à demander.
      ...(acompte ? { acompte_montant: acompte.montant, acompte_statut: 'en_attente', acompte_echeance: acompte.echeance, acompte_accepte: true } : {}),
      ...(fidelite && fidelite.remise > 0 ? { fidelite_remise: fidelite.remise } : {}),
      ...(remise_laveur > 0 ? { remise_laveur } : {}),
    },
    p_capacity: isOwner ? null : capacite,
  })

  if (error) {
    // La fonction signale un créneau plein par un message dédié : c'est un
    // refus normal côté client, pas une panne à remonter comme une erreur 500.
    if (error.message?.includes('SLOT_TAKEN')) {
      logger.info('bookings.rejected.creneau_plein', {
        washerId: bookingData.washer_id, scheduledAt: bookingData.scheduled_at, capacite,
      })
      return Response.json(
        { error: 'Ce créneau vient d\'être réservé. Merci de choisir un autre horaire.' },
        { status: 409 },
      )
    }
    return errorResponse('bookings.insert.db', error, { washerId: bookingData.washer_id })
  }

  // Un rendez-vous saisi par le laveur dans son agenda est SON client : marqué, il n'est jamais
  // masqué ni compté dans le quota. Posé après l'enregistrement plutôt que dans la fonction
  // atomique, qui ne connaît pas cette colonne.
  if (isOwner) {
    const { error: errMarque } = await supabase.from('bookings').update({ saisie_par_laveur: true }).eq('id', id)
    if (errMarque) logger.error('bookings.saisie_par_laveur.mark_failed', { bookingId: id }, errMarque)
  }

  // ── Après la réponse ────────────────────────────────────────────────────
  //
  // Le rendez-vous est enregistré : le client n'attend ni les emails, ni la notification, ni les écritures annexes.
  // Réservation des tests de bout en bout (`[E2E]` sur un serveur de test, lib/e2e.ts) :
  // ni email ni notification — le compte de test est celui de l'équipe.
  const prevenir = async () => {
    if (washer && service && !estReservationDeTest(bookingData.client_name)) {
      // Récupérer l'email du laveur via le service role (auth.users)
      let washerEmail: string | null = null
      if (washer?.user_id) {
        try {
          const { data: { user: washerUser } } = await admin.auth.admin.getUserById(washer.user_id)
          washerEmail = washerUser?.email ?? null
        } catch (e) {
          // Non bloquant pour le client, mais le laveur ne sera pas prevenu de sa
          // reservation : ca doit se voir.
          logger.error('bookings.washer_email.lookup_failed', { washerUserId: washer.user_id }, e)
        }
      }

      // Plusieurs prestations : toutes nommées, « Lavage extérieur + Lavage complet » (e-mails, notification).
      const nomPrestations = nomsPrestations({ services: service, vehicles_detail, selected_addons }).join(' + ')
      const emailJobs: Promise<unknown>[] = []
      // Pas d'adresse (rendez-vous pris par téléphone) : rien à envoyer au client.
      if (bookingData.client_email) emailJobs.push(
        sendBookingRequest({
          to: bookingData.client_email,
          clientName: bookingData.client_name,
          washerName: washer.name,
          serviceName: nomPrestations,
          servicePrice: booked_price,
          isSmartSlot: is_smart_slot,
          smartDiscount: smart_discount,
          address: bookingData.address,
          lieu: auCentre ? 'centre' : 'domicile',
          scheduledAt: bookingData.scheduled_at,
          fuseau,
          bookingId: id,
          lienAnnulation: lienAnnulation(id, SITE_URL_FALLBACK),
          vehicleType: vehicle_type ?? undefined,
          vehicleCount: vehicle_count ?? undefined,
          vehiclesDetail: vehicles_detail ?? undefined,
          notes: bookingData.notes ?? undefined,
          selectedAddons: selected_addons ?? undefined,
          fidelite: fidelite ? (() => {
            const e = etatCarte([...fidelite.reservations, { status: 'pending', fidelite_remise: fidelite.remise }], fidelite.carte.ajustement, fidelite.reglages.tampons, fidelite.reglages.tampon_par_vehicule)
            return { url: `${SITE_URL_FALLBACK}/fidelite/${fidelite.carte.jeton}`, progression: e.progression, requis: e.requis, phrase: phraseCarte(e, fidelite.reglages, tCarte) }
          })() : undefined,
          acompte: acompte ? { montant: acompte.montant, liens: liensDePaiement(acompte.reglages.liens, acompte.montant), virement: virementPour(acompte.reglages, id), wero: weroPour(acompte.reglages), conditions: conditionsAcompte(acompte.reglages) } : undefined,
        }).catch(err => logger.error('bookings.email.client_failed', { bookingId: id }, err)),
      )

      // Au-dela du quota, le laveur est PREVENU sans rien apprendre : lui envoyer
      // le nom et le telephone par email viderait le masquage de son sens, il
      // suffirait d'ouvrir sa boite mail. Le nom n'est meme pas transmis au
      // gabarit : ce qui n'y entre pas ne peut pas en ressortir.
      if (washerEmail && auDelaDuQuota) {
        emailJobs.push(
          sendWasherBookingLocked({
            to: washerEmail,
            washerName: washer.name,
            scheduledAt: bookingData.scheduled_at,
            fuseau,
          }).catch(err => logger.error('bookings.email.washer_failed', { bookingId: id }, err))
        )
      } else if (washerEmail) {
        emailJobs.push(
          sendWasherNotification({
            to: washerEmail,
            washerName: washer.name,
            clientName: bookingData.client_name,
            clientEmail: bookingData.client_email,
            clientPhone: bookingData.client_phone,
            serviceName: nomPrestations,
            vehicleType: vehicle_type ?? undefined,
            vehicleCount: vehicle_count ?? undefined,
            vehiclesDetail: vehicles_detail ?? undefined,
            notes: bookingData.notes ?? undefined,
            selectedAddons: selected_addons ?? undefined,
            address: bookingData.address,
            lieu: auCentre ? 'centre' : 'domicile',
            scheduledAt: bookingData.scheduled_at,
            fuseau,
            bookedPrice: booked_price,
            bookingId: id,
          }).catch(err => logger.error('bookings.email.washer_failed', { bookingId: id }, err))
        )
      } else {
        logger.warn('bookings.email.washer_missing', { bookingId: id, washerUserId: washer?.user_id })
      }

      // Notification sur le téléphone, en PLUS de l'email et jamais à sa place :
      // le laveur peut l'avoir refusée, avoir changé de téléphone, ou être sur un
      // iPhone sans l'application installée. L'email reste le canal fiable.
      const quand = new Date(bookingData.scheduled_at)
      emailJobs.push(
        notifierLaveur(bookingData.washer_id, auDelaDuQuota ? {
          // Meme regle que l'email : on annonce, on ne raconte pas.
          // Le jour, rien de plus. Le nom, le telephone, l'adresse et l'heure
          // restent masques : c'est ce qu'on vend. Le nom surtout, qui
          // s'affiche sur l'ecran verrouille du telephone sans meme ouvrir
          // l'application.
          title: '🔒 Nouvelle réservation',
          body: [
            `📅 ${quand.toLocaleDateString('fr-FR', { timeZone: fuseau, weekday: 'long', day: 'numeric', month: 'long' })}`,
            'Changez d’offre pour voir le nom, l’heure et les coordonnées.',
          ].join('\n'),
          url: '/dashboard/abonnement',
          tag: `booking-${id}`,
          bookingId: id,
        } : {
          // Les emoji servent de repères : le laveur retrouve la ligne qu'il
          // cherche (qui ? quoi ? quand ?) sans lire la notification en entier,
          // souvent d'un coup d'œil entre deux voitures. Un seul par ligne,
          // toujours le même sens — s'ils changent d'une notification à l'autre,
          // ils ne sont plus qu'une décoration.
          title: '🚗 Nouvelle réservation',
          body: [
            `👤 ${bookingData.client_name}`,
            // Le montant sur la MÊME ligne que la prestation, et pas sur une
            // quatrième : au repos, un iPhone ne montre que les deux premières
            // lignes du corps. C'est le prix réellement encaissé — options,
            // véhicules et frais de déplacement compris (`booked_price` est
            // calculé par le serveur), moins la remise d'un créneau groupé.
            `✨ ${nomPrestations} · ${formatPrice(finalDisplayPrice(booked_price, is_smart_slot ?? false, smart_discount ?? 0))}`,
            `📅 ${quand.toLocaleDateString('fr-FR', { timeZone: fuseau, weekday: 'long', day: 'numeric', month: 'long' })} à ${formatHeure(quand, fuseau)}`,
          ].join('\n'),
          // Directement SUR la fiche, pas sur le mois en cours : le laveur qui
          // touche la notification veut voir ce rendez-vous-là, pas le chercher
          // dans une grille entre deux voitures.
          url: `/dashboard/calendrier?rdv=${id}`,
          tag: `booking-${id}`,
          bookingId: id,
        }).catch(err => logger.error('bookings.push.failed', { bookingId: id }, err))
      )

      await Promise.all(emailJobs)
    }
  }
  const attribuer = async () => {
    // ── Attribution publicitaire ────────────────────────────────────────────
    // Posée à part, et après coup. Un échec ici ne doit RIEN casser : le client
    // a réservé, c'est ce qui compte. On perd une ligne de statistique, pas un
    // rendez-vous — et c'est le bon sens de l'erreur.
    if (utm_campaign) {
      let { error: errAttribution } = await admin
        .from('bookings')
        .update({ utm_campaign, ...(utm_content ? { utm_content } : {}) })
        .eq('id', id)

      // Colonne `utm_content` absente (migration 008 non exécutée) : on réécrit
      // la campagne seule. Sans ce repli, un déploiement en avance sur la
      // migration perdrait l'attribution ENTIÈRE de la réservation — donc son
      // chiffre d'affaires dans le bilan — pour une colonne de précision.
      if (errAttribution && utm_content) {
        const seconde = await admin.from('bookings').update({ utm_campaign }).eq('id', id)
        errAttribution = seconde.error
      }

      if (errAttribution) {
        logger.warn('bookings.attribution.write_failed',
          { bookingId: id, washerId: bookingData.washer_id }, errAttribution)
      }
    }
  }
  await apresReponse('bookings.prevenir.failed', prevenir)
  if (meta_accord && !isOwner && washer && !estReservationDeTest(bookingData.client_name)) {
    await apresReponse('meta.conversions.failed', () => signalerReservation(admin, bookingData.washer_id, {
      accord: meta_accord, email: bookingData.client_email, telephone: bookingData.client_phone, montant: booked_price,
      page: `${SITE_URL_FALLBACK}/book/${washer.slug}`, ip, navigateur: req.headers.get('user-agent'),
    }))
  }
  if (utm_campaign) await apresReponse('bookings.attribution.failed', attribuer)
  // Jamais une réservation masquée (quota dépassé) : l'outil relié en donnerait le nom et le téléphone.
  if (!auDelaDuQuota && !estReservationDeTest(bookingData.client_name)) {
    await apresReponse('bookings.outil.failed', () => prevenirOutil(admin, bookingData.washer_id, 'reservation.creee', {
      id, debut: bookingData.scheduled_at, prix: finalDisplayPrice(booked_price, is_smart_slot ?? false, smart_discount ?? 0), adresse: bookingData.address,
      prestation: service ? nomsPrestations({ services: service, vehicles_detail, selected_addons }).join(' + ') : '',
      nom: bookingData.client_name, telephone: bookingData.client_phone, email: bookingData.client_email,
    }))
  }
  if (!isOwner) await apresReponse('bookings.demandes.failed', () => supprimerDemandesDuClient(admin, bookingData.washer_id, bookingData.client_phone, bookingData.client_email))

  logger.info('bookings.created', { bookingId: id, washerId: bookingData.washer_id, bookedPrice: booked_price })
  // Le montant RETENU par le serveur, renvoyé au client. Il en a besoin pour
  // signaler la conversion au Pixel Meta du laveur : le prix envoyé par le
  // formulaire est délibérément ignoré à l'enregistrement (voir plus haut), et
  // remonter à Meta un montant que WashBoard n'a pas retenu fausserait
  // l'optimisation de toutes les campagnes du laveur.
  //
  // Le jeton du PDF va au client, jamais au laveur — pas même pour un
  // rendez-vous qu'il saisit lui-même : celui-là n'est jamais verrouillé, et
  // c'est précisément ce jeton qui ouvre le PDF d'une réservation verrouillée.
  const jeton = isOwner ? null : genererJetonReservation(id)
  const etatApres = fidelite
    ? etatCarte([...fidelite.reservations, { status: 'pending', fidelite_remise: fidelite.remise }], fidelite.carte.ajustement, fidelite.reglages.tampons, fidelite.reglages.tampon_par_vehicule)
    : null
  return Response.json({
    data: {
      id, booked_price, jeton,
      ...(remise_laveur > 0 ? { remise_laveur } : {}),
      // L'agenda du laveur ajoute le rendez-vous sans le relire : options telles qu'enregistrées (identifiants compris).
      ...(isOwner ? { selected_addons: selected_addons ?? [], vehicles_detail: vehicles_detail ?? null } : {}),
      // La carte APRÈS cette réservation : la récompense utilisée n'est plus disponible.
      ...(fidelite && etatApres ? { fidelite: { jeton: fidelite.carte.jeton, remise: fidelite.remise, etat: etatApres, phrase: phraseCarte(etatApres, fidelite.reglages, tCarte), carte: fidelite.apparence, gain: tamponsPour({ vehicle_count: count }, fidelite.reglages.tampon_par_vehicule) } } : {}),
      ...(acompte ? { acompte: { montant: acompte.montant, liens: liensDePaiement(acompte.reglages.liens, acompte.montant), virement: virementPour(acompte.reglages, id), wero: weroPour(acompte.reglages), echeance: acompte.echeance, conditions: conditionsAcompte(acompte.reglages) } } : {}),
    },
  }, { status: 201 })
})

async function supprimerDemandesDuClient(admin: ReturnType<typeof createAdminClient>, washerId: string, telephone?: string | null, email?: string | null) {
  const filtres = [
    telephone ? `client_phone.eq.${telephone}` : null,
    email && emailSurPourFiltre(String(email)) ? `client_email.eq.${String(email).toLowerCase()}` : null,
  ].filter(Boolean).join(',')
  if (!filtres) return
  try {
    // Les « ne plus relancer » restent : c'est une consigne du laveur, pas une demande à traiter.
    await admin.from('demandes_abandonnees').delete().eq('washer_id', washerId).neq('statut', 'ignoree').or(filtres)
  } catch (e) {
    logger.warn('bookings.demandes.nettoyage_impossible', { washerId }, e)
  }
}
