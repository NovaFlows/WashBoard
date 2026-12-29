import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { errorResponse } from '@/lib/apiError'
import { toutesLesLignes } from '@/lib/supabase/toutesLesLignes'
import { quotaReservations } from '@/lib/plan'
import { estVerrouillee, seuilsVerrouillage } from '@/lib/reservationsVerrouillees'
import { dateStrParis, minuitParisUTC } from '@/lib/dateUtils'
import { fuseauDuLaveur } from '@/lib/fuseaux'
import { lireBlocages } from '@/lib/blocagesServeur'
import { blocagesDepuisEvenements, lectureGoogleOuverte } from '@/lib/googleAgendaOccupe'
import { lireEvenementsGoogle } from '@/lib/google-calendar'

// Ce que la page de réservation lisait autrefois côté serveur, à chaque visite.
//
// Pourquoi l'avoir sorti du rendu : les rendez-vous à venir et les congés ne
// servent qu'à l'étape « choisir un créneau ». Or 93 % des visiteurs repartent
// avant (mesure Vercel du 2026-09-25 : 474 pages vues pour 429 visiteurs).
// Tout le monde payait donc la lecture de TOUS les rendez-vous à venir du
// laveur — une liste qui grandit à chaque réservation prise. Le formulaire
// appelle maintenant cette route dès que le visiteur touche la page, bien
// avant d'arriver à l'étape des créneaux : il n'attend pas, et celui qui ne
// touche à rien ne déclenche aucune lecture.
//
// Effet de bord souhaitable : les créneaux sont lus au moment du choix, pas au
// chargement de la page. Un onglet laissé ouvert une heure ne propose plus des
// disponibilités périmées.
//
// Publique et sans session, comme la page qui l'a précédée : la RLS interdit
// ces tables au visiteur (`anon`), la lecture passe donc par le service-role.
// Seules des données NON personnelles sortent d'ici — un horaire et une durée,
// jamais un nom, un email, un téléphone ou une adresse.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function GET(request: NextRequest) {
  const washerId = new URL(request.url).searchParams.get('washer_id')
  if (!washerId || !UUID.test(washerId)) {
    return NextResponse.json({ error: 'Laveur inconnu' }, { status: 400 })
  }

  const admin = createAdminClient()

  // La fiche du laveur est nécessaire pour savoir, plus bas, quels rendez-vous
  // sont verrouillés par le quota de l'offre — sans l'offre, impossible de le
  // savoir, voir plus bas le choix fait dans ce cas (échouer plutôt que tout
  // exposer en clair). Elle porte aussi `base_address` et `phone`, d'où se
  // déduit le fuseau (même fonction que `lireFuseauLaveur`). Les trois lectures
  // ne dépendent pas l'une de l'autre : elles partent ensemble, mais la fiche
  // est contrôlée en premier, avant tout usage de la liste des rendez-vous.
  const [{ data: laveur, error: errLaveur }, reservations, conges] = await Promise.all([
    admin
      .from('washers')
      .select('id, plan, grandfathered, created_at, subscription_status, trial_ends_at, subscription_ends_at, pro_offert_jusqu_au, slug, base_address, phone')
      .eq('id', washerId)
      .single(),
    // Page par page : au-delà de 1 000 rendez-vous à venir, l'API couperait
    // sans erreur, et les créneaux des rendez-vous manquants s'afficheraient
    // libres — une double réservation. Voir `toutesLesLignes`.
    toutesLesLignes((debut, fin) => admin
      .from('bookings')
      .select('scheduled_at, ends_at, vehicle_count, selected_addons, services(duration_minutes), created_at, saisie_par_laveur, facture_numero')
      .eq('washer_id', washerId)
      .neq('status', 'cancelled')
      // Douze heures de recul : un lavage commencé ce matin occupe encore le laveur, et le
      // formulaire propose maintenant le jour même.
      .gte('scheduled_at', new Date(Date.now() - 12 * 60 * 60_000).toISOString())
      .order('scheduled_at')
      .order('id')
      .range(debut, fin)),
    lireBlocages(admin, washerId, { avecId: true }),
  ])
  if (errLaveur || !laveur) {
    return errorResponse('booking_availability.washer', errLaveur ?? new Error('introuvable'), { washerId })
  }
  const fuseau = fuseauDuLaveur(laveur)

  // Une lecture en échec ne doit JAMAIS ressortir en liste vide : le
  // formulaire afficherait alors tous les créneaux comme libres et les congés
  // comme travaillés — double réservation et rendez-vous pris pendant les
  // vacances, tous deux déjà vécus en production. On préfère une erreur nette,
  // que le formulaire transforme en « réessayer ».
  if (reservations.error) return errorResponse('booking_availability.bookings', reservations.error, { washerId })
  if (conges.error)       return errorResponse('booking_availability.unavailabilities', conges.error, { washerId })

  // Cette route est publique et sans session : un laveur connaissant son
  // propre id peut l'appeler directement, en dehors de son dashboard, où
  // `masquerVerrouillees` lui cache pourtant l'heure d'un rendez-vous
  // au-delà du quota de son offre (décision Ryan, 2026-10-04 : l'incitation à
  // changer d'offre ne doit pas se contourner d'un simple appel réseau).
  //
  // Impossible de simplement retirer l'heure comme ailleurs : cette liste
  // sert aussi à empêcher un double rendez-vous sur le même créneau. On la
  // remplace donc par un blocage large — toute la journée, un seul véhicule,
  // sans options — plutôt que par rien : ça cache l'heure réelle tout en
  // restant au moins aussi prudent qu'avant (jamais moins de créneaux bloqués
  // qu'il n'y a de rendez-vous réels, parfois plus).
  const seuils = await seuilsVerrouillage(admin, laveur, quotaReservations(laveur))
  // `created_at`, `saisie_par_laveur` et `facture_numero` ne servaient qu'à
  // `estVerrouillee` ci-dessus : jamais dans la réponse, verrouillée ou pas —
  // seules les 4 données déjà documentées en tête de fichier sortent d'ici.
  const bookings = (reservations.data ?? []).map(r => {
    if (!estVerrouillee(r, seuils)) {
      // `ends_at` : fin figée à la réservation (durée par type de véhicule) — un horaire, rien de personnel.
      return { scheduled_at: r.scheduled_at, ends_at: r.ends_at, vehicle_count: r.vehicle_count, selected_addons: r.selected_addons, services: r.services }
    }
    const jour = dateStrParis(new Date(r.scheduled_at as string), fuseau)
    const debutJour = minuitParisUTC(jour, fuseau)
    const lendemain = new Date(`${jour}T12:00:00Z`)
    lendemain.setUTCDate(lendemain.getUTCDate() + 1)
    const finJour = minuitParisUTC(lendemain.toISOString().slice(0, 10), fuseau)
    return {
      scheduled_at: debutJour.toISOString(),
      vehicle_count: 1,
      selected_addons: [],
      services: { duration_minutes: (finJour.getTime() - debutJour.getTime()) / 60_000 },
    }
  })

  // Les rendez-vous du Google Agenda du laveur (essai : AutoNett seul). Tout échec — jeton absent ou révoqué, Google
  // lent ou en panne — laisse les créneaux comme avant : on ne ferme jamais la page à cause de Google.
  const absencesGoogle = lectureGoogleOuverte(laveur.slug) ? await lireAbsencesGoogle(admin, washerId, fuseau) : []

  return NextResponse.json(
    { bookings, unavailabilities: [...(conges.data ?? []), ...absencesGoogle] },
    // Jamais de cache, même une seconde : deux clients sur la même page au
    // même instant doivent voir le créneau disparaître dès qu'il est pris.
    { headers: { 'Cache-Control': 'no-store' } },
  )
}

const DELAI_GOOGLE_MS = 4000
const HORIZON_JOURS = 120

async function lireAbsencesGoogle(admin: ReturnType<typeof createAdminClient>, washerId: string, fuseau: string) {
  try {
    const { data: w } = await admin.from('washers').select('google_refresh_token').eq('id', washerId).maybeSingle()
    const jeton = (w as { google_refresh_token?: string | null } | null)?.google_refresh_token
    if (!jeton) return []
    const maintenant = Date.now()
    const evenements = await Promise.race([
      lireEvenementsGoogle(jeton, new Date(maintenant - 12 * 60 * 60_000).toISOString(), new Date(maintenant + HORIZON_JOURS * 24 * 60 * 60_000).toISOString()),
      new Promise<null>(resolve => setTimeout(() => resolve(null), DELAI_GOOGLE_MS)),
    ])
    if (!evenements) return []
    // Les rendez-vous que WashBoard a lui-même poussés dans Google comptent déjà comme réservations.
    const { data: crees } = await admin.from('bookings').select('google_calendar_event_id').eq('washer_id', washerId).not('google_calendar_event_id', 'is', null)
    const ids = new Set(((crees ?? []) as Array<{ google_calendar_event_id: string | null }>).flatMap(r => r.google_calendar_event_id ? [r.google_calendar_event_id] : []))
    return blocagesDepuisEvenements(evenements, fuseau, ids)
  } catch {
    return []
  }
}
