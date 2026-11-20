import { NextResponse } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { aComptesEmployes } from '@/lib/plan'

export type ManagerContext = { admin: SupabaseClient; washerId: string }

/**
 * Le laveur connecté, SI c'est un compte entreprise qui a le multi-laveurs (offre Business).
 * Un employé n'a pas de fiche `washers` : il est refusé ici comme partout (404 « Profil introuvable »).
 * Les écritures passent par le client admin : `washer_members` n'a aucune policy, seul le serveur y touche,
 * et chaque requête est filtrée sur `washer_id` ici, jamais sur une valeur venue du navigateur.
 */
export async function requireManager(options: { exigerOffre?: boolean } = {}): Promise<
  { ok: true; ctx: ManagerContext } | { ok: false; response: NextResponse }
> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { ok: false, response: NextResponse.json({ error: 'Non autorisé' }, { status: 401 }) }

  const { data: washer, error } = await supabase
    .from('washers')
    .select('id, plan, grandfathered, subscription_status, trial_ends_at, subscription_ends_at, created_at, slug')
    .eq('user_id', user.id)
    .single()
  if (error || !washer) return { ok: false, response: NextResponse.json({ error: 'Profil introuvable' }, { status: 404 }) }

  // Désactiver, supprimer un employé ou changer son mot de passe reste possible si l'entreprise a quitté le
  // Business : sinon elle ne pourrait plus couper l'accès de ses anciens laveurs. Créer exige l'offre.
  if (options.exigerOffre !== false && !aComptesEmployes(washer)) {
    return {
      ok: false,
      // Phrase fixe (clé de dictionnaire) : l'offre exigée est toujours Business pour les comptes employés.
      response: NextResponse.json({ error: 'Le multi-laveurs fait partie de l’offre Business.' }, { status: 403 }),
    }
  }
  return { ok: true, ctx: { admin: createAdminClient(), washerId: washer.id as string } }
}
