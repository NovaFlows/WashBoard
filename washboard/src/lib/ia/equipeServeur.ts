import type { SupabaseClient } from '@supabase/supabase-js'
import { logger } from '@/lib/logger'
import { migrationEnAttente } from '@/lib/migrationEnAttente'
import { EQUIPE_DE_DEPART, prenomPropre, type Membre } from './equipe'

// Table `equipe_ia` : une ligne par collègue renommé ou déjà appelé. On garde qui et quand ; les messages sont dans `discussions_equipe`. Lue et écrite par le serveur seulement.

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Admin = SupabaseClient<any, any, any>
const T = 'equipe_ia'

/** Un prénom ou une date illisible ne doit priver personne de son assistant : en cas de panne, l'équipe de départ. */
export async function lireEquipe(admin: Admin, washerId: string, maintenant = Date.now()): Promise<Membre[]> {
  const { data, error } = await admin.from(T).select('agent, prenom, derniere_fois').eq('washer_id', washerId)
  if (error && !migrationEnAttente(error)) logger.error('ia.equipe_illisible', { washerId }, error)
  const lignes = (error ? [] : data ?? []) as { agent: string; prenom: string | null; derniere_fois: string | null }[]
  return EQUIPE_DE_DEPART.map(m => {
    const l = lignes.find(x => x.agent === m.id)
    return { id: m.id, prenom: prenomPropre(l?.prenom) ?? m.prenom, ilYaMin: l?.derniere_fois ? Math.max(1, Math.round((maintenant - new Date(l.derniere_fois).getTime()) / 60_000)) : null }
  })
}

/** Le collègue vient d'être appelé. Une panne ici ne bloque pas la réponse. */
export async function noterAppel(admin: Admin, washerId: string, agent: string, maintenant: number): Promise<void> {
  const { error } = await admin.from(T).upsert({ washer_id: washerId, agent, derniere_fois: new Date(maintenant).toISOString() }, { onConflict: 'washer_id,agent' })
  if (error && !migrationEnAttente(error)) logger.error('ia.appel_non_note', { washerId, agent }, error)
}

export async function renommer(admin: Admin, washerId: string, agent: string, prenom: string): Promise<void> {
  const { error } = await admin.from(T).upsert({ washer_id: washerId, agent, prenom }, { onConflict: 'washer_id,agent' })
  if (error) throw error
}
