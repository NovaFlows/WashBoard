import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { DashboardShell } from '@/components/dashboard/DashboardShell'
import RemisesV2 from '@/components/dashboard/RemisesV2'
import { washerDuUtilisateur } from '@/lib/washerCourant'
import { minVehiclePrice } from '@/lib/pricing'
import { logger } from '@/lib/logger'

// « Remises et fidélité » (2026-12-10) : tout ce qui baisse un prix au même endroit. Avant,
// les promotions et la carte de fidélité étaient cachées dans « Prestations et prix », et les
// créneaux intelligents dans « Clients » : un laveur qui voulait faire une promo ne savait
// pas où chercher. Sous `/dashboard/parametres/` pour que « Plus » reste allumé.
//
// Les colonnes sont ÉNUMÉRÉES : tout ce qui franchit la frontière serveur → navigateur est
// sérialisé dans la page, et la fiche laveur porte des jetons Google et des identifiants Stripe.
const COLONNES =
  'id, name, slug, trial_ends_at, subscription_status, plan, grandfathered, pro_offert_jusqu_au, stripe_subscription_id, cancels_at, created_at, subscription_ends_at, ' +
  'smart_slot_enabled, smart_slot_radius_minutes, smart_slot_discount_type, smart_slot_discount_value'

export default async function RemisesPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const washer = await washerDuUtilisateur(supabase, user.id, 'remises', COLONNES)

  // Les prix servent à l'exemple chiffré de la feuille des créneaux intelligents.
  const { data: services, error } = await supabase
    .from('services')
    .select('*')
    .eq('washer_id', washer.id)
  if (error) logger.warn('remises.services.fetch_failed', { washerId: washer.id }, error)

  return (
    <DashboardShell washerName={washer.name} trialEndsAt={washer.trial_ends_at} subscriptionStatus={washer.subscription_status} plan={washer.plan} grandfathered={washer.grandfathered} createdAt={washer.created_at} slug={washer.slug} subscriptionEndsAt={washer.subscription_ends_at ?? null} abonnementStripe={!!washer.stripe_subscription_id} cancelsAt={washer.cancels_at ?? null}>
      <RemisesV2
        creneauxInitiaux={{
          actif: !!washer.smart_slot_enabled,
          proximite: washer.smart_slot_radius_minutes ?? 15,
          type: washer.smart_slot_discount_type === 'percent' ? 'percent' : 'fixed',
          valeur: Number(washer.smart_slot_discount_value ?? 0),
        }}
        prestationsPrix={(services ?? []).map(s => ({ nom: s.name as string, prix: minVehiclePrice(s) }))}
        liste={{ nom: washer.name, slug: washer.slug, plan: washer.plan, grandfathered: washer.grandfathered }}
      />
    </DashboardShell>
  )
}
