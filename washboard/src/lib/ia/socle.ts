import type { SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
import { VEHICLE_LABELS } from '@/lib/vehicle-labels'
import type { Membre } from './equipe'
import type { AppelRoute } from './session'

// Ce que partagent les outils de l'assistant (outils.ts : l'agenda et les chiffres ; outilsReglages.ts : tout ce qui se règle).

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Admin = SupabaseClient<any, any, any>
export type LaveurIA = { id: string; slug: string; name: string; user_id: string } & Record<string, unknown>
export type ContexteIA = {
  admin: Admin; washer: LaveurIA; fuseau: string; peutModifier: boolean; maintenant: number
  /** « Mon équipe », sur les comptes où elle est ouverte. */
  equipe?: readonly Membre[]
  agir: <T>(faire: (appeler: AppelRoute) => Promise<T>) => Promise<T>
}

export class Refus extends Error {}
export const jour = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe('Date AAAA-MM-JJ')
export const heure = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).describe('Heure HH:MM, heure locale du laveur')
export const identifiant = z.string().uuid()
export const forcer = z.boolean().optional().describe('true seulement si le laveur, prévenu du problème de planning, veut quand même continuer')

export type Outil = {
  titre: string; description: string; lecture: boolean; destructif?: boolean; schema: z.ZodObject
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  faire: (ctx: ContexteIA, a: any) => Promise<unknown>
}

export const sansAccents = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
export const heureCourte = (v: unknown) => (typeof v === 'string' ? v.slice(0, 5) : null)
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Rdv = Record<string, any>

export async function envoyer(ctx: ContexteIA, ...a: Parameters<AppelRoute>) {
  const r = await ctx.agir(appeler => appeler(...a))
  return verifierReponse(r)
}
export function verifierReponse(r: Awaited<ReturnType<AppelRoute>>) {
  if (r.ok) return r.donnees
  // Un refus (4xx) porte un message écrit pour le laveur ; une panne n'en dit rien.
  if (r.statut < 500 && typeof r.donnees.error === 'string') throw new Refus(r.donnees.error)
  throw new Error(`Route en échec (${r.statut})`)
}

export async function lireCategories(ctx: ContexteIA) {
  const { data, error } = await ctx.admin.from('service_categories').select('*').eq('washer_id', ctx.washer.id)
  if (error) throw new Error('Lecture des catégories impossible')
  return (data ?? []).map(c => ({ id: c.id as string, name: c.name as string, types: (c.types ?? []) as { id: string; name: string }[] }))
}

export async function lirePrestations(ctx: ContexteIA) {
  const [s, categories] = await Promise.all([ctx.admin.from('services').select('*').eq('washer_id', ctx.washer.id).order('created_at'), lireCategories(ctx)])
  if (s.error) throw new Error('Lecture des prestations impossible')
  return (s.data ?? []).map(p => {
    const types = categories.find(x => x.id === p.category_id)?.types ?? []
    const ids = (p.vehicle_types ?? []) as string[]
    return { ...p, types: ids.map(id => ({ id, nom: types.find(t => t.id === id)?.name ?? VEHICLE_LABELS[id] ?? null })).filter(t => t.nom) as { id: string; nom: string }[] } as Rdv
  })
}
