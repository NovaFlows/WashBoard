import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { redirect } from 'next/navigation'
import { DashboardShell } from '@/components/dashboard/DashboardShell'
import PromosV2, { type PromoHistorique } from '@/components/dashboard/PromosV2'
import { OffreVerrouilleeV2 } from '@/components/dashboard/OffreVerrouilleeV2'
import { washerDuUtilisateur } from '@/lib/washerCourant'
import { fuseauDuLaveur } from '@/lib/fuseaux'
import { hasFeature } from '@/lib/plan'
import { logger } from '@/lib/logger'

// « Clients › Promos » (offre Pro) : envoi d'une offre par e-mail aux clients du laveur (lib/promos.ts). L'adresse est
// sous `/dashboard/clients/` pour que « Clients » reste allumé dans la barre du bas. `promos_envoyees` n'est lisible
// que par le serveur : le filtre `washer_id` est la seule barrière entre laveurs.

export default async function PromosPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const washer = await washerDuUtilisateur(supabase, user.id, 'promos')

  const autorise = hasFeature(washer, 'promos')
  let historique: PromoHistorique[] = []
  if (autorise) {
    const { data, error } = await createAdminClient()
      .from('promos_envoyees').select('id, sujet, nb_envoyes, cree_le')
      .eq('washer_id', washer.id).order('cree_le', { ascending: false }).limit(20)
    // Table pas encore créée (SQL à passer) : liste vide, sans casser l'écran.
    if (error) logger.warn('promos.page.lecture_impossible', { washerId: washer.id }, error)
    historique = (data ?? []).map(r => ({ id: r.id as string, sujet: r.sujet as string, envoyes: Number(r.nb_envoyes ?? 0), date: r.cree_le as string }))
  }

  return (
    <DashboardShell washerName={washer.name} trialEndsAt={washer.trial_ends_at} subscriptionStatus={washer.subscription_status} plan={washer.plan} grandfathered={washer.grandfathered} subscriptionEndsAt={washer.subscription_ends_at ?? null} createdAt={washer.created_at} slug={washer.slug} abonnementStripe={!!washer.stripe_subscription_id} cancelsAt={washer.cancels_at ?? null}>
      {autorise ? (
        <PromosV2 historique={historique} fuseau={fuseauDuLaveur(washer)} />
      ) : (
        <OffreVerrouilleeV2
          feature="promos"
          titre="Promos"
          description="Envoyez une offre par e-mail à vos clients : une remise, une période creuse, une nouvelle prestation."
        />
      )}
    </DashboardShell>
  )
}
