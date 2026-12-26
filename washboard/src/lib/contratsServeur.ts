import { randomUUID } from 'crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import { hasFeature, SITE_URL_FALLBACK, type AbonnementInfo } from '@/lib/plan'
import { migrationEnAttente } from '@/lib/migrationEnAttente'
import { logger } from '@/lib/logger'
import { notifierLaveur } from '@/lib/push'
import { fuseauDuLaveur } from '@/lib/fuseaux'
import { dateStrParis, saisieDe } from '@/lib/dateUtils'
import { formatPhone } from '@/lib/phone'
import { libellePrestations } from '@/lib/detailRendezVous'
import { verifierCreneau } from '@/lib/creneauServeur'
import { createCalendarEvent, deleteCalendarEvent, patchCalendarEvent } from '@/lib/google-calendar'
import { evenementApresAnnulation, evenementApresDeplacement } from '@/lib/agendaEmploye'
import { estSupplement } from '@/lib/supplement'
import { mentionFranchiseTva, mentionRetardPaiement, nomLegalAffiche, paysFacturation, type InfosFacturation } from '@/lib/facture'
import { verdictAnnulation } from '@/lib/annulationClient'
import { lienContrat } from '@/lib/bookingToken'
import type { ServiceAddon } from '@/types'
import {
  HORIZON_JOURS, RYTHMES, composerPapier, contratsOuverts, dureesProposees, euros, finDuContrat, lireModele, manqueAuModele, moisDeForfait, passages, prixAbonnement, prixDuPassage,
  type ContratListe, type GenreContrat, type ModeleContrat, type OffreAbonnement, type Papier, type Rythme, type StatutContrat,
} from '@/lib/contrats'

// Contrats : lectures et écritures. Tout passe par la clé serveur : les tables ne sont ouvertes ni au visiteur ni au navigateur du laveur.

export type LaveurContrat = AbonnementInfo & InfosFacturation & {
  id: string; user_id: string; name: string; phone?: string | null; slug?: string | null; account_status?: string | null
  logo_url?: string | null; brand_color?: string | null
  google_refresh_token?: string | null; team_size?: number | null; reservation_jour_meme?: boolean | null
}

/** Ce que chaque lavage du contrat recopie dans l'agenda ; le prix et la date se calculent passage par passage. */
export type GabaritRendezVous = {
  service_id: string | null
  vehicle_count: number
  vehicles_detail: unknown
  selected_addons: ServiceAddon[]
  travel_fee: number
  remise_laveur: number
  company_name: string | null
  siret: string | null
  billing_address: string | null
  is_professional: boolean
}

export type Contrat = {
  id: string; washer_id: string; genre: GenreContrat; statut: StatutContrat
  nom: string; entreprise: string | null; email: string; telephone: string; adresse: string
  prestation: string; rythme: Rythme; prix: number; forfait: boolean; duree_minutes: number
  premier_le: string; fin_le: string | null; rendez_vous: GabaritRendezVous; papier: Papier
  signature: string | null; signe_nom: string | null; signe_le: string | null
  booking_origine: string | null; genere_jusquau: string | null; a_placer: string[]
  arrete_le: string | null; arrete_par: string | null; created_at: string
}

export const contratsPermis = (w: AbonnementInfo) => contratsOuverts(w.slug) && hasFeature(w, 'contrats')

export async function lireModeles(admin: SupabaseClient, washerId: string): Promise<Record<GenreContrat, { modele: ModeleContrat; propose: boolean }>> {
  const { data, error } = await admin.from('modeles_contrat').select('genre, contenu, propose').eq('washer_id', washerId)
  if (error && !migrationEnAttente(error)) throw error
  const de = (genre: GenreContrat) => {
    const ligne = (data ?? []).find(l => l.genre === genre)
    return { modele: lireModele(genre, ligne?.contenu), propose: ligne?.propose === true }
  }
  return { particulier: de('particulier'), entreprise: de('entreprise') }
}

export async function chargerContrat(admin: SupabaseClient, id: string): Promise<{ contrat: Contrat; laveur: LaveurContrat; fuseau: string } | null> {
  const { data: contrat, error } = await admin.from('contrats').select('*').eq('id', id).maybeSingle()
  if (error) { logger.error('contrats.read_failed', { contratId: id }, error); return null }
  if (!contrat) return null
  const { data: laveur, error: errLaveur } = await admin.from('washers').select('*').eq('id', contrat.washer_id).maybeSingle()
  if (errLaveur) logger.error('contrats.laveur.read_failed', { contratId: id }, errLaveur)
  if (!laveur || (laveur.account_status && laveur.account_status !== 'active')) return null
  return { contrat: { ...contrat, prix: Number(contrat.prix), a_placer: contrat.a_placer ?? [] } as Contrat, laveur, fuseau: fuseauDuLaveur(laveur) }
}

/** Ce qu'on attend d'un contrat entre professionnels, tiré de ses réglages de facturation. Rien n'est supposé : un réglage vide
 *  n'écrit rien, et la phrase de retard ne sort que pour les pays dont on connaît le texte. */
function mentionsPro(w: LaveurContrat): Pick<Papier['vendeur'], 'nomLegal' | 'societe' | 'tva' | 'retard'> {
  const pays = paysFacturation(w), societe = w.facture_statut === 'societe'
  return {
    nomLegal: w.facture_nom_legal?.trim() ? nomLegalAffiche(w.facture_nom_legal, societe ? 'societe' : 'ei') : null,
    societe: (societe && [w.facture_forme_juridique?.trim(), w.facture_capital?.trim() && `capital ${w.facture_capital.trim()}`, w.facture_immatriculation?.trim()].filter(Boolean).join(', ')) || null,
    tva: w.facture_regime_tva === 'assujetti' ? 'Les prix sont toutes taxes comprises.' : w.facture_regime_tva === 'franchise' ? mentionFranchiseTva(pays) : null,
    retard: ['FR', 'DE', 'ES'].includes(pays) ? mentionRetardPaiement(pays) : null,
  }
}

export const vendeurDe = (w: LaveurContrat): Papier['vendeur'] => ({
  ...mentionsPro(w),
  nom: w.name,
  // Seulement l'adresse de facturation, qu'il a choisi de montrer : son adresse de départ est souvent son domicile.
  adresse: w.facture_adresse?.trim() || null,
  siret: w.facture_siret?.trim() || null,
  telephone: w.phone ? formatPhone(w.phone) : null,
  logoUrl: hasFeature(w, 'page_personnalisee') ? w.logo_url ?? null : null,
  couleur: /^#[0-9a-f]{6}$/i.test(w.brand_color ?? '') ? w.brand_color! : null,
})

export const dateEnLettres = (date: string) =>
  new Date(date.length === 10 ? `${date}T12:00:00Z` : date).toLocaleDateString('fr-FR', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

// ── Abonnement proposé après une réservation ──────────────────────────────

/** Une réservation vieille de plus d'un jour ne se transforme plus en abonnement par ce lien. */
const VALIDITE_OFFRE_MS = 24 * 3_600_000

export type PropositionAbonnement = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  booking: any
  laveur: LaveurContrat
  fuseau: string
  prestation: string
  dureeMinutes: number
  plein: number
  /** Options reprises à chaque lavage. */
  options: ServiceAddon[]
  offres: (OffreAbonnement & { remise: number })[]
}

/** L'abonnement que ce laveur propose au client de cette réservation, ou `null` s'il n'y a rien à proposer. */
export async function chargerProposition(admin: SupabaseClient, bookingId: string, maintenant: Date = new Date()): Promise<PropositionAbonnement | null> {
  const { data: booking, error } = await admin.from('bookings').select('*, services(name, price, duration_minutes)').eq('id', bookingId).maybeSingle()
  if (error) { logger.error('abonnement.booking.read_failed', { bookingId }, error); return null }
  if (!booking || !['pending', 'confirmed'].includes(booking.status) || booking.contrat_id || !booking.client_email?.trim()) return null
  if (booking.lieu === 'centre') return null
  if (new Date(booking.created_at).getTime() < maintenant.getTime() - VALIDITE_OFFRE_MS) return null
  const debut = new Date(booking.scheduled_at)
  if (debut.getTime() <= maintenant.getTime()) return null

  const { data: laveur } = await admin.from('washers').select('*').eq('id', booking.washer_id).maybeSingle()
  if (!laveur || !contratsPermis(laveur) || (laveur.account_status && laveur.account_status !== 'active')) return null
  const { modele, propose } = (await lireModeles(admin, laveur.id)).particulier
  if (!propose || manqueAuModele('particulier', modele)) return null

  const fuseau = fuseauDuLaveur(laveur)
  const premier = saisieDe(debut, fuseau).date
  const prestation = libellePrestations(booking)
  // Un supplément du laveur (voiture très sale) ne vaut que pour ce lavage-là.
  const ajouts = (booking.selected_addons ?? []) as ServiceAddon[]
  const supplements = ajouts.filter(estSupplement).reduce((s, a) => s + Number(a.price ?? 0), 0)
  const origine = { ...booking, booked_price: Number(booking.booked_price ?? booking.services?.price ?? 0) - supplements }
  const { plein } = prixAbonnement(origine, 0)
  if (plein <= 0) return null
  const offres = RYTHMES.filter(r => modele.rythmes[r].actif).map(rythme => {
    const { prix, remise } = prixAbonnement(origine, modele.rythmes[rythme].remise)
    const suivants = passages(booking.scheduled_at, rythme, { apres: premier, max: 3, fuseau })
    const feuille = (fin: string | null, entreprise: string | null = null) => composerPapier(modele, {
      genre: 'particulier', prestation, adresse: booking.address, rythme, prix, prixPlein: plein, forfait: false,
      premier: dateEnLettres(suivants[0].date), fin: fin && dateEnLettres(fin),
    }, vendeurDe(laveur), { nom: booking.client_name, entreprise, adresse: booking.address })
    return {
      rythme, prix, remise, dates: suivants.map(p => p.debut), papier: feuille(null),
      // La durée court depuis le premier lavage de l'abonnement, pas depuis la réservation d'origine.
      durees: dureesProposees(rythme).map(mois => {
        const fin = mois === null ? null : finDuContrat(suivants[0].date, mois)
        // Le nom saisi par le client arrive ensuite (papierPourPro) ; les articles, eux, n'en dépendent pas.
        return { mois, fin, articles: feuille(fin).articles, articlesPro: feuille(fin, 'pro').articles }
      }),
    }
  })
  const fin = booking.ends_at ? new Date(booking.ends_at).getTime() : debut.getTime() + Number(booking.services?.duration_minutes ?? 60) * 60_000
  return { booking, laveur, fuseau, prestation, dureeMinutes: Math.max(30, Math.round((fin - debut.getTime()) / 60_000)), plein, options: ajouts.filter(a => !estSupplement(a)), offres }
}

// ── Poser les lavages dans l'agenda ───────────────────────────────────────

const NON_ANNULE = '(cancelled)'

type Pose = { id: string; date: string; debut: string }

function donneesRendezVous(c: Contrat, id: string, debut: string, date: string, prix: number) {
  const g = c.rendez_vous
  return {
    id, washer_id: c.washer_id, service_id: g.service_id, vehicle_count: g.vehicle_count,
    client_name: c.nom, client_email: c.email, client_phone: c.telephone, address: c.adresse,
    scheduled_at: debut, ends_at: new Date(new Date(debut).getTime() + c.duree_minutes * 60_000).toISOString(),
    // Déjà d'accord des deux côtés : le lavage arrive confirmé, donc avec ses rappels.
    status: 'confirmed',
    notes: c.forfait && prix === 0 ? 'Compris dans le forfait du mois' : null,
    booked_price: prix, travel_fee: g.travel_fee, is_smart_slot: false, smart_discount: 0,
    is_professional: g.is_professional, company_name: g.company_name, siret: g.siret, billing_address: g.billing_address,
    vehicles_detail: g.vehicles_detail,
    selected_addons: c.forfait ? g.selected_addons.map(a => ({ ...a, price: prix })) : g.selected_addons,
    ...(g.remise_laveur > 0 ? { remise_laveur: g.remise_laveur } : {}),
    contrat_id: c.id, contrat_date: date,
  }
}

/** La fonction SQL peut remettre « en attente » une réservation neuve : on le redit. */
async function confirmer(admin: SupabaseClient, id: string) {
  const { error } = await admin.from('bookings').update({ status: 'confirmed' }).eq('id', id).eq('status', 'pending')
  if (error) logger.error('contrats.confirmer_failed', { bookingId: id }, error)
}

async function versGoogle(admin: SupabaseClient, c: Contrat, laveur: LaveurContrat, pose: Pose) {
  if (!laveur.google_refresh_token) return
  const eventId = await createCalendarEvent(laveur.google_refresh_token, {
    summary: `${c.prestation} — ${c.nom}`,
    description: [`Client : ${c.nom}`, c.telephone ? `Tél : ${c.telephone}` : '', 'Abonnement'].filter(Boolean).join('\n'),
    location: c.adresse, startIso: pose.debut, endIso: new Date(new Date(pose.debut).getTime() + c.duree_minutes * 60_000).toISOString(),
  }, laveur.id)
  if (!eventId) return
  const { error } = await admin.from('bookings').update({ google_calendar_event_id: eventId }).eq('id', pose.id)
  if (error) logger.error('contrats.google.write_failed', { bookingId: pose.id }, error)
}

/** Mois de forfait déjà portés par un lavage du contrat. */
async function moisPortes(admin: SupabaseClient, c: Contrat, premier: string): Promise<Set<number>> {
  if (!c.forfait) return new Set()
  const { data, error } = await admin.from('bookings').select('contrat_date, booked_price').eq('contrat_id', c.id).not('status', 'in', NON_ANNULE).gt('booked_price', 0)
  if (error) throw error
  return new Set((data ?? []).filter(b => b.contrat_date).map(b => moisDeForfait(premier, b.contrat_date as string)))
}

/** Pose les lavages des 60 prochains jours qui ne le sont pas encore. Rejouable sans doublon : `genere_jusquau` avance avec les
 *  dates traitées et la base refuse deux lavages du même contrat pour la même date. Une date impossible va dans `a_placer`. */
export async function poserPassages(admin: SupabaseClient, c: Contrat, laveur: LaveurContrat, fuseau: string, maintenant: Date = new Date()): Promise<{ poses: Pose[]; aPlacer: string[] }> {
  if (c.statut !== 'actif') return { poses: [], aPlacer: [] }
  const premier = saisieDe(new Date(c.premier_le), fuseau).date
  const horizon = dateStrParis(new Date(maintenant.getTime() + HORIZON_JOURS * 86_400_000), fuseau)
  const jusqua = c.fin_le && c.fin_le < horizon ? c.fin_le : horizon
  const liste = passages(c.premier_le, c.rythme, { apres: c.genere_jusquau, jusqua, fuseau }).filter(p => new Date(p.debut).getTime() > maintenant.getTime())
  if (liste.length === 0) return { poses: [], aPlacer: [] }
  const portes = await moisPortes(admin, c, premier)

  const poses: Pose[] = []
  const aPlacer: string[] = []
  let traite: string | null = null
  for (const p of liste) {
    const verdict = await verifierCreneau(admin, { washer: laveur, debut: p.debut, dureeMinutes: c.duree_minutes, fuseau, choisiParLaveur: c.genre === 'entreprise' })
    if (!verdict.ok) {
      // Base illisible : on s'arrête là, la date sera reprise au prochain passage.
      if (verdict.statut === 503) break
      aPlacer.push(p.date); traite = p.date
      continue
    }
    const id = randomUUID()
    const prix = prixDuPassage(c, premier, p.date, portes)
    const { error } = await admin.rpc('create_booking_atomic', { p_booking: donneesRendezVous(c, id, p.debut, p.date, prix), p_capacity: verdict.capacite })
    if (error?.message?.includes('SLOT_TAKEN')) aPlacer.push(p.date)
    else if (error && error.code !== '23505') { logger.error('contrats.pose_failed', { contratId: c.id, date: p.date }, error); break }
    else if (!error) {
      await confirmer(admin, id)
      poses.push({ id, date: p.date, debut: p.debut })
      if (prix > 0) portes.add(moisDeForfait(premier, p.date))
    }
    traite = p.date
  }

  if (traite) {
    const { error } = await admin.from('contrats')
      .update({ genere_jusquau: traite, a_placer: [...new Set([...c.a_placer, ...aPlacer])].sort(), updated_at: maintenant.toISOString() }).eq('id', c.id)
    if (error) logger.error('contrats.curseur_failed', { contratId: c.id }, error)
  }
  for (const pose of poses) await versGoogle(admin, c, laveur, pose)
  return { poses, aPlacer }
}

/** Le laveur choisit lui-même le créneau d'une date restée à placer : il a le droit de forcer, comme dans son agenda. */
export async function placerDate(admin: SupabaseClient, c: Contrat, laveur: LaveurContrat, fuseau: string, date: string, debut: string): Promise<boolean> {
  const premier = saisieDe(new Date(c.premier_le), fuseau).date
  const id = randomUUID()
  const prix = prixDuPassage(c, premier, date, await moisPortes(admin, c, premier))
  const { error } = await admin.rpc('create_booking_atomic', { p_booking: donneesRendezVous(c, id, debut, date, prix), p_capacity: null })
  if (error && error.code !== '23505') { logger.error('contrats.placer_failed', { contratId: c.id, date }, error); return false }
  await retirerDate(admin, c, date)
  if (!error) {
    await confirmer(admin, id)
    await versGoogle(admin, c, laveur, { id, date, debut })
  }
  return true
}

export async function retirerDate(admin: SupabaseClient, c: Contrat, date: string): Promise<boolean> {
  const { error } = await admin.from('contrats').update({ a_placer: c.a_placer.filter(d => d !== date), updated_at: new Date().toISOString() }).eq('id', c.id)
  if (error) logger.error('contrats.a_placer_failed', { contratId: c.id }, error)
  return !error
}

// ── Lavages à venir, sauter, arrêter ──────────────────────────────────────

export type LavageAVenir = {
  id: string; scheduled_at: string; ends_at: string | null; status: string; booked_price: number | null
  google_calendar_event_id: string | null; contrat_date: string | null; assigned_member_id: string | null
}

export async function lavagesAVenir(admin: SupabaseClient, contratId: string, maintenant: Date = new Date()): Promise<LavageAVenir[]> {
  const { data, error } = await admin.from('bookings')
    .select('id, scheduled_at, ends_at, status, booked_price, google_calendar_event_id, contrat_date, assigned_member_id')
    .eq('contrat_id', contratId).in('status', ['pending', 'confirmed']).gt('scheduled_at', maintenant.toISOString()).order('scheduled_at')
  if (error) throw error
  return (data ?? []) as LavageAVenir[]
}

async function annulerLavage(admin: SupabaseClient, laveur: LaveurContrat, b: LavageAVenir, par: 'client' | 'laveur'): Promise<boolean> {
  const { data, error } = await admin.from('bookings').update({ status: 'cancelled', annulee_par: par }).eq('id', b.id).in('status', ['pending', 'confirmed']).select('id')
  if (error) throw error
  if (!data?.length) return false
  await evenementApresAnnulation(admin, laveur.id, b.id)
  if (b.google_calendar_event_id && laveur.google_refresh_token) {
    await deleteCalendarEvent(laveur.google_refresh_token, b.google_calendar_event_id).catch(e => logger.error('contrats.google.delete_failed', { bookingId: b.id }, e))
  }
  return true
}

/** Le client saute un lavage. Au forfait, le montant du mois passe au lavage suivant du même mois : il reste dû. */
export async function sauterLavage(admin: SupabaseClient, c: Contrat, laveur: LaveurContrat, fuseau: string, b: LavageAVenir): Promise<boolean> {
  if (!await annulerLavage(admin, laveur, b, 'client')) return false
  if (c.forfait && Number(b.booked_price) > 0 && b.contrat_date) {
    const premier = saisieDe(new Date(c.premier_le), fuseau).date
    const mois = moisDeForfait(premier, b.contrat_date)
    const suivant = (await lavagesAVenir(admin, c.id)).find(x => x.contrat_date && moisDeForfait(premier, x.contrat_date) === mois)
    if (suivant) {
      const { error } = await admin.from('bookings')
        .update({ booked_price: c.prix, notes: null, selected_addons: c.rendez_vous.selected_addons.map(a => ({ ...a, price: c.prix })) }).eq('id', suivant.id)
      if (error) logger.error('contrats.forfait_report_failed', { contratId: c.id, bookingId: suivant.id }, error)
    }
  }
  return true
}

/** Le client déplace un lavage sur un créneau libre. Rend la phrase à montrer si c'est impossible, `null` si c'est fait. */
export async function deplacerLavage(admin: SupabaseClient, c: Contrat, laveur: LaveurContrat, fuseau: string, b: LavageAVenir, debut: string): Promise<string | null> {
  const verdict = await verifierCreneau(admin, { washer: laveur, debut, dureeMinutes: c.duree_minutes, fuseau })
  if (!verdict.ok) return verdict.erreur
  const fin = new Date(new Date(debut).getTime() + c.duree_minutes * 60_000).toISOString()
  const { data: autres, error: errAutres } = await admin.from('bookings').select('id')
    .eq('washer_id', laveur.id).neq('id', b.id).in('status', ['pending', 'confirmed']).lt('scheduled_at', fin).gt('ends_at', debut)
  if (errAutres) throw errAutres
  if ((autres ?? []).length >= verdict.capacite) return 'Ce créneau vient d\'être réservé. Merci de choisir un autre horaire.'
  const { data, error } = await admin.from('bookings').update({ scheduled_at: debut, ends_at: fin }).eq('id', b.id).in('status', ['pending', 'confirmed']).select('id')
  if (error) throw error
  if (!data?.length) return 'Ce lavage n’est plus modifiable.'
  await evenementApresDeplacement(admin, laveur.id, b.id, debut, fin)
  if (b.google_calendar_event_id && laveur.google_refresh_token) await patchCalendarEvent(laveur.google_refresh_token, b.google_calendar_event_id, { startIso: debut, endIso: fin })
  return null
}

/** Arrête le contrat et annule ses lavages à venir. Le client garde celui des 24 prochaines heures (même règle qu'une annulation) ;
 *  la réservation d'origine, prise avant l'abonnement, n'est jamais touchée. Rend les lavages gardés, ou `null` si déjà arrêté. */
export async function arreterContrat(admin: SupabaseClient, c: Contrat, laveur: LaveurContrat, par: 'client' | 'laveur', maintenant: Date = new Date()): Promise<LavageAVenir[] | null> {
  const { data, error } = await admin.from('contrats')
    .update({ statut: 'arrete', arrete_le: maintenant.toISOString(), arrete_par: par, a_placer: [], updated_at: maintenant.toISOString() })
    .eq('id', c.id).eq('statut', 'actif').select('id')
  if (error) throw error
  if (!data?.length) return null
  const gardes: LavageAVenir[] = []
  for (const b of await lavagesAVenir(admin, c.id, maintenant)) {
    if (b.id === c.booking_origine) continue
    if (par === 'client' && !verdictAnnulation(b, maintenant).ok) { gardes.push(b); continue }
    await annulerLavage(admin, laveur, b, par)
  }
  logger.info('contrats.arrete', { contratId: c.id, washerId: laveur.id, par })
  return gardes
}

// ── Liste du laveur ───────────────────────────────────────────────────────

export async function listerContrats(admin: SupabaseClient, washerId: string): Promise<ContratListe[]> {
  const { data, error } = await admin.from('contrats')
    .select('id, genre, statut, nom, entreprise, email, telephone, prestation, rythme, prix, forfait, premier_le, fin_le, signe_le, arrete_le, created_at, a_placer, importe:papier->importe')
    .eq('washer_id', washerId).order('created_at', { ascending: false }).limit(500)
  if (error) {
    if (migrationEnAttente(error)) return []
    throw error
  }
  const actifs = (data ?? []).filter(c => c.statut === 'actif').map(c => c.id as string)
  const prochains = new Map<string, string>()
  if (actifs.length > 0) {
    const { data: rdv, error: errRdv } = await admin.from('bookings').select('contrat_id, scheduled_at')
      .eq('washer_id', washerId).in('contrat_id', actifs).in('status', ['pending', 'confirmed']).gt('scheduled_at', new Date().toISOString()).order('scheduled_at')
    if (errRdv) logger.error('contrats.prochains.read_failed', { washerId }, errRdv)
    for (const r of rdv ?? []) if (!prochains.has(r.contrat_id)) prochains.set(r.contrat_id, r.scheduled_at)
  }
  return (data ?? []).map(c => ({
    ...c, importe: c.importe === true, prix: Number(c.prix), a_placer: c.a_placer ?? [], prochain: prochains.get(c.id) ?? null, lien: lienContrat(c.id, SITE_URL_FALLBACK),
  }) as ContratListe)
}

export const resumePrix = (c: Pick<Contrat, 'prix' | 'forfait'>) => `${euros(c.prix)}${c.forfait ? ' par mois' : ' par passage'}`

// ── Passage quotidien ─────────────────────────────────────────────────────

/** Prolonge l'agenda de tous les contrats actifs. Appelé par la tâche de nuit ; ne lève jamais, chaque contrat est isolé. */
export async function poserTousLesPassages(admin: SupabaseClient, maintenant: Date = new Date()): Promise<{ poses: number; echecs: number }> {
  let poses = 0, echecs = 0
  // Les moins avancés d'abord : si la tâche est coupée, elle reprend par eux la nuit suivante.
  const { data, error } = await admin.from('contrats').select('id').eq('statut', 'actif').order('genere_jusquau', { ascending: true, nullsFirst: true }).limit(1000)
  if (error) {
    if (!migrationEnAttente(error)) logger.error('contrats.nuit.read_failed', {}, error)
    return { poses, echecs }
  }
  for (const { id } of data ?? []) {
    try {
      const ctx = await chargerContrat(admin, id)
      if (!ctx || !contratsPermis(ctx.laveur)) continue
      const r = await poserPassages(admin, ctx.contrat, ctx.laveur, ctx.fuseau, maintenant)
      poses += r.poses.length
      if (r.aPlacer.length > 0) {
        await notifierLaveur(ctx.laveur.id, {
          title: '📅 Date à placer', body: `👤 ${ctx.contrat.entreprise || ctx.contrat.nom}\nUn lavage de son contrat tombe sur un créneau pris ou un jour fermé.`,
          url: '/dashboard/chiffres/contrats', tag: `contrat-placer-${id}`,
        })
      }
    } catch (e) {
      echecs++
      logger.error('contrats.nuit.failed', { contratId: id }, e)
    }
  }
  return { poses, echecs }
}
