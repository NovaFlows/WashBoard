import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { redirect } from 'next/navigation'
import ChiffresV2 from '@/components/dashboard/ChiffresV2'
import { hasFeature, quotaReservations } from '@/lib/plan'
import { seuilsVerrouillage, masquerVerrouillees } from '@/lib/reservationsVerrouillees'
import { normalizeHost } from '@/lib/funnelStats'
import { compacterVisites, type LectureVisites } from '@/lib/visitesCompactes'
import { toutesLesLignes } from '@/lib/supabase/toutesLesLignes'
import { logger } from '@/lib/logger'
import { washerDuUtilisateur } from '@/lib/washerCourant'
import type { FactureManuelle } from '@/lib/chiffresArgent'

// Refonte 2026, passe 5 — « Chiffres » fusionne l'ancien CRM (/dashboard/crm)
// et la Comptabilité (/dashboard/compta) en une seule destination à 3 onglets
// (Argent · Acquisition · Clients). /dashboard/crm et /dashboard/compta restent
// intacts : cette page ne les modifie pas, elle vit à une route neuve — voir
// le compte rendu de la passe pour pourquoi CrmDashboard/ComptaDashboard ne
// deviennent pas des points de branchement v1/v2.
//
// Même fenêtre d'événements que /dashboard/crm : au-delà, les statistiques de
// visite n'existent pas.
const FUNNEL_HISTORY_DAYS = 365

/** Ne lève jamais : la promesse part vers le navigateur, un rejet emporterait tout l'écran. */
async function lireLesVisites(supabase: Awaited<ReturnType<typeof createClient>>, washer: { id: string } & Parameters<typeof hasFeature>[0], since: Date): Promise<LectureVisites> {
  // Onglet fermé par l'offre : rien à lire.
  if (!hasFeature(washer, 'crm')) return { visites: compacterVisites([]), incompletes: false }
  try {
    const { data, error } = await toutesLesLignes(
      (debut, fin) => supabase
        .from('booking_funnel_events')
        .select('step, session_id, created_at, referrer_host, device')
        .eq('washer_id', washer.id)
        .gte('created_at', since.toISOString())
        .order('created_at')
        .order('id')
        .range(debut, fin),
      undefined,
      () => supabase
        .from('booking_funnel_events')
        .select('id', { count: 'exact', head: true })
        .eq('washer_id', washer.id)
        .gte('created_at', since.toISOString()),
    )
    if (error) logger.warn('chiffres.funnel_events.fetch_failed', { washerId: washer.id }, error)
    return { visites: compacterVisites(data), incompletes: !!error }
  } catch (e) {
    logger.warn('chiffres.funnel_events.fetch_failed', { washerId: washer.id }, e)
    return { visites: compacterVisites([]), incompletes: true }
  }
}

export default async function ChiffresPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const washer = await washerDuUtilisateur(supabase, user.id, 'chiffres')
  // `bookings` via l'admin : `authenticated` ne la lit plus (le laveur y
  // contournait le masque en direct). Le filtre `washer_id` est la seule
  // barrière entre laveurs.
  const admin = createAdminClient()

  const since = new Date()
  since.setDate(since.getDate() - FUNNEL_HISTORY_DAYS)

  // Les visites (jusqu'à 33 000 lignes) ne servent qu'à l'onglet Acquisition : elles partent en même temps que le reste,
  // mais l'écran ne les attend pas pour s'ouvrir. L'onglet, lui, attend leur arrivée (ChiffresV2).
  // Un échec est tracé et dit à l'écran : un `?? []` silencieux ferait apparaître un entonnoir vide.
  const visites = lireLesVisites(supabase, washer, since)

  // Toutes ces lectures sont indépendantes : elles partent ENSEMBLE (2026-12-21, mesure à 1-1,5 s de
  // chargement). Avant, elles s'enchaînaient une à une — sept attentes réseau l'une derrière l'autre.
  const [
    { data: bookings, error: bookingsError },
    seuilsVerrou,
    { data: facturesManuelles, error: facturesManuellesError },
    { count: facturesCount, error: facturesError },
    { count: facturesImpayeesCount, error: facturesImpayeesError },
  ] = await Promise.all([
    // Réservations complètes, avec le service joint : sert à la fois à l'onglet Clients (meilleurs
    // clients, répartition pro/particulier) et, plus tard, à un export — même requête que CrmPage.
    // Lues page par page : l'API plafonne chaque réponse à 1 000 lignes, sans erreur.
    toutesLesLignes(
      (debut, fin) => admin
        .from('bookings')
        .select('*, services(name, price, duration_minutes)')
        .eq('washer_id', washer.id)
        .order('created_at', { ascending: false })
        .order('id')
        .range(debut, fin),
    ),
    // Même règle que /dashboard/crm : les réservations au-delà du quota n'entrent pas ici.
    // L'encaissé n'y perd rien : une réservation verrouillée ne peut pas passer à « terminé »
    // (PATCH /api/bookings/[id] la refuse).
    seuilsVerrouillage(admin, washer, quotaReservations(washer)),
    // Les factures écrites à la main que le laveur a marquées PAYÉES : de l'argent reçu, comme
    // un rendez-vous terminé. Sans elles, l'« Encaissé » était faux du montant de tout ce qui
    // est facturé hors réservation, et rien ne le signalait (Alexandre, 2026-09-27). Les
    // impayées ne comptent pas — c'est tout l'objet du drapeau ; les devis, jamais.
    //
    // Du contenu figé on n'extrait que le jour et le montant : les mentions légales du laveur et
    // de ses clients n'ont aucune raison de voyager jusqu'au navigateur.
    supabase
      .from('documents')
      .select('paye_le, emis_le, jour:contenu->prestation->>date, ttc:contenu->totaux->>ttc')
      .eq('washer_id', washer.id)
      .eq('genre', 'facture')
      .not('paye_le', 'is', null)
      .order('paye_le', { ascending: false })
      .limit(2000),
    // Compte léger, pour la ligne « Factures · N émises » de l'onglet Argent — même filtre que
    // /dashboard/factures (`facture_numero` non nul), sans recharger la liste complète.
    admin
      .from('bookings')
      .select('id', { count: 'exact', head: true })
      .eq('washer_id', washer.id)
      .not('facture_numero', 'is', null),
    // Compte léger, pour la ligne « Factures impayées » de la colonne de gauche (bureau, écran 7
    // de la maquette) — même définition que `estPayee()` (`lib/documents.ts`) : une facture
    // écrite à la main, pas encore marquée payée. Les devis n'entrent jamais dans ce compte.
    supabase
      .from('documents')
      .select('id', { count: 'exact', head: true })
      .eq('washer_id', washer.id)
      .eq('genre', 'facture')
      .is('paye_le', null),
  ])
  if (bookingsError) logger.warn('chiffres.bookings.fetch_failed', { washerId: washer.id }, bookingsError)
  const bookingsVisibles = masquerVerrouillees(bookings ?? [], seuilsVerrou).filter(b => !b.verrouillee)
  if (facturesManuellesError) {
    logger.warn('chiffres.documents.fetch_failed', { washerId: washer.id }, facturesManuellesError)
  }
  if (facturesError) logger.warn('chiffres.factures_count.fetch_failed', { washerId: washer.id }, facturesError)
  if (facturesImpayeesError) {
    logger.warn('chiffres.factures_impayees.fetch_failed', { washerId: washer.id }, facturesImpayeesError)
  }

  const websiteHost = washer.website_url ? normalizeHost(washer.website_url) : undefined

  return (
    <>
      <ChiffresV2
        bookings={bookingsVisibles}
        facturesManuelles={(facturesManuelles ?? []) as unknown as FactureManuelle[]}
        visites={visites}
        websiteHost={websiteHost}
        hasCrm={hasFeature(washer, 'crm')}
        hasCa={hasFeature(washer, 'ca_simple')}
        hasCompta={hasFeature(washer, 'compta')}
        facturesCount={facturesCount ?? 0}
        facturesImpayees={facturesImpayeesCount ?? 0}
        evenementsDepuis={since.toISOString()}
        reservationsIncompletes={!!bookingsError}
      />
    </>
  )
}
