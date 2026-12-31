import type { SupabaseClient } from '@supabase/supabase-js'
import { migrationEnAttente } from '@/lib/migrationEnAttente'
import { MAX_APPRISES, type QuestionRobot, type ReponseApprise } from './regles'

// Tables `robot_reglages` (allumé ou éteint) et `robot_questions` (ce que le robot a transmis, et ce que le laveur lui a appris).
// Lues et écrites par le serveur seulement. Avant le SQL : robot allumé, listes vides, et `pret` = false.

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Admin = SupabaseClient<any, any, any>
export type EtatRobot = { pret: boolean; actif: boolean; enAttente: QuestionRobot[]; apprises: ReponseApprise[] }

type Ligne = { id: string; question: string; reponse: string | null; client_nom: string | null; client_telephone: string | null; essai: boolean; created_at: string }

export async function lireEtatRobot(admin: Admin, washerId: string): Promise<EtatRobot> {
  const colonnes = 'id, question, reponse, client_nom, client_telephone, essai, created_at'
  const [reglages, attente, apprises] = await Promise.all([
    admin.from('robot_reglages').select('actif').eq('washer_id', washerId).maybeSingle(),
    admin.from('robot_questions').select(colonnes).eq('washer_id', washerId).is('reglee_le', null).order('created_at', { ascending: false }).limit(50),
    admin.from('robot_questions').select(colonnes).eq('washer_id', washerId).not('reponse', 'is', null).order('created_at', { ascending: false }).limit(MAX_APPRISES),
  ])
  const erreur = reglages.error ?? attente.error ?? apprises.error
  if (erreur) {
    if (migrationEnAttente(erreur)) return { pret: false, actif: true, enAttente: [], apprises: [] }
    throw erreur
  }
  return {
    pret: true, actif: reglages.data?.actif === true,
    enAttente: ((attente.data ?? []) as Ligne[]).map(l => ({ id: l.id, question: l.question, client: l.client_nom, telephone: l.client_telephone, essai: l.essai, creeLe: l.created_at })),
    apprises: ((apprises.data ?? []) as Ligne[]).map(l => ({ id: l.id, question: l.question, reponse: l.reponse! })),
  }
}

/** Le client a précisé sa demande : elle remplace celle qui attend, au lieu d'en faire une deuxième. `false` : plus en attente. */
export async function completerQuestion(admin: Admin, washerId: string, ancienne: string, question: string): Promise<boolean> {
  const { data, error } = await admin.from('robot_questions').update({ question }).eq('washer_id', washerId).eq('question', ancienne).is('reglee_le', null).select('id')
  if (error && !migrationEnAttente(error)) throw error
  return !!data?.length
}

/** `false` : table pas encore créée. */
export async function garderQuestion(admin: Admin, washerId: string, q: { question: string; client: string | null; telephone: string | null; essai: boolean }): Promise<boolean> {
  const { error } = await admin.from('robot_questions').insert({ washer_id: washerId, question: q.question, client_nom: q.client, client_telephone: q.telephone, essai: q.essai })
  if (error && !migrationEnAttente(error)) throw error
  return !error
}
