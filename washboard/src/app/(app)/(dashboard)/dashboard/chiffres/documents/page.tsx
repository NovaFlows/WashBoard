import { Suspense } from 'react'
import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { DashboardShell } from '@/components/dashboard/DashboardShell'
import DocumentsV2 from '@/components/dashboard/DocumentsV2'
import { washerDuUtilisateur } from '@/lib/washerCourant'
import { logger } from '@/lib/logger'
import { prestationPourDevis } from '@/lib/prestationsDevis'

// Refonte 2026 — « Devis et factures » : écrire un devis ou une facture sans rendez-vous
// derrière. Ouverte depuis Chiffres › Argent ; réservée à la PWA installée (voir
// `Documents.tsx`, le garde-fou : le site est renvoyé vers `/dashboard/factures`).
//
// L'adresse est sous `/dashboard/chiffres/` pour que « Chiffres » reste allumé dans la barre
// du bas (BarreBasV2 : `startsWith('/dashboard/chiffres')`).
//
// Les documents eux-mêmes sont lus par le navigateur (`/api/documents`) : seules les
// prestations du laveur sont chargées ici, pour remplir une ligne d'un tap plutôt que de la
// taper. D'où la liste de colonnes minimale (jamais `*` : la fiche laveur porte des jetons
// Google et des identifiants Stripe).
const COLONNES =
  'id, name, trial_ends_at, subscription_status, plan, grandfathered, pro_offert_jusqu_au, stripe_subscription_id, cancels_at, created_at, slug, subscription_ends_at'

export default async function DocumentsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const washer = await washerDuUtilisateur(supabase, user.id, 'documents', COLONNES)

  // Le type de véhicule change le prix : on lit aussi les prix par type et le nom de chaque type.
  const [{ data: prestations, error }, { data: categories }] = await Promise.all([
    supabase.from('services').select('id, name, price, vehicle_types, vehicle_price_overrides, category_id').eq('washer_id', washer.id).order('name'),
    supabase.from('service_categories').select('id, types').eq('washer_id', washer.id),
  ])
  // Sans elles, l'écran marche : on tape la désignation à la main.
  if (error) logger.warn('documents.services.read_failed', { washerId: washer.id }, error)

  return (
    <DashboardShell washerName={washer.name} trialEndsAt={washer.trial_ends_at} subscriptionStatus={washer.subscription_status} plan={washer.plan} grandfathered={washer.grandfathered} createdAt={washer.created_at} slug={washer.slug} subscriptionEndsAt={washer.subscription_ends_at ?? null} abonnementStripe={!!washer.stripe_subscription_id} cancelsAt={washer.cancels_at ?? null}>
      {/* `useSearchParams` (lecture de `?nouveau=`) exige une limite Suspense, sinon la
          compilation de production échoue — le serveur de développement, lui, ne dit rien. */}
      <Suspense fallback={null}>
        <DocumentsV2
          prestations={(prestations ?? []).map(p => prestationPourDevis(p, (categories ?? []).find(c => c.id === p.category_id)))}
          nomLaveur={washer.name}
        />
      </Suspense>
    </DashboardShell>
  )
}
