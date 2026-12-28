import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import OutilsV2 from '@/components/dashboard/OutilsV2'
import { liaisonOuverte } from '@/lib/liaison'
import { etatPourEcran, lireLiaison } from '@/lib/liaisonServeur'
import { COOKIE_ACCES_SUPPORT } from '@/lib/lienSupport'
import { hasFeature } from '@/lib/plan'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { washerDuUtilisateur } from '@/lib/washerCourant'

// « Relier mes outils » (lib/liaison.ts). Les clés viennent du serveur : jamais montrées à l'équipe en dépannage.
const COLONNES =
  'id, name, slug, trial_ends_at, subscription_status, plan, grandfathered, pro_offert_jusqu_au, stripe_subscription_id, cancels_at, created_at, subscription_ends_at'

export default async function OutilsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const washer = await washerDuUtilisateur(supabase, user.id, 'outils', COLONNES)
  if (!liaisonOuverte(washer.slug) || !hasFeature(washer, 'facturation') || (await cookies()).get(COOKIE_ACCES_SUPPORT)) redirect('/dashboard/parametres')
  const etat = etatPourEcran(await lireLiaison(createAdminClient(), washer.id))

  return <OutilsV2 etat={etat} liste={{ nom: washer.name, slug: washer.slug, plan: washer.plan, grandfathered: washer.grandfathered }} />
}
