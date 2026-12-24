import { devisEnLigneOuvert } from '@/lib/demandesDevis'
import { Suspense } from 'react'
import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { SignalVisite } from '@/components/dashboard/VisiteContext'
import PrestationsV2 from '@/components/dashboard/PrestationsV2'
import { washerDuUtilisateur } from '@/lib/washerCourant'
import { logger } from '@/lib/logger'
import { centresDe, normaliserReglages } from '@/lib/centreAuto'
import { ReglagesCentreAutoSchema, centreAutoPublic } from '@/lib/centreAutoSchema'
import { migrationEnAttente } from '@/lib/migrationEnAttente'
import { hasFeature, planEffectif, quotaPrestations } from '@/lib/plan'
import { resumeHorairesCourt } from '@/lib/horaires'
import { getT } from '@/lib/i18n/serveur'
import type { Availability, Service, ServiceCategory } from '@/types'

// Refonte 2026 — « Prestations et prix » : les lavages proposés aux clients, leurs
// catégories, types, prix et options.
//
// L'adresse est sous `/dashboard/parametres/` pour que « Plus » reste allumé dans
// la barre du bas (BarreBasV2 : `startsWith('/dashboard/parametres')`) — c'est un
// écran de « Plus », comme `parametres/horaires`.
//
// Lecture seule ici : les écritures passent par `/api/services`,
// `/api/categories` et `/api/washer` depuis le navigateur. Mêmes requêtes que
// `/dashboard/admin` (`admin/page.tsx`).
//
// Depuis le 2026-09-25, l'écran porte aussi la zone d'intervention (section `#zone`) :
// d'où les colonnes `zone_config` et `base_address`. Les créneaux intelligents l'ont quitté
// le 2026-09-30 pour « Clients ». Les colonnes sont ÉNUMÉRÉES
// (jamais `*`) : tout ce qui franchit la frontière serveur → navigateur est
// sérialisé dans la page, et la fiche laveur porte des jetons Google et des
// identifiants Stripe.
// `slug` : ajouté passe bureau (2026-10-06), pour la ligne « Voir » de la liste « Plus »
// affichée à gauche sur grand écran (`ListeReglagesV2.tsx`) — DashboardShell en avait déjà
// besoin lui-même (`slug={washer.slug}` plus bas) et ne le recevait pas : même requête,
// une colonne de plus.
// `silhouettes_vehicules` : l'interrupteur « Afficher la silhouette du véhicule » (2026-10-19).
// `demander_type_vehicule` : l'interrupteur « Demander le type de véhicule » (2026-11-06).
const COLONNES =
  'id, name, slug, zone_config, base_address, silhouettes_vehicules, demander_type_vehicule, ' +
  'trial_ends_at, subscription_status, plan, grandfathered, stripe_subscription_id, cancels_at, subscription_ends_at, created_at'

export default async function PrestationsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const washer = await washerDuUtilisateur(supabase, user.id, 'prestations', COLONNES)

  const [
    { data: services, error: errServices },
    { data: categories, error: errCategories },
    { data: availabilities, error: errDispos },
  ] = await Promise.all([
    supabase.from('services').select('*').eq('washer_id', washer.id).order('created_at'),
    supabase.from('service_categories').select('*').eq('washer_id', washer.id).order('display_order'),
    supabase.from('availabilities').select('*').eq('washer_id', washer.id).order('day_of_week'),
  ])

  // « Où se fait la prestation » n'a de sens que si le laveur propose les deux lieux. Lu à part
  // de la fiche : sans la colonne `centre_auto`, l'écran reste comme avant.
  const { data: ficheCentre, error: errCentre } = await supabase.from('washers').select('centre_auto').eq('id', washer.id).maybeSingle()
  if (errCentre && !migrationEnAttente(errCentre)) logger.error('prestations.centre_auto.read_failed', { washerId: washer.id }, errCentre)
  let centreBrut = (ficheCentre as { centre_auto?: unknown } | null)?.centre_auto
  // Centres enregistrés avant les identifiants (2026-11-12) : on leur en pose un, une fois, pour
  // que le laveur puisse les cocher sans avoir à rouvrir ses réglages. Sans effet ensuite.
  const reglagesCentres = ReglagesCentreAutoSchema.safeParse(centreBrut)
  if (reglagesCentres.success && reglagesCentres.data.actif && reglagesCentres.data.centres.some(c => !c.id)) {
    const avecIds = normaliserReglages(reglagesCentres.data)
    const { error: errIds } = await supabase.from('washers').update({ centre_auto: avecIds }).eq('id', washer.id)
    if (errIds) logger.error('prestations.centre_auto.ids_failed', { washerId: washer.id }, errIds)
    else centreBrut = avecIds
  }
  const centrePublic = centreAutoPublic(centreBrut)
  const lieuxMixtes = centrePublic?.domicile === true
  // Seuls les centres déjà dotés d'un identifiant (posé à l'enregistrement des centres) peuvent être cochés.
  const centresProposes = (centrePublic ? centresDe(centrePublic) : [])
    .flatMap(c => (c.id ? [{ id: c.id, nom: c.nom, adresse: c.adresse }] : []))

  const avecDevis = devisEnLigneOuvert(washer.slug) && hasFeature(washer, 'facturation')
  // Plusieurs prestations par réservation et silhouette en couleur (2026-11-13) : un réglage
  // chacun, lus à part de la fiche ; sans la colonne, éteints (une prestation, silhouette grisée).
  const [{ data: fichePlusieurs, error: errPlusieurs }, { data: ficheCouleur, error: errCouleur }, { data: ficheSurPlace, error: errSurPlace }, { data: ficheVoiture, error: errVoiture }, { data: ficheDevis, error: errDevis }] = await Promise.all([
    supabase.from('washers').select('plusieurs_prestations').eq('id', washer.id).maybeSingle(),
    supabase.from('washers').select('silhouettes_couleur').eq('id', washer.id).maybeSingle(),
    // À prévoir sur place (prise électrique, point d'eau) : lu à part, absent avant le SQL = rien demandé.
    supabase.from('washers').select('besoin_prise, besoin_eau').eq('id', washer.id).maybeSingle(),
    // « Trouvez votre voiture » (marque puis modèle) : éteint par défaut, absent avant le SQL.
    supabase.from('washers').select('recherche_voiture').eq('id', washer.id).maybeSingle(),
    // Onglet « Demander un devis » de la page publique : éteint par défaut, absent avant le SQL.
    avecDevis ? supabase.from('washers').select('demandes_devis').eq('id', washer.id).maybeSingle() : { data: null, error: null },
  ])
  for (const e of [errPlusieurs, errCouleur, errSurPlace, errVoiture, errDevis]) {
    if (e && !migrationEnAttente(e)) logger.error('prestations.reglages_page.read_failed', { washerId: washer.id }, e)
  }

  // Une lecture en échec ne doit surtout pas se lire « aucune prestation » : cet
  // écran propose, à un compte vide, de créer sa première catégorie — un laveur
  // déjà configuré referait donc sa configuration en doublon. Les deux lectures
  // qui décident de « vide » sont signalées à l'écran (`lectureIncomplete`) ; les
  // disponibilités n'alimentent qu'un avertissement, on trace seulement.
  for (const [table, erreur] of [
    ['services', errServices], ['service_categories', errCategories], ['availabilities', errDispos],
  ] as const) {
    if (erreur) logger.error('prestations.read_failed', { washerId: washer.id, table }, erreur)
  }

  return (
    <>
      <SignalVisite avancement={{ servicesCount: services?.length ?? 0 }} />
      {/* useSearchParams (lecture de ?vue=) exige une limite Suspense. */}
      <Suspense fallback={null}>
        <PrestationsV2
          services={(services ?? []) as Service[]}
          categories={(categories ?? []) as ServiceCategory[]}
          availabilities={(availabilities ?? []) as Availability[]}
          lectureIncomplete={!!errServices || !!errCategories}
          plafond={quotaPrestations(washer)}
          offre={planEffectif(washer)}
          zone={washer.zone_config ?? null}
          adresseDeBase={washer.base_address ?? null}
          silhouettesVehicules={washer.silhouettes_vehicules !== false}
          demanderTypeVehicule={washer.demander_type_vehicule !== false}
          plusieursPrestations={(fichePlusieurs as { plusieurs_prestations?: unknown } | null)?.plusieurs_prestations === true}
          demandesDevis={avecDevis ? (ficheDevis as { demandes_devis?: unknown } | null)?.demandes_devis === true : null}
          silhouettesCouleur={(ficheCouleur as { silhouettes_couleur?: unknown } | null)?.silhouettes_couleur === true}
          rechercheVoiture={(ficheVoiture as { recherche_voiture?: unknown } | null)?.recherche_voiture === true}
          besoinPrise={(ficheSurPlace as { besoin_prise?: unknown } | null)?.besoin_prise === true}
          besoinEau={(ficheSurPlace as { besoin_eau?: unknown } | null)?.besoin_eau === true}
          lieuxMixtes={lieuxMixtes}
          centresProposes={centresProposes}
          // Liste « Plus », pour la colonne de gauche sur grand écran : `servicesCount` et
          // `resumeHoraires` sont RECALCULÉS à partir de ce que cette page lit déjà pour son
          // propre contenu (`services`, `availabilities`) — aucune requête de plus.
          liste={{
            nom: washer.name,
            slug: washer.slug,
            plan: washer.plan,
            grandfathered: washer.grandfathered,
            servicesCount: errServices ? undefined : (services ?? []).length,
            resumeHoraires: errDispos ? undefined : resumeHorairesCourt((availabilities ?? []) as Availability[], await getT()),
          }}
        />
      </Suspense>
    </>
  )
}
