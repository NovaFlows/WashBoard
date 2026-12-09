import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { redirect } from 'next/navigation'
import { DashboardShell } from '@/components/dashboard/DashboardShell'
import DemandesAbandonneesV2, { type DemandeLigne } from '@/components/dashboard/DemandesAbandonneesV2'
import { OffreVerrouilleeV2 } from '@/components/dashboard/OffreVerrouilleeV2'
import { washerDuUtilisateur } from '@/lib/washerCourant'
import { fuseauDuLaveur } from '@/lib/fuseaux'
import { demandesAbandonneesActives, pageProspects, vueProspects } from '@/lib/demandesAbandonnees'
import { SITE_URL_FALLBACK } from '@/lib/plan'
import { logger } from '@/lib/logger'

// « Clients › Demandes non terminées » (offre Pro) : les visiteurs de la page de réservation qui ont donné leurs
// coordonnées sans réserver (lib/demandesAbandonnees.ts). L'adresse est sous `/dashboard/clients/` pour que « Clients »
// reste allumé dans la barre du bas.
//
// Une demande apparaît dès que le visiteur a laissé un moyen de le joindre (Alexandre, 2026-12-09 : sans attendre les
// 30 minutes d'inactivité d'avant). S'il réserve ensuite, `api/bookings` la supprime. `demandes_abandonnees` n'est lisible que par le serveur (aucune policy) : le filtre `washer_id`
// est la seule barrière entre laveurs.

export default async function DemandesPage({ searchParams }: { searchParams: Promise<{ vue?: string; page?: string }> }) {
  const { vue: vueBrute, page: pageBrute } = await searchParams
  const vue = vueProspects(vueBrute)
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const washer = await washerDuUtilisateur(supabase, user.id, 'demandes-abandonnees')

  let demandes: DemandeLigne[] = []
  let comptes = { aRappeler: 0, contactees: 0 }
  let pagination = { page: 1, pages: 1, debut: 0, fin: 0 }
  const autorise = demandesAbandonneesActives(washer)
  if (autorise) {
    const admin = createAdminClient()
    // Le nombre de chaque liste (deux comptages sans lecture de lignes), puis seulement la page demandée de la liste
    // ouverte : l'écran ne charge jamais plus de PROSPECTS_PAR_PAGE lignes, quel que soit le nombre de prospects.
    const compter = async (statut: 'en_cours' | 'contactee') => {
      const { count } = await admin.from('demandes_abandonnees').select('id', { count: 'exact', head: true }).eq('washer_id', washer.id).eq('statut', statut)
      return count ?? 0
    }
    const [aRappeler, contactees] = await Promise.all([compter('en_cours'), compter('contactee')])
    comptes = { aRappeler, contactees }
    pagination = pageProspects(pageBrute, vue === 'a_rappeler' ? aRappeler : contactees)
    const { data, error } = await admin
      .from('demandes_abandonnees')
      .select('id, client_name, client_email, client_phone, scheduled_at, updated_at, statut, services(name)')
      .eq('washer_id', washer.id)
      .eq('statut', vue === 'a_rappeler' ? 'en_cours' : 'contactee')
      .order('updated_at', { ascending: false })
      .range(pagination.debut, pagination.fin)
    // Table pas encore créée (SQL à passer) : liste vide, sans casser l'écran.
    if (error) logger.warn('demandes.page.lecture_impossible', { washerId: washer.id }, error)
    demandes = ((data ?? []) as unknown as Array<{
      id: string; client_name: string | null; client_email: string | null; client_phone: string | null
      scheduled_at: string | null; updated_at: string; statut: DemandeLigne['statut']
      services: { name: string } | { name: string }[] | null
    }>)
      .map(d => ({
        id: d.id, nom: d.client_name, email: d.client_email, telephone: d.client_phone,
        prestation: (Array.isArray(d.services) ? d.services[0]?.name : d.services?.name) ?? null,
        creneau: d.scheduled_at, maj: d.updated_at, statut: d.statut,
      }))
  }

  return (
    <DashboardShell washerName={washer.name} trialEndsAt={washer.trial_ends_at} subscriptionStatus={washer.subscription_status} plan={washer.plan} grandfathered={washer.grandfathered} subscriptionEndsAt={washer.subscription_ends_at ?? null} createdAt={washer.created_at} slug={washer.slug} abonnementStripe={!!washer.stripe_subscription_id} cancelsAt={washer.cancels_at ?? null}>
      {autorise ? (
        <DemandesAbandonneesV2
          key={`${vue}-${pagination.page}`}
          vue={vue}
          page={pagination.page}
          pages={pagination.pages}
          comptes={comptes}
          nomLaveur={washer.name}
          demandes={demandes}
          fuseau={fuseauDuLaveur(washer)}
          modeleMessage={(washer.prospect_message as string | null | undefined) ?? null}
          lienReservation={`${SITE_URL_FALLBACK}/book/${washer.slug}`}
        />
      ) : (
        <OffreVerrouilleeV2
          feature="demandes_abandonnees"
          titre="Prospects"
          description="Retrouvez les visiteurs qui ont donné leurs coordonnées sans réserver, et rappelez-les en un geste."
          rassurance="Rien n'est enregistré tant que vous n'avez pas l'offre."
        />
      )}
    </DashboardShell>
  )
}
