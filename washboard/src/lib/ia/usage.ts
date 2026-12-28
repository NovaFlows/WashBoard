import type { SupabaseClient } from '@supabase/supabase-js'
import { ajouterJours, aujourdhuiParis } from '@/lib/chiffresPeriode'
import { logger } from '@/lib/logger'
import { migrationEnAttente } from '@/lib/migrationEnAttente'
import { planEffectif, type AbonnementInfo, type Plan } from '@/lib/plan'

// Limite d'utilisation de « Mon équipe » par jour, montrée en pourcentage comme le fait Claude (Alexandre, 2026-12-28).
// On compte ce que chaque réponse coûte vraiment, pas le nombre de messages : une petite question prend peu, un point complet davantage.
// L'unité est le millionième de dollar. Table `usage_equipe_ia` : un total par laveur et par jour, jamais le contenu.

/** Tarif de Claude Haiku 5.5, en dollars par million de jetons, donc en millionièmes de dollar par jeton. */
const TARIF = { entree: 0.1, cacheEcrit: 0.125, cacheLu: 0.01, sortie: 0.5 }
/** Au-delà de cette taille de demande, Anthropic facture cinq fois plus cher. */
const LONGUE_DEMANDE = 100_000

/** Ce qu'un laveur peut dépenser par jour. Au pire, s'il va au bout chaque jour : 1,50 $ par mois en Starter, 4,50 $ en Pro, 9 $ en Business. */
export const BUDGET_JOUR: Record<Plan, number> = { decouverte: 0, starter: 50_000, pro: 150_000, business: 300_000 }

/** Lancement (Alexandre, 2026-12-28) : limites doublées pour toutes les offres, dernier jour compris. Ensuite, tout revient seul à la normale. */
const LANCEMENT = { du: '2026-12-28', au: '2027-01-03' }
export const lancementEnCours = (jour: string): boolean => jour >= LANCEMENT.du && jour <= LANCEMENT.au
export const budgetDuJour = (plan: Plan, jour: string): number => BUDGET_JOUR[plan] * (lancementEnCours(jour) ? 2 : 1)

export type JetonsUtilises = { input_tokens: number; output_tokens: number; cache_creation_input_tokens?: number | null; cache_read_input_tokens?: number | null }
export function coutReponse(u: JetonsUtilises): number {
  const ecrit = u.cache_creation_input_tokens ?? 0, lu = u.cache_read_input_tokens ?? 0
  const facteur = u.input_tokens + ecrit + lu > LONGUE_DEMANDE ? 5 : 1
  return Math.ceil(facteur * (u.input_tokens * TARIF.entree + ecrit * TARIF.cacheEcrit + lu * TARIF.cacheLu + u.output_tokens * TARIF.sortie))
}

/** De 0 à 100. Une première question compte toujours au moins 1 %, et 100 % ne s'affiche que si la limite est vraiment atteinte. */
export function pourcentage(depense: number, plan: Plan, jour: string): number {
  const budget = budgetDuJour(plan, jour)
  if (depense >= budget) return 100
  return depense > 0 ? Math.min(99, Math.max(1, Math.round(depense / budget * 100))) : 0
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Admin = SupabaseClient<any, any, any>
type Laveur = AbonnementInfo & { id: string }
/** Table pas encore créée, ou base muette : on compte dans la mémoire du serveur. Moins sûr, mais jamais sans limite. */
const memoire = new Map<string, number>()
const cle = (id: string, jour: string) => `${id}|${jour}`
const absente = (e: unknown) => migrationEnAttente(e) || (e as { code?: string } | null)?.code === 'PGRST202'

/** Le jour du laveur : à Cayenne, la limite revient à minuit de Cayenne. */
export const jourUsage = (maintenant: number, fuseau: string): string => aujourdhuiParis(maintenant, fuseau)

export async function lireUsage(admin: Admin, w: Laveur, jour: string): Promise<number> {
  const { data, error } = await admin.from('usage_equipe_ia').select('montant').eq('washer_id', w.id).eq('jour', jour).maybeSingle()
  if (error && !absente(error)) logger.error('ia.usage_illisible', { washerId: w.id }, error)
  const enMemoire = memoire.get(cle(w.id, jour)) ?? 0
  return Math.max(enMemoire, error ? 0 : Number(data?.montant ?? 0))
}

/** Pour l'écran, à son ouverture. */
export async function lireUsageDuJour(admin: Admin, w: Laveur, fuseau: string): Promise<{ depense: number; jour: string }> {
  const jour = jourUsage(Date.now(), fuseau)
  return { depense: await lireUsage(admin, w, jour), jour }
}

/** Ajoute, et rend le total du jour. L'addition est faite par la base : deux réponses en même temps comptent toutes les deux. */
export async function ajouterUsage(admin: Admin, w: Laveur, jour: string, montant: number): Promise<number> {
  const { data, error } = await admin.rpc('ajouter_usage_equipe', { p_washer_id: w.id, p_jour: jour, p_montant: montant })
  if (!error && typeof data === 'number') return data
  if (error && !absente(error)) logger.error('ia.usage_non_compte', { washerId: w.id, montant }, error)
  const veille = ajouterJours(jour, -1)
  for (const k of memoire.keys()) if (k.split('|')[1] < veille) memoire.delete(k)
  const total = (memoire.get(cle(w.id, jour)) ?? 0) + montant
  memoire.set(cle(w.id, jour), total)
  return total
}

export type UsageEquipe = { pourcent: number; /** Une offre au-dessus donne une limite plus haute. */ plusHaut: boolean }
export function usagePourEcran(depense: number, w: Laveur, jour: string): UsageEquipe {
  const plan = planEffectif(w)
  return { pourcent: pourcentage(depense, plan, jour), plusHaut: plan === 'starter' }
}
