import type { SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
import { VEHICLE_LABELS } from '@/lib/vehicle-labels'
import { hasFeature, quotaReservations } from '@/lib/plan'
import { masquerVerrouillees, seuilsVerrouillage } from '@/lib/reservationsVerrouillees'
import type { Membre } from './equipe'
import { terrainOuvert } from './services'
import type { AppelRoute } from './session'

// Ce que partagent les outils de l'assistant (outils.ts : l'agenda et les chiffres ; outilsReglages.ts : tout ce qui se règle).

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Admin = SupabaseClient<any, any, any>
export type LaveurIA = { id: string; slug: string; name: string; user_id: string } & Record<string, unknown>
export type ContexteIA = {
  admin: Admin; washer: LaveurIA; fuseau: string; peutModifier: boolean; maintenant: number
  /** Les gestes « terrain » pour CE branchement (`terrainPourConnexion`). Absent : ceux du compte (`terrainOuvert`), comme dans « Mon équipe ». */
  terrain?: boolean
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
  /** `seul` : l'outil n'existe que sur les comptes d'essai (`terrainOuvert`). Sinon, ce qui change pour eux dans un outil ouvert à tous. */
  essai?: 'seul' | { description?: string; schema?: z.ZodObject }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  faire: (ctx: ContexteIA, a: any) => Promise<unknown>
}

/** Les gestes « terrain » de ce contexte : ceux du branchement s'il est connu, sinon ceux du compte. */
export const terrainDe = (ctx: Pick<ContexteIA, 'terrain' | 'washer'>): boolean => ctx.terrain ?? terrainOuvert(ctx.washer.slug)
/** L'outil existe-t-il pour ce compte (ou ce branchement, `terrain`) ? */
export const outilOuvert = (o: Outil, slug: string | undefined, terrain: boolean = terrainOuvert(slug)): boolean => o.essai !== 'seul' || terrain
/** Ce que l'assistant de ce compte (ou de ce branchement) lit de l'outil. */
export function outilPour(o: Outil, slug: string | undefined, terrain: boolean = terrainOuvert(slug)): Pick<Outil, 'description' | 'schema'> {
  const e = typeof o.essai === 'object' && terrain ? o.essai : null
  return { description: e?.description ?? o.description, schema: e?.schema ?? o.schema }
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

export async function lireCategories(ctx: Pick<ContexteIA, 'admin' | 'washer'>) {
  const { data, error } = await ctx.admin.from('service_categories').select('*').eq('washer_id', ctx.washer.id)
  if (error) throw new Error('Lecture des catégories impossible')
  return (data ?? []).map(c => ({ id: c.id as string, name: c.name as string, types: (c.types ?? []) as { id: string; name: string }[] }))
}

export async function lirePrestations(ctx: Pick<ContexteIA, 'admin' | 'washer'>) {
  const [s, categories] = await Promise.all([ctx.admin.from('services').select('*').eq('washer_id', ctx.washer.id).order('created_at'), lireCategories(ctx)])
  if (s.error) throw new Error('Lecture des prestations impossible')
  return (s.data ?? []).map(p => {
    const types = categories.find(x => x.id === p.category_id)?.types ?? []
    const ids = (p.vehicle_types ?? []) as string[]
    return { ...p, types: ids.map(id => ({ id, nom: types.find(t => t.id === id)?.name ?? VEHICLE_LABELS[id] ?? null })).filter(t => t.nom) as { id: string; nom: string }[] } as Rdv
  })
}

/** Le rendez-vous de CE laveur, déverrouillé et encore modifiable. */
export async function rdvModifiable(ctx: ContexteIA, id: string): Promise<Rdv> {
  const { data, error } = await ctx.admin.from('bookings').select('*, services(name, duration_minutes)').eq('id', id).eq('washer_id', ctx.washer.id).maybeSingle()
  if (error) throw new Error('Lecture du rendez-vous impossible')
  if (!data) throw new Refus('Rendez-vous introuvable. Relis le planning pour retrouver le bon identifiant.')
  const [vu] = masquerVerrouillees([data], await seuilsVerrouillage(ctx.admin, ctx.washer, quotaReservations(ctx.washer as never)))
  if (vu.verrouillee) throw new Refus('Cette réservation dépasse le quota de l’offre du laveur : elle ne peut pas être modifiée.')
  if (data.status === 'cancelled') throw new Refus('Ce rendez-vous est annulé : il ne peut plus être modifié.')
  if (data.status === 'done') throw new Refus('Ce rendez-vous est terminé : il se corrige dans WashBoard.')
  return data
}

/** Vérifie que la ligne est bien à CE laveur avant toute action, et la rend. */
export async function ligneDe(ctx: ContexteIA, table: string, id: string, quoi: string): Promise<Rdv> {
  const { data, error } = await ctx.admin.from(table).select('*').eq('id', id).eq('washer_id', ctx.washer.id).maybeSingle()
  if (error) throw new Error(`Lecture impossible : ${table}`)
  if (!data) throw new Refus(`${quoi} introuvable.`)
  return data
}

export function verifierCompta(ctx: ContexteIA) {
  if (!hasFeature(ctx.washer as never, 'compta')) throw new Refus('La comptabilité n’est pas comprise dans l’offre de ce laveur.')
}
