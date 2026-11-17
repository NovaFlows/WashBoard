import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { DashboardShell } from '@/components/dashboard/DashboardShell'
import EquipeLaveursV2 from '@/components/dashboard/EquipeLaveursV2'
import { washerDuUtilisateur } from '@/lib/washerCourant'
import { hasFeature } from '@/lib/plan'

// « Mes laveurs » : création des comptes employés (offre Business). Sous /parametres/ pour que « Plus »
// reste allumé dans la barre du bas. Un laveur sans multi-laveurs est renvoyé vers les offres.
const COLONNES = 'id, name, plan, grandfathered, trial_ends_at, subscription_status'

export default async function EquipePage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const washer = await washerDuUtilisateur(supabase, user.id, 'equipe', COLONNES)
  if (!hasFeature(washer, 'multi_laveurs')) redirect('/dashboard/abonnement')

  return (
    <DashboardShell washerName={washer.name} trialEndsAt={washer.trial_ends_at} subscriptionStatus={washer.subscription_status} plan={washer.plan} grandfathered={washer.grandfathered}>
      <EquipeLaveursV2 />
    </DashboardShell>
  )
}
