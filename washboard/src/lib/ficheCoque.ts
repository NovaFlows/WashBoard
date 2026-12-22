import { cache } from 'react'
import { createClient } from './supabase/server'

const COLONNES =
  'id, name, plan, grandfathered, slug, brand_color, created_at, subscription_status, trial_ends_at, subscription_ends_at, stripe_subscription_id, cancels_at, ' +
  'pro_offert_jusqu_au, telephone_verifie_le, base_address, phone'

/** Session et fiche du laveur pour les deux mises en page du tableau de bord : lues une seule fois par requête. */
export const lireFicheCoque = cache(async () => {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { user: null, washer: null, error: null }
  const { data, error } = await supabase.from('washers').select(COLONNES).eq('user_id', user.id).maybeSingle()
  // Client Supabase non typé dans ce projet (voir washerDuUtilisateur).
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { user, washer: data as any, error }
})
