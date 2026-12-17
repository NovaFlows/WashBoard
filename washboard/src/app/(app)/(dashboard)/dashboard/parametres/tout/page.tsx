import { createClient } from '@/lib/supabase/server'
import { washerDuUtilisateur } from '@/lib/washerCourant'
import { pourLeNavigateur } from '@/lib/washerNavigateur'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { DashboardShell } from '@/components/dashboard/DashboardShell'
import ParametresFormV1 from '@/components/dashboard/ParametresFormV1'
import ToutLesReglages from '@/components/dashboard/ToutLesReglages'
import { getT } from '@/lib/i18n/serveur'

// « Tous les réglages » — refonte 2026, passe 6. Rend l'ancien formulaire de
// réglages (ParametresFormV1, deux onglets) à une adresse à part : cette page
// affiche TOUJOURS le même contenu. Plus aucun lien de l'application n'y mène ;
// chaque bloc a son écran v2, et `ToutLesReglages` y renvoie le téléphone selon l'ancre.
//
// Aucune logique nouvelle : mêmes lectures que l'ancien `/dashboard/parametres`.
export default async function TousLesReglagesPage() {
  const t = await getT()
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const washer = await washerDuUtilisateur(supabase, user.id, 'parametres-tout')

  return (
    <DashboardShell washerName={washer.name} trialEndsAt={washer.trial_ends_at} subscriptionStatus={washer.subscription_status} plan={washer.plan} grandfathered={washer.grandfathered} createdAt={washer.created_at} slug={washer.slug} subscriptionEndsAt={washer.subscription_ends_at ?? null} abonnementStripe={!!washer.stripe_subscription_id} cancelsAt={washer.cancels_at ?? null}>
      <ToutLesReglages>
      <div className="mb-6">
        <Link
          href="/dashboard/parametres"
          className="inline-flex items-center gap-1.5 text-sm text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 mb-3 transition-colors"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M19 12H5M12 5l-7 7 7 7" />
          </svg>
          {t('Plus')}
        </Link>
        <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">{t('Tous les réglages')}</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">{t('Gérez vos informations et votre page client')}</p>
      </div>
      <ParametresFormV1 washer={pourLeNavigateur(washer)} email={user.email ?? ''} />
      </ToutLesReglages>
    </DashboardShell>
  )
}
