import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { redirect } from 'next/navigation'
import { DashboardShell } from '@/components/dashboard/DashboardShell'
import DemandesAbandonneesV2, { type DemandeLigne } from '@/components/dashboard/DemandesAbandonneesV2'
import { OffreVerrouilleeV2 } from '@/components/dashboard/OffreVerrouilleeV2'
import { hasFeature } from '@/lib/plan'
import { washerDuUtilisateur } from '@/lib/washerCourant'
import { fuseauDuLaveur } from '@/lib/fuseaux'
import { estAbandonnee } from '@/lib/demandesAbandonnees'
import { logger } from '@/lib/logger'

// « Clients › Demandes non terminées » (offre Pro) : les visiteurs de la page de réservation qui ont donné leurs
// coordonnées sans réserver (lib/demandesAbandonnees.ts). L'adresse est sous `/dashboard/clients/` pour que « Clients »
// reste allumé dans la barre du bas.
//
// Une demande n'apparaît qu'après `DELAI_ABANDON_MIN` minutes sans activité : avant, le visiteur est peut-être encore en
// train de remplir. `demandes_abandonnees` n'est lisible que par le serveur (aucune policy) : le filtre `washer_id`
// est la seule barrière entre laveurs.

export default async function DemandesPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const washer = await washerDuUtilisateur(supabase, user.id, 'demandes-abandonnees')

  let demandes: DemandeLigne[] = []
  const autorise = hasFeature(washer, 'demandes_abandonnees')
  if (autorise) {
    const { data, error } = await createAdminClient()
      .from('demandes_abandonnees')
      .select('id, client_name, client_email, client_phone, scheduled_at, updated_at, statut, services(name)')
      .eq('washer_id', washer.id)
      .neq('statut', 'ignoree')
      .order('updated_at', { ascending: false })
      .limit(200)
    // Table pas encore créée (SQL à passer) : liste vide, sans casser l'écran.
    if (error) logger.warn('demandes.page.lecture_impossible', { washerId: washer.id }, error)
    demandes = ((data ?? []) as unknown as Array<{
      id: string; client_name: string | null; client_email: string | null; client_phone: string | null
      scheduled_at: string | null; updated_at: string; statut: DemandeLigne['statut']
      services: { name: string } | { name: string }[] | null
    }>)
      .filter(d => d.statut !== 'en_cours' || estAbandonnee(d.updated_at))
      .map(d => ({
        id: d.id, nom: d.client_name, email: d.client_email, telephone: d.client_phone,
        prestation: (Array.isArray(d.services) ? d.services[0]?.name : d.services?.name) ?? null,
        creneau: d.scheduled_at, maj: d.updated_at, statut: d.statut,
      }))
  }

  return (
    <DashboardShell washerName={washer.name} trialEndsAt={washer.trial_ends_at} subscriptionStatus={washer.subscription_status} plan={washer.plan} grandfathered={washer.grandfathered} subscriptionEndsAt={washer.subscription_ends_at ?? null} createdAt={washer.created_at} slug={washer.slug} abonnementStripe={!!washer.stripe_subscription_id} cancelsAt={washer.cancels_at ?? null}>
      {autorise ? (
        <DemandesAbandonneesV2 nomLaveur={washer.name} demandes={demandes} fuseau={fuseauDuLaveur(washer)} />
      ) : (
        <OffreVerrouilleeV2
          feature="demandes_abandonnees"
          titre="Demandes non terminées"
          description="Retrouvez les visiteurs qui ont donné leurs coordonnées sans réserver, et rappelez-les en un geste."
          rassurance="Rien n'est enregistré tant que vous n'avez pas l'offre."
        />
      )}
    </DashboardShell>
  )
}
