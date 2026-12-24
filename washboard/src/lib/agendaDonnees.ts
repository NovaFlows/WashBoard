import { supplementOuvert } from '@/lib/supplement'
import { dateStrParis } from '@/lib/dateUtils'
import type { SupabaseClient } from '@supabase/supabase-js'
import { toutesLesLignes } from '@/lib/supabase/toutesLesLignes'
import { logger } from '@/lib/logger'
import { capaciteEquipe } from '@/lib/capaciteEquipe'
import { infosFacturationManquantes } from '@/lib/facture'
import { quotaReservations, planEffectif, offreQuiCouvre, PLAN_LABELS } from '@/lib/plan'
import { centreAutoPublic } from '@/lib/centreAutoSchema'
import { fuseauDuLaveur } from '@/lib/fuseaux'
import { migrationEnAttente } from '@/lib/migrationEnAttente'
import { seuilsVerrouillage, masquerVerrouillees, compterReservationsDeLaPeriode } from '@/lib/reservationsVerrouillees'
import type { CalendrierProps } from '@/components/dashboard/calendrierTypes'

// Les données de l'agenda, lues pour l'écran « Agenda » (2026-12-21). Elles quittaient la page serveur pour une route
// (`/api/agenda`) : la page ne prépare plus que le cadre (menu, barre du bas), qui s'affiche tout de suite, et
// l'agenda se remplit dès que ces données arrivent — ou à l'instant, si l'écran les a déjà vues (AgendaClient).
//
// Toutes les règles de masquage sont ICI, au sortir de la base, comme avant : la route ne renvoie que ce que la page
// aurait donné à l'écran.

export type DonneesAgenda = Omit<CalendrierProps, 'lectureSeule'>

// Le client Supabase n'est pas typé dans ce projet (voir washerCourant).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Client = SupabaseClient<any, any, any>

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function chargerAgenda(supabase: Client, admin: Client, washer: any): Promise<DonneesAgenda> {
  const [
    { data: bookings, error: bookingsError },
    { data: unavailabilities, error: errConges },
    { data: services, error: errServices },
    { data: categories, error: errCategories },
    // Lu à part, comme sur la page de réservation : colonne absente = à domicile seulement.
    { data: ficheCentre, error: errCentre },
    seuils,
    teamSize,
  ] = await Promise.all([
    // Lues page par page : l'API plafonne chaque réponse à 1 000 lignes, sans
    // erreur. Voir `toutesLesLignes`. Tri complété par `id` : une clé unique,
    // sinon deux pages successives peuvent se chevaucher.
    toutesLesLignes((debut, fin) => admin
      .from('bookings')
      .select('*, services(name, price, duration_minutes, service_categories(name))')
      .eq('washer_id', washer.id)
      .order('scheduled_at', { ascending: true })
      .order('id')
      .range(debut, fin)),
    supabase
      .from('unavailabilities')
      .select('*')
      .eq('washer_id', washer.id)
      .order('start_date'),
    supabase
      .from('services')
      .select('*')
      .eq('washer_id', washer.id)
      .order('created_at'),
    supabase
      .from('service_categories')
      .select('*')
      .eq('washer_id', washer.id)
      .order('display_order'),
    supabase.from('washers').select('centre_auto').eq('id', washer.id).maybeSingle(),
    seuilsVerrouillage(admin, washer, quotaReservations(washer)),
    capaciteEquipe(admin, washer),
  ])
  // Lectures lancées ENSEMBLE (2026-12-21, mesure à 1 s de chargement) : elles s'enchaînaient une à une.
  // Sans trace, un calendrier vide ou incomplet ne se distinguerait pas d'un
  // calendrier sans rendez-vous.
  if (bookingsError) logger.error('calendrier.bookings.fetch_failed', { washerId: washer.id }, bookingsError)

  if (errCentre && !migrationEnAttente(errCentre)) logger.error('calendrier.centre_auto.read_failed', { washerId: washer.id }, errCentre)
  const centreAuto = centreAutoPublic((ficheCentre as { centre_auto?: unknown } | null)?.centre_auto)

  // ── Réservations au-delà du quota : visibles, mais muettes ──────────────
  //
  // Le masquage se fait ICI, au sortir de la base : un composant qui
  // oublierait la règle afficherait le vrai nom du client. À cet endroit,
  // l'oubli est impossible — la donnée n'existe déjà plus.
  const marquees = masquerVerrouillees(bookings ?? [], seuils)
  const visibles = marquees.filter(b => !b.verrouillee)
  // Les journées concernées, pour le bandeau au-dessus de l'agenda. Le jour
  // seul, jamais l'heure : la grille horaire, elle, ne les reçoit pas.
  //
  // Restreint à ce qui n'a pas encore eu lieu (Alexandre, 2026-12-14) : un agenda sert à organiser ce qui vient, et un
  // rendez-vous passé ne peut plus être fait, même s'il n'a jamais été clôturé. Avant, un vieux rendez-vous verrouillé
  // restait annoncé en permanence (« 1 client absent de cet agenda — 10 octobre »).
  const maintenant = new Date()
  const masquees = marquees
    .filter(b => b.verrouillee && b.scheduled_at && !['done', 'cancelled'].includes(b.status as string) && new Date(b.scheduled_at as string).getTime() >= maintenant.getTime())
    // Midi UTC du jour de Paris : le jour seul quitte le serveur, jamais l'heure.
    .map(b => ({
      id: b.id as string,
      scheduled_at: `${dateStrParis(new Date(b.scheduled_at as string), fuseauDuLaveur(washer))}T12:00:00Z`,
    }))
  const joursMasques = masquees.map(m => m.scheduled_at)
  const volumeDuMois = masquees.length === 0 ? null : await compterReservationsDeLaPeriode(admin, washer)
  const offreDeblocage = PLAN_LABELS[offreQuiCouvre(planEffectif(washer), volumeDuMois)]

  // Congés, prestations et catégories : en échec, le calendrier affiche une
  // journée libre et des listes vides — donc un laveur qui pourrait accepter un
  // rendez-vous pendant ses congés, sans qu'aucune trace n'existe.
  for (const [table, erreur] of [
    ['unavailabilities', errConges], ['services', errServices], ['service_categories', errCategories],
  ] as const) {
    if (erreur) logger.error('calendrier.read_failed', { washerId: washer.id, table }, erreur)
  }

  return {
    bookings: visibles,
    unavailabilities: unavailabilities ?? [],
    teamSize,
    services: services ?? [],
    categories: categories ?? [],
    washerId: washer.id,
    centreAuto,
    facturationPrete: infosFacturationManquantes(washer).length === 0,
    supplement: supplementOuvert(washer.slug),
    // Un booléen, jamais le jeton : tout ce qui passe ici est sérialisé.
    googleAgendaConnecte: !!washer.google_refresh_token,
    joursMasques,
    masquees,
    offreDeblocage,
  }
}
