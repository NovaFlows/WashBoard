import type { SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
import { logger } from '@/lib/logger'
import { migrationEnAttente } from '@/lib/migrationEnAttente'
import { MAX_ACTIONS } from './discussion'
import { FICHES, GROUPE } from './equipe'
import type { Fils, MsgFil } from './fil'

// Les discussions avec « Mon équipe », enregistrées pour se retrouver sur le téléphone et sur l'ordinateur (Alexandre, 2026-12-28).
// Table `discussions_equipe` : une ligne par message, lue et écrite par le serveur seulement, effacée au bout de 30 jours.

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Admin = SupabaseClient<any, any, any>
const T = 'discussions_equipe'
const JOUR_MS = 86_400_000
export const CONSERVATION_JOURS = 30
/** Ce que l'écran montre par collègue. Le reste est gardé jusqu'aux 30 jours, sans alourdir l'ouverture. */
const MAX_AFFICHES = 100
const limite = (maintenant: number) => new Date(maintenant - CONSERVATION_JOURS * JOUR_MS).toISOString()

const message = z.object({
  id: z.uuid(), le: z.number(), de: z.enum(['moi', 'collegue', 'note']), texte: z.string().max(20_000),
  qui: z.string().refine(v => Object.hasOwn(FICHES, v)).optional(),
  etat: z.enum(['attente', 'validee', 'refusee', 'remplacee']).optional(),
  actions: z.array(z.object({ outil: z.string().max(60), titre: z.string().max(100), resume: z.string().max(400), args: z.record(z.string(), z.unknown()) })).max(MAX_ACTIONS).optional(),
  faites: z.array(z.object({ titre: z.string().max(100), ok: z.boolean() })).max(MAX_ACTIONS).optional(),
})
export type MessageGarde = z.infer<typeof message>
export const agentConnu = (v: unknown): v is string => typeof v === 'string' && (v === GROUPE || Object.hasOwn(FICHES, v))
/** Les messages envoyés par l'écran. `null` si l'un d'eux n'a pas la bonne forme ou est démesuré. */
export function lireMessages(v: unknown): MessageGarde[] | null {
  const lu = z.array(message).min(1).max(MAX_AFFICHES).safeParse(v)
  return lu.success && lu.data.every(m => JSON.stringify(m).length <= 40_000) ? lu.data : null
}

/** `null` : table absente ou base muette. L'écran garde alors les discussions sur l'appareil. */
export async function lireDiscussions(admin: Admin, washerId: string, maintenant = Date.now()): Promise<Fils | null> {
  const lus = await Promise.all([...Object.keys(FICHES), GROUPE].map(async agent => ({
    agent, ...await admin.from(T).select('id, cree_le, etat, contenu').eq('washer_id', washerId).eq('agent', agent).gt('cree_le', limite(maintenant)).order('cree_le', { ascending: false }).limit(MAX_AFFICHES),
  })))
  const panne = lus.find(l => l.error)?.error
  if (panne) { if (!migrationEnAttente(panne)) logger.error('ia.discussions_illisibles', { washerId }, panne); return null }
  return Object.fromEntries(lus.filter(l => l.data?.length).map(l => [l.agent, (l.data as { id: string; cree_le: string; etat: MsgFil['etat'] | null; contenu: Pick<MsgFil, 'de' | 'texte' | 'qui' | 'actions' | 'faites'> }[])
    .map(m => ({ ...m.contenu, id: m.id, le: Date.parse(m.cree_le), ...(m.etat ? { etat: m.etat } : {}) })).reverse()]))
}

/** Une proposition déjà validée le reste : un appareil en retard ne peut pas la remettre « en attente » et la faire lancer deux fois. */
export async function garderMessages(admin: Admin, washerId: string, agent: string, messages: readonly MessageGarde[], maintenant = Date.now()): Promise<void> {
  const { data, error } = await admin.from(T).select('id').eq('washer_id', washerId).eq('etat', 'validee').in('id', messages.map(m => m.id))
  if (error) throw error
  const validees = new Set((data ?? []).map((l: { id: string }) => l.id))
  const lignes = messages.filter(m => !validees.has(m.id) || m.etat === 'validee').map(({ id, le, etat, ...contenu }) => ({
    washer_id: washerId, id, agent, etat: etat ?? null, contenu,
    // L'horloge de l'appareil ne donne que l'ordre : une date folle ne doit ni échapper à l'effacement, ni passer devant tout le reste.
    cree_le: new Date(Math.abs(maintenant - le) < JOUR_MS || (le < maintenant && le > maintenant - CONSERVATION_JOURS * JOUR_MS) ? le : maintenant).toISOString(),
  }))
  if (!lignes.length) return
  const { error: echec } = await admin.from(T).upsert(lignes, { onConflict: 'washer_id,id' })
  if (echec) throw echec
}

export async function effacerDiscussion(admin: Admin, washerId: string, agent: string): Promise<void> {
  const { error } = await admin.from(T).delete().eq('washer_id', washerId).eq('agent', agent)
  if (error) throw error
}

/** « Valider » : le premier appareil l'emporte. `false` si la proposition a déjà reçu une réponse. Proposition jamais enregistrée ou base muette : on laisse faire. */
export async function prendreProposition(admin: Admin, washerId: string, id: string): Promise<boolean> {
  const { data, error } = await admin.from(T).update({ etat: 'validee' }).eq('washer_id', washerId).eq('id', id).eq('etat', 'attente').select('id')
  if (error) { if (!migrationEnAttente(error)) logger.error('ia.proposition_non_prise', { washerId }, error); return true }
  if (data?.length) return true
  const { data: connue } = await admin.from(T).select('id').eq('washer_id', washerId).eq('id', id).maybeSingle()
  return !connue
}

/** Chaque nuit, par la purge (api/cron/purge-accounts). */
export async function purgerDiscussions(admin: Admin, maintenant = Date.now()): Promise<void> {
  const { error } = await admin.from(T).delete().lt('cree_le', limite(maintenant))
  if (error && !migrationEnAttente(error)) logger.error('purge.discussions_equipe.delete_failed', {}, error)
}
