import { Suspense } from 'react'
import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { DashboardShell } from '@/components/dashboard/DashboardShell'
import AgendaClient from '@/components/dashboard/AgendaClient'
import CalendrierDashboardV2 from '@/components/dashboard/CalendrierDashboardV2'
import { washerDuUtilisateur } from '@/lib/washerCourant'
import { agendaRapideOuvert } from '@/lib/agendaRapide'
import { chargerAgenda } from '@/lib/agendaDonnees'
import { createAdminClient } from '@/lib/supabase/admin'

export default async function CalendrierPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const washer = await washerDuUtilisateur(supabase, user.id, 'calendrier')
  // Essai (AutoNett seulement, lib/agendaRapide.ts) : les données de l'agenda se lisent par `/api/agenda`, pas ici — la
  // page ne prépare que le cadre, qui s'affiche tout de suite. Les autres laveurs gardent la lecture d'avant, ici,
  // avec les mêmes données (lib/agendaDonnees.ts).
  const rapide = agendaRapideOuvert(washer.slug)
  // `bookings` via l'admin : `authenticated` ne la lit plus (le laveur y contournait le masque en direct). Le filtre
  // `washer_id` est la seule barrière entre laveurs.
  const donnees = rapide ? null : await chargerAgenda(supabase, createAdminClient(), washer)

  return (
    <DashboardShell washerName={washer.name} trialEndsAt={washer.trial_ends_at} subscriptionStatus={washer.subscription_status} plan={washer.plan} grandfathered={washer.grandfathered} subscriptionEndsAt={washer.subscription_ends_at ?? null} createdAt={washer.created_at} slug={washer.slug} abonnementStripe={!!washer.stripe_subscription_id} cancelsAt={washer.cancels_at ?? null}>
      {/* useSearchParams (lecture de ?rdv=, quand on arrive depuis une notification) exige une limite Suspense,
          sinon le build échoue. Les données de l'agenda ne sont plus lues ici : voir AgendaClient. */}
      <Suspense fallback={null}>
        {donnees ? <CalendrierDashboardV2 {...donnees} /> : <AgendaClient washerId={washer.id} />}
      </Suspense>
    </DashboardShell>
  )
}
