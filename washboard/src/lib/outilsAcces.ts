import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { liaisonOuverte } from '@/lib/liaison'
import { COOKIE_ACCES_SUPPORT } from '@/lib/lienSupport'
import { hasFeature } from '@/lib/plan'
import { createClient } from '@/lib/supabase/server'
import { washerDuUtilisateur } from '@/lib/washerCourant'

const COLONNES =
  'id, name, slug, google_refresh_token, meta_pixel_id, trial_ends_at, subscription_status, plan, grandfathered, pro_offert_jusqu_au, stripe_subscription_id, cancels_at, created_at, subscription_ends_at'

/** Le laveur qui ouvre « Mes outils ». Ces pages portent des clés : jamais montrées à l'équipe en dépannage. */
export async function laveurDesOutils() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const washer = await washerDuUtilisateur(supabase, user.id, 'outils', COLONNES)
  if (!liaisonOuverte(washer.slug) || !hasFeature(washer, 'facturation') || (await cookies()).get(COOKIE_ACCES_SUPPORT)) redirect('/dashboard/parametres')
  return { washer, liste: { nom: washer.name, slug: washer.slug, plan: washer.plan, grandfathered: washer.grandfathered } }
}
