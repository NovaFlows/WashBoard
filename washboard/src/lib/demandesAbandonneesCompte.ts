import type { SupabaseClient } from '@supabase/supabase-js'
import { logger } from '@/lib/logger'

// Nombre de prospects encore « à rappeler » (statut `en_cours`) pour un laveur : le groupe « Prospects » de l'écran
// Clients et la pastille de l'accueil. Une seule requête de comptage, sans lire les lignes. Une erreur (table absente,
// panne) rend 0 : le groupe affiche 0 et la pastille disparaît, rien ne casse.

export async function compterProspectsARappeler(admin: SupabaseClient, washerId: string, contexte: string): Promise<number> {
  const { count, error } = await admin
    .from('demandes_abandonnees')
    .select('id', { count: 'exact', head: true })
    .eq('washer_id', washerId)
    .eq('statut', 'en_cours')
  if (error) { logger.warn(`${contexte}.prospects.compte_impossible`, { washerId }, error); return 0 }
  return count ?? 0
}
