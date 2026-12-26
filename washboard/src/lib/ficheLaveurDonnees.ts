import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { isSupportMember } from '@/lib/supportAccess'
import { COMPTES_INTERNES_EXCLUS_DIFFUSION } from '@/lib/plan'
import { logger } from '@/lib/logger'
import { estExpediteurApprouve } from '@/lib/expediteurs'
import { visitesParLaveur, type DonneesLaveur, type LigneVisites, type VisitesAgregees, type WasherFiche } from '@/lib/ficheLaveur'
import { relanceDue, tableAbsente, type Appel } from '@/lib/suiviAppels'
import { statutFilleul, type CompteParrainage } from '@/lib/parrainage'
import { construireArbre, type LigneParrainage } from '@/lib/arbreParrainage'

// Lectures de l'espace équipe (fiches laveurs). Service-role : l'équipe voit
// tous les comptes, ce que la RLS refuse — d'où la garde `exigerEquipe` en
// tête de chaque page, AVANT toute lecture.

type Admin = ReturnType<typeof createAdminClient>

/** Session de l'équipe, sinon redirection — muette, comme la page Support :
 *  un laveur qui devinerait l'adresse ne doit pas savoir qu'elle existe. */
export async function exigerEquipe() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  if (!isSupportMember(user.id, process.env.SUPPORT_ADMIN_USER_IDS)) {
    logger.warn('equipe.page.denied', { userId: user.id })
    redirect('/dashboard')
  }
  // Fiche laveur du compte de l'équipe, pour la coque du tableau de bord
  // (lecture directe : voir le commentaire de la page Support).
  const { data: washer } = await supabase.from('washers').select('*').eq('user_id', user.id).maybeSingle()
  return { user, washer }
}

const COLONNES_WASHER = 'id, user_id, name, slug, phone, created_at, plan, grandfathered, subscription_status, trial_ends_at, subscription_ends_at, pro_offert_jusqu_au, cancels_at, zone_config, base_address, logo_url, google_review_url, website_url, sms_sender, sms_sender_statut, pwa_installee_le, derniere_connexion_le, onboarding_complete_at, acquisition_source, profil_activite, facture_nom_legal, telephone_verifie_le, is_preview'

/** Lit toutes les pages d'une requête : PostgREST plafonne à 1 000 lignes,
 *  et les visites de tous les laveurs dépassent vite ce plafond. */
async function toutLire<T>(requete: (de: number, a: number) => PromiseLike<{ data: T[] | null; error: unknown }>, table: string): Promise<T[]> {
  const lire = async (de: number): Promise<T[]> => {
    const { data, error } = await requete(de, de + 999)
    if (error) {
      // Une fiche incomplète affichée comme « 0 réservation » mentirait :
      // on remonte l'erreur pour que la page échoue franchement.
      logger.error('equipe.fiche.read_failed', { table }, error)
      throw error
    }
    return data ?? []
  }
  // Première page seule : la plupart des tables tiennent dedans. Si elle est pleine, les
  // suivantes partent par lots en parallèle (les visites dépassent 13 000 lignes : lues une
  // page après l'autre, l'ouverture de l'espace Équipe prenait plus de 6 secondes).
  const lignes: T[] = await lire(0)
  if (lignes.length < 1000) return lignes
  for (let debut = 1000; ; debut += PAGES_EN_PARALLELE * 1000) {
    const lot = await Promise.all(Array.from({ length: PAGES_EN_PARALLELE }, (_, i) => lire(debut + i * 1000)))
    for (const page of lot) lignes.push(...page)
    if (lot[lot.length - 1].length < 1000) return lignes
  }
}

const PAGES_EN_PARALLELE = 8

/** Les visites de tous ces laveurs, comptées par la base (fonction SQL `equipe_visites`) : une
 *  centaine de lignes au lieu de plusieurs milliers. `null` tant que la fonction n'existe pas
 *  encore en base — l'appelant lit alors les visites une à une, plus lentement mais pareil. */
async function lireVisitesAgregees(admin: Admin, ids: string[], depuis: string): Promise<Map<string, VisitesAgregees> | null> {
  const lignes: LigneVisites[] = []
  for (let de = 0; ; de += 1000) {
    const { data, error } = await admin.rpc('equipe_visites', { p_ids: ids, p_depuis: depuis }).range(de, de + 999)
    if (error) {
      if (error.code === 'PGRST202' || error.code === '42883') {
        logger.warn('equipe.visites.fonction_absente', {})
        return null
      }
      logger.error('equipe.fiche.read_failed', { table: 'equipe_visites' }, error)
      throw error
    }
    const page = (data ?? []) as LigneVisites[]
    lignes.push(...page)
    if (page.length < 1000) return visitesParLaveur(lignes)
  }
}

async function lireLiees(admin: Admin, ids: string[], depuis: string | null, compteesParLaBase = false) {
  const lireBrutes = () => toutLire<DonneesLaveur['evenements'][number] & { washer_id: string }>((de, a) => {
    let q = admin.from('booking_funnel_events').select('washer_id, session_id, step, referrer_host, created_at').in('washer_id', ids)
    if (depuis) q = q.gte('created_at', depuis)
    return q.order('created_at').range(de, a)
  }, 'booking_funnel_events')
  const brutes = compteesParLaBase && depuis ? null : lireBrutes()
  const [visites, prestations, horaires, reservations, abonnements] = await Promise.all([
    compteesParLaBase && depuis ? lireVisitesAgregees(admin, ids, depuis) : Promise.resolve(null),
    toutLire<{ washer_id: string; name: string; price: number | null; en_veille: boolean | null }>((de, a) =>
      admin.from('services').select('washer_id, name, price, en_veille').in('washer_id', ids).order('created_at').range(de, a), 'services'),
    toutLire<{ washer_id: string; day_of_week: number }>((de, a) =>
      admin.from('availabilities').select('washer_id, day_of_week').in('washer_id', ids).range(de, a), 'availabilities'),
    toutLire<DonneesLaveur['reservations'][number] & { washer_id: string }>((de, a) =>
      admin.from('bookings').select((ids.length === 1 ? 'washer_id, status, created_at, scheduled_at, booked_price, saisie_par_laveur, review_sms_sent_at, annulee_par, client_name, client_email' : 'washer_id, status, created_at, scheduled_at, booked_price, saisie_par_laveur, review_sms_sent_at, annulee_par') as 'washer_id, status, created_at, scheduled_at, booked_price, saisie_par_laveur, review_sms_sent_at, annulee_par, client_name, client_email').in('washer_id', ids).range(de, a), 'bookings'),
    toutLire<{ washer_id: string }>((de, a) =>
      admin.from('push_subscriptions').select('washer_id').in('washer_id', ids).range(de, a), 'push_subscriptions'),
  ])
  const evenements = brutes ? await brutes : visites ? [] : await lireBrutes()
  return { prestations, horaires, reservations, evenements, abonnements, visites }
}

function assembler(w: WasherFiche, liees: Awaited<ReturnType<typeof lireLiees>>, utilisateur: { email?: string | null; last_sign_in_at?: string | null } | undefined): DonneesLaveur {
  const de = <T extends { washer_id: string }>(l: T[]) => l.filter(x => x.washer_id === w.id)
  return {
    washer: w,
    email: utilisateur?.email ?? null,
    derniereConnexionAuth: utilisateur?.last_sign_in_at ?? null,
    prestations: de(liees.prestations),
    joursOuverts: de(liees.horaires).map(h => h.day_of_week),
    reservations: de(liees.reservations),
    evenements: de(liees.evenements),
    ...(liees.visites ? { visitesAgregees: liees.visites.get(w.id) ?? { total: 0, parEtape: {}, parHote: [] } } : {}),
    appareilsNotifies: de(liees.abonnements).length,
  }
}

/** Tout ce qu'il faut pour la fiche d'un laveur ; `null` s'il n'existe pas. */
export async function chargerFicheLaveur(washerId: string): Promise<DonneesLaveur | null> {
  const admin = createAdminClient()
  const { data: w, error } = await admin.from('washers').select(COLONNES_WASHER).eq('id', washerId).maybeSingle()
  if (error) {
    logger.error('equipe.fiche.washer_read_failed', { washerId }, error)
    throw error
  }
  if (!w) return null
  const washer = w as unknown as WasherFiche
  const [liees, utilisateur] = await Promise.all([
    lireLiees(admin, [washer.id], null),
    washer.user_id ? admin.auth.admin.getUserById(washer.user_id).then(r => r.data.user ?? undefined) : undefined,
  ])
  return assembler(washer, liees, utilisateur)
}

/** Tous les laveurs, pour la liste. Les visites ne sont lues que sur 30 jours :
 *  c'est tout ce que la liste affiche, et c'est de loin la table la plus lourde. */
export async function chargerTousLesLaveurs(): Promise<DonneesLaveur[]> {
  const admin = createAdminClient()
  const washers = await toutLire<WasherFiche>((de, a) =>
    admin.from('washers').select(COLONNES_WASHER).order('created_at', { ascending: false }).range(de, a) as unknown as PromiseLike<{ data: WasherFiche[] | null; error: unknown }>, 'washers')
  const reels = washers.filter(w => !w.is_preview)
  if (!reels.length) return []
  const depuis = new Date(Date.now() - 30 * 864e5).toISOString()

  const utilisateurs = new Map<string, { email?: string | null; last_sign_in_at?: string | null }>()
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 })
    if (error) {
      logger.error('equipe.liste.users_read_failed', {}, error)
      throw error
    }
    for (const u of data.users) utilisateurs.set(u.id, u)
    if (data.users.length < 200) break
  }

  const liees = await lireLiees(admin, reels.map(w => w.id), depuis, true)
  return reels.map(w => assembler(w, liees, w.user_id ? utilisateurs.get(w.user_id) : undefined))
}

/** Qui suit quel laveur (washer_id → prénom). `actif` est faux tant que la table
 *  `suivi_laveurs` n'existe pas : l'affiliation ne s'affiche alors pas. */
export async function chargerResponsables(washerIds?: string[]): Promise<{ parLaveur: Record<string, string>; actif: boolean }> {
  const admin = createAdminClient()
  let q = admin.from('suivi_laveurs').select('washer_id, responsable')
  if (washerIds) q = q.in('washer_id', washerIds)
  const { data, error } = await q.limit(5000)
  if (error) {
    if (tableAbsente(error)) return { parLaveur: {}, actif: false }
    logger.error('equipe.responsables.read_failed', {}, error)
    throw error
  }
  const parLaveur: Record<string, string> = {}
  for (const l of data ?? []) if (l.responsable) parLaveur[l.washer_id] = l.responsable
  return { parLaveur, actif: true }
}

/** Appels de l'équipe, du plus récent au plus ancien. `actif` est faux tant que
 *  la table `suivi_appels` n'existe pas : la fiche s'affiche alors sans suivi. */
export async function chargerAppels(washerIds?: string[]): Promise<{ appels: Appel[]; actif: boolean }> {
  const admin = createAdminClient()
  let q = admin.from('suivi_appels').select('id, washer_id, appele_le, resultat, notes, prochaine_action, relancer_le').order('appele_le', { ascending: false })
  if (washerIds) q = q.in('washer_id', washerIds)
  const { data, error } = await q.limit(5000)
  if (error) {
    if (tableAbsente(error)) return { appels: [], actif: false }
    logger.error('equipe.appels.read_failed', {}, error)
    throw error
  }
  return { appels: (data ?? []) as Appel[], actif: true }
}

// Comptes de test écartés des chiffres, comme de la liste.
const INTERNES = `(${COMPTES_INTERNES_EXCLUS_DIFFUSION.join(',')})`

/** Les chiffres de l'accueil de l'espace équipe. */
export async function chargerResumeEquipe(now: Date = new Date()) {
  const admin = createAdminClient()
  const semaine = new Date(now.getTime() - 7 * 864e5).toISOString()
  const [nouveaux, total, expediteurs, appels] = await Promise.all([
    admin.from('washers').select('id', { count: 'exact', head: true }).not('is_preview', 'is', true).not('slug', 'in', INTERNES).gte('created_at', semaine),
    admin.from('washers').select('id', { count: 'exact', head: true }).not('is_preview', 'is', true).not('slug', 'in', INTERNES),
    // Lignes, pas un simple compte : un nom de la liste validée chez Brevo
    // (`EXPEDITEURS_APPROUVES`) est approuvé même si la fiche est restée « en attente »
    // — l'écran Expéditeurs l'affiche approuvé, le compteur doit dire pareil.
    admin.from('washers').select('sms_sender').eq('sms_sender_statut', 'en_attente'),
    chargerAppels(),
  ])
  for (const [quoi, r] of [['nouveaux', nouveaux], ['total', total], ['expediteurs', expediteurs]] as const) {
    if (r.error) logger.error('equipe.resume.read_failed', { quoi }, r.error)
  }
  const parLaveur = new Map<string, Appel[]>()
  for (const a of appels.appels) parLaveur.set(a.washer_id, [...(parLaveur.get(a.washer_id) ?? []), a])
  const aRelancer = [...parLaveur.values()].filter(l => relanceDue(l, now)).length
  return {
    nouveaux: nouveaux.count ?? null,
    total: total.count ?? null,
    expediteursEnAttente: expediteurs.error ? null : (expediteurs.data ?? []).filter(e => !e.sms_sender || !estExpediteurApprouve(e.sms_sender)).length,
    aRelancer: appels.actif ? aRelancer : null,
  }
}

export type ParrainageFiche = {
  parrain: { id: string; nom: string } | null
  filleuls: number
  clients: number
  recompenseDonnee: boolean
  /** Total choisi en argent à la place d'un mois offert, versé à la main par l'équipe. */
  argentEuros: number
  /** Mois gagnés par ce parrain alors que son abonnement n'a pas de date de fin : à reporter à la main. */
  aReporterALaMain: number
}

/** Parrainage vu depuis la fiche : son parrain, et ce que lui a rapporté. `null` si illisible. */
export async function chargerParrainageFiche(washerId: string): Promise<ParrainageFiche | null> {
  const admin = createAdminClient()
  const [enHaut, enBas] = await Promise.all([
    admin.from('parrainages').select('recompense_le, parrain:washers!parrainages_parrain_id_fkey(id, name)').eq('filleul_id', washerId).maybeSingle(),
    admin.from('parrainages').select('recompense_forme, recompense_detail, filleul:washers!parrainages_filleul_id_fkey(subscription_status, trial_ends_at)').eq('parrain_id', washerId),
  ])
  if (enHaut.error || enBas.error) {
    logger.warn('equipe.fiche.parrainage_read_failed', { washerId }, enHaut.error ?? enBas.error)
    return null
  }
  const un = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? v[0] ?? null : v ?? null)
  const parrain = un(enHaut.data?.parrain as { id: string; name: string } | { id: string; name: string }[] | null)
  const filleuls = (enBas.data ?? []).map(l => un(l.filleul as CompteParrainage | CompteParrainage[] | null)).filter((f): f is CompteParrainage => !!f)
  return {
    parrain: parrain ? { id: parrain.id, nom: parrain.name } : null,
    filleuls: filleuls.length,
    clients: filleuls.filter(f => statutFilleul(f) === 'client').length,
    recompenseDonnee: !!enHaut.data?.recompense_le,
    argentEuros: (enBas.data ?? []).reduce((n, l) => n + (Number((l.recompense_detail as { argent?: unknown } | null)?.argent) || 0), 0),
    aReporterALaMain: (enBas.data ?? []).filter(l => l.recompense_forme === 'abonnement_a_la_main').length,
  }
}

/** Toutes les lignes de parrainage, assemblées en arbre avec les signaux. `null` si illisible. */
export async function chargerArbreParrainages(now: Date = new Date()) {
  const admin = createAdminClient()
  const colonnesLaveur = 'id, name, plan, grandfathered, subscription_status, trial_ends_at, pro_offert_jusqu_au, cgv_acceptees_ip, facture_siret'
  const { data, error } = await admin
    .from('parrainages')
    .select(`id, cree_le, ip_inscription, recompense_le, recompense_forme, signal_ok_le,
      parrain:washers!parrainages_parrain_id_fkey(${colonnesLaveur}),
      filleul:washers!parrainages_filleul_id_fkey(${colonnesLaveur})`)
    .order('cree_le', { ascending: true })
  if (error) {
    logger.error('support.parrainages.lecture', {}, error)
    return null
  }
  return construireArbre((data ?? []) as unknown as LigneParrainage[], now)
}

/** Demandes non terminées d'un laveur (table `demandes_abandonnees`) : des visiteurs allés jusqu'aux coordonnées sur sa
 *  page de réservation sans réserver. Celles qui ont fini par réserver sont retirées de la table, et le cron de purge
 *  garde 30 jours : le compte porte donc sur les 30 derniers jours. `null` si la lecture échoue (rien d'affiché). */
export type DemandesNonTerminees = { total: number; aRappeler: number; contactees: number; ignorees: number }

export async function chargerDemandesNonTerminees(washerId: string): Promise<DemandesNonTerminees | null> {
  const { data, error } = await createAdminClient()
    .from('demandes_abandonnees').select('statut').eq('washer_id', washerId).limit(5000)
  if (error) {
    logger.warn('equipe.fiche.demandes_non_terminees_failed', { washerId }, error)
    return null
  }
  const statuts = (data ?? []).map(l => l.statut as string)
  const n = (s: string) => statuts.filter(x => x === s).length
  return { total: statuts.length, aRappeler: n('en_cours'), contactees: n('contactee'), ignorees: n('ignoree') }
}
