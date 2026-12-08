import type { SupabaseClient } from '@supabase/supabase-js'
import { effectiveDuration, addonsDuration } from './pricing'

// Un laveur (employé) ne peut pas faire deux rendez-vous en même temps : on ne lui attribue pas un rendez-vous
// qui chevauche un autre rendez-vous qu'il a déjà (hors annulés). Règle partagée par l'écran (laveur grisé) et par
// l'API (refus 409), pour que le serveur reste la seule autorité.

export type RdvPlage = {
  id?: string
  scheduled_at: string
  ends_at?: string | null
  vehicle_count?: number | null
  selected_addons?: { duration_minutes?: number }[] | null
  services?: { duration_minutes: number } | { duration_minutes: number }[] | null
}

const COLONNES_PLAGE = 'id, scheduled_at, ends_at, vehicle_count, selected_addons, services(duration_minutes)'

function dureeService(s: RdvPlage['services']): number {
  const unique = Array.isArray(s) ? s[0] : s
  return unique?.duration_minutes ?? 60
}

/** Début du rendez-vous, en millisecondes. */
export const debutDuRdv = (b: RdvPlage): number => new Date(b.scheduled_at).getTime()

/** Fin du rendez-vous : `ends_at` quand il est renseigné, sinon calculée comme l'agenda (durée + options, véhicules). */
export function finDuRdv(b: RdvPlage): number {
  if (b.ends_at) {
    const fin = new Date(b.ends_at).getTime()
    if (!Number.isNaN(fin) && fin > debutDuRdv(b)) return fin
  }
  const duree = effectiveDuration(dureeService(b.services) + addonsDuration(b.selected_addons ?? null), b.vehicle_count ?? null)
  return debutDuRdv(b) + duree * 60_000
}

export function seChevauchent(a: RdvPlage, b: RdvPlage): boolean {
  return debutDuRdv(a) < finDuRdv(b) && finDuRdv(a) > debutDuRdv(b)
}

/**
 * Pour chaque laveur déjà pris sur ce rendez-vous : la fin de l'autre rendez-vous qui le retient
 * (identifiant du membre → fin en millisecondes). Le rendez-vous lui-même est exclu, ainsi que les annulés.
 * Lecture filtrée sur le washer_id : jamais le rendez-vous d'une autre entreprise.
 */
export async function laveursOccupes(
  admin: SupabaseClient,
  washerId: string,
  rdvId: string,
  rdv: RdvPlage,
  /** Rendez-vous à ignorer en plus de `rdvId` : lors d'un échange, les deux rendez-vous qui changent de mains. */
  exclure: string[] = [],
): Promise<{ occupes: Map<string, number>; erreur: { code?: string } | null }> {
  const fin = finDuRdv(rdv)
  const { data, error } = await admin
    .from('bookings')
    .select(`assigned_member_id, ${COLONNES_PLAGE}`)
    .eq('washer_id', washerId)
    .not('assigned_member_id', 'is', null)
    .neq('id', rdvId)
    .neq('status', 'cancelled')
    // Fenêtre large (la durée d'un rendez-vous ne dépasse pas la journée) ; le chevauchement exact est tranché en JS.
    .gte('scheduled_at', new Date(debutDuRdv(rdv) - 24 * 3600_000).toISOString())
    .lt('scheduled_at', new Date(fin).toISOString())
    .limit(500)
  const occupes = new Map<string, number>()
  if (error) return { occupes, erreur: error }
  for (const b of (data ?? []) as unknown as (RdvPlage & { assigned_member_id: string })[]) {
    if (b.id && exclure.includes(b.id)) continue
    if (!seChevauchent(rdv, b)) continue
    occupes.set(b.assigned_member_id, Math.max(occupes.get(b.assigned_member_id) ?? 0, finDuRdv(b)))
  }
  return { occupes, erreur: null }
}

export const COLONNES_PLAGE_RDV = COLONNES_PLAGE
