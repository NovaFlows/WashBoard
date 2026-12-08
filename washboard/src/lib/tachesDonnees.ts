import { createAdminClient } from '@/lib/supabase/admin'
import { logger } from '@/lib/logger'
import { tableAbsente } from '@/lib/suiviAppels'
import { migrationEnAttente } from '@/lib/migrationEnAttente'
import type { Idee, Tache } from '@/lib/tachesEquipe'

/** `actif` est faux tant que la table `taches_equipe` n'existe pas en base, `enCoursActif` tant que
 *  la colonne `en_cours_depuis` manque. Toujours précédée de `exigerEquipe`. */
export async function chargerTaches(): Promise<{ taches: Tache[]; actif: boolean; enCoursActif: boolean }> {
  const lire = (colonnes: string) => createAdminClient()
    .from('taches_equipe').select(colonnes).order('created_at', { ascending: true }).limit(500)
  let enCoursActif = true
  let { data, error } = await lire('id, titre, assigne_a, created_at, en_cours_depuis')
  if (error && !tableAbsente(error) && migrationEnAttente(error)) {
    enCoursActif = false
    ;({ data, error } = await lire('id, titre, assigne_a, created_at'))
  }
  if (error) {
    if (tableAbsente(error)) return { taches: [], actif: false, enCoursActif: false }
    logger.error('equipe.taches.read_failed', {}, error)
    return { taches: [], actif: true, enCoursActif }
  }
  return { taches: (data ?? []) as unknown as Tache[], actif: true, enCoursActif }
}

/** Idem pour les idées (table `idees_equipe`). */
export async function chargerIdees(): Promise<{ idees: Idee[]; actif: boolean }> {
  const { data, error } = await createAdminClient()
    .from('idees_equipe').select('id, titre, created_at').order('created_at', { ascending: true }).limit(500)
  if (error) {
    if (tableAbsente(error)) return { idees: [], actif: false }
    logger.error('equipe.idees.read_failed', {}, error)
    return { idees: [], actif: true }
  }
  return { idees: (data ?? []) as Idee[], actif: true }
}
