import { redirect } from 'next/navigation'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { membreDuUtilisateur, type Membre } from '@/lib/membres'
import { aComptesEmployes } from '@/lib/plan'

// Garde commune aux pages de l'espace employé (/employe et /employe/calendrier) : qui est connecté, à quelle
// entreprise il appartient, et si son accès est encore ouvert. Une seule règle pour les deux pages : deux copies
// finiraient par diverger, et la plus permissive des deux serait celle qu'on exploiterait.
//
// Les lectures passent par le client admin et sont toujours filtrées sur le `washer_id` ET le membre du compte
// connecté, jamais sur une valeur venue de l'URL.

export type EntrepriseEmploye = {
  name: string | null
  plan: string | null
  grandfathered: boolean | null
  subscription_status: string | null
  trial_ends_at: string | null
  subscription_ends_at: string | null
  account_status: string | null
}

export type ContexteEmploye =
  | { etat: 'ok'; admin: SupabaseClient; membre: Membre; entreprise: EntrepriseEmploye }
  /** Compte désactivé par le manager. */
  | { etat: 'desactive'; membre: Membre }
  /** L'entreprise n'a plus le multi-laveurs (autre offre) ou son compte n'est plus actif. */
  | { etat: 'indisponible'; membre: Membre }

export async function contexteEmploye(): Promise<ContexteEmploye> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const admin = createAdminClient()
  const membre = await membreDuUtilisateur(admin, user.id)
  // Pas un employé : le tableau de bord décide (manager) ou renvoie vers la connexion.
  if (!membre) redirect('/dashboard')

  if (!membre.active) return { etat: 'desactive', membre }

  const { data } = await admin
    .from('washers')
    .select('name, plan, grandfathered, subscription_status, trial_ends_at, subscription_ends_at, account_status')
    .eq('id', membre.washer_id).maybeSingle()
  const entreprise = data as EntrepriseEmploye | null

  // Plus aucune donnée client n'est montrée aux laveurs d'une entreprise qui n'a plus le multi-laveurs
  // ou dont le compte n'est plus actif (désactivé, suppression en cours).
  const actif = !!entreprise && (!entreprise.account_status || entreprise.account_status === 'active')
  if (!entreprise || !actif || !aComptesEmployes(entreprise as Parameters<typeof aComptesEmployes>[0])) {
    return { etat: 'indisponible', membre }
  }
  return { etat: 'ok', admin, membre, entreprise }
}
