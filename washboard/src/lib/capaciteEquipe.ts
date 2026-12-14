import type { SupabaseClient } from '@supabase/supabase-js'
import { aComptesEmployes, hasFeature, type AbonnementInfo } from './plan'
import { logger } from './logger'

// Capacité des créneaux d'une entreprise Business : le réglage manuel « Nombre de laveurs » (`team_size`) reste la
// référence, mais les comptes employés ACTIFS la font monter : jamais en dessous de leur nombre. Un manager qui
// crée un employé n'a donc rien d'autre à régler pour que celui-ci soit réservable, et ajouter un employé ne peut
// pas faire baisser une capacité qu'il avait réglée plus haut (il peut laver lui-même en plus de ses employés).
//
// Fermé en cas de doute : hors Business, ou si la table est absente / illisible, on retombe sur `team_size`,
// c'est-à-dire sur le comportement d'avant. Une lecture ratée ne doit jamais ouvrir plus de créneaux.

/** Pure : la capacité retenue d'après le réglage manuel et le nombre d'employés actifs. */
export function capaciteAvecEmployes(teamSize: number | null | undefined, employesActifs: number): number {
  return Math.max(1, teamSize ?? 1, employesActifs)
}

/** Nombre d'employés actifs, 0 si la table n'existe pas encore ou en cas d'erreur de lecture. */
export async function employesActifs(admin: SupabaseClient, washerId: string): Promise<number> {
  const { count, error } = await admin
    .from('washer_members')
    .select('id', { count: 'exact', head: true })
    .eq('washer_id', washerId)
    .eq('active', true)
  if (error) {
    if (error.code !== '42P01' && error.code !== 'PGRST205') logger.error('capacite.employes.lecture', { washerId }, error)
    return 0
  }
  return count ?? 0
}

/**
 * La capacité à utiliser pour ce laveur. N'interroge la table que pour une entreprise Business (aucun coût
 * ni changement pour les autres comptes).
 */
export async function capaciteEquipe(
  admin: SupabaseClient,
  washer: (AbonnementInfo & { id: string; team_size?: number | null }) | null | undefined,
): Promise<number> {
  // Sans la gestion d'équipe (Business, ou client historique), un seul laveur : le chiffre resté en base d'une ancienne
  // offre Business ne compte plus. Sans cela, un laveur redescendu en Starter continuerait d'accepter 3 rendez-vous à la fois.
  if (!washer || !hasFeature(washer, 'multi_laveurs')) return 1
  const manuel = Math.max(1, washer.team_size ?? 1)
  if (!aComptesEmployes(washer)) return manuel
  return capaciteAvecEmployes(manuel, await employesActifs(admin, washer.id))
}
