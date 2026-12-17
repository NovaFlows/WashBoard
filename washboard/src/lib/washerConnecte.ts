import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { logger } from '@/lib/logger'

/** Laveur de la session pour les routes à client RLS (`clients`, `entreprises`, `taches`).
 *  Volontairement le client de session et `.single()`, jamais le client admin. Ce n'est PAS
 *  `requireWasher` : pas de contrôle de l'accès support ni du téléphone vérifié.
 *  `evenement` : nom du journal si la fiche laveur n'est pas lisible (`clients.washer_read_failed`). */
export async function washerConnecte(evenement: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { erreur: NextResponse.json({ error: 'Non autorisé' }, { status: 401 }) }

  const { data: washer, error } = await supabase.from('washers').select('id').eq('user_id', user.id).single()
  if (error || !washer) {
    logger.error(evenement, {}, error)
    return { erreur: NextResponse.json({ error: 'Profil introuvable' }, { status: 404 }) }
  }
  return { erreur: null, supabase, washerId: washer.id as string }
}
