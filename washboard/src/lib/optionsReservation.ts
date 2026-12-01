// Options et véhicules d'une réservation publique, refaits depuis le catalogue.
//
// Le navigateur envoie, pour chaque option, un libellé, un prix et une durée. Seul
// l'identifiant est retenu : le reste est relu dans la prestation. Une durée inventée
// (100 000 min, ou négative) bloquait sinon tous les créneaux d'un laveur, ou passait
// sous une plage qu'il avait bloquée (audit Claude Security, 2026-11-30, F3 et F18).

import { estPrestationSupplementaire } from './plusieursPrestations'
import type { ServiceAddon } from '@/types'

export const MAX_VEHICULES = 99

type OptionRecue = { id?: string; label?: string; price?: number; category?: string; duration_minutes?: number }
type OptionCatalogue = { id?: string; label?: string; price?: number; category?: string; duration_minutes?: number }

const cle = (o: { id?: string; label?: string }) => String(o.id ?? o.label ?? '')

/** Durée d'option acceptable : entière, positive ou nulle, au plus une journée. */
export function dureeOption(minutes: unknown): number {
  const n = Math.round(Number(minutes ?? 0))
  if (!Number.isFinite(n) || n <= 0) return 0
  return Math.min(n, 24 * 60)
}

/** Les options reçues, réécrites depuis le catalogue de la prestation. Une option inconnue
 *  est retirée, une option en double n'est gardée qu'une fois. Une prestation supplémentaire
 *  (déjà relue en base par `normaliserPrestationsSupplementaires`) garde ses valeurs, durée bornée. */
export function optionsAuCatalogue(
  recues: OptionRecue[] | null | undefined,
  catalogue: OptionCatalogue[] | null | undefined,
): ServiceAddon[] {
  const parCle = new Map((catalogue ?? []).map(a => [cle(a), a]))
  const vues = new Set<string>()
  const sortie: ServiceAddon[] = []
  for (const o of recues ?? []) {
    const k = cle(o)
    if (!k || vues.has(k)) continue
    if (estPrestationSupplementaire(o)) {
      vues.add(k)
      sortie.push({ id: String(o.id), label: String(o.label ?? ''), price: Math.max(0, Number(o.price ?? 0)), category: String(o.category ?? ''), duration_minutes: dureeOption(o.duration_minutes) })
      continue
    }
    const c = parCle.get(k)
    if (!c) continue
    vues.add(k)
    sortie.push({
      id: String(c.id ?? o.id ?? k),
      label: String(c.label ?? ''),
      price: Math.max(0, Number(c.price ?? 0)),
      category: String(c.category ?? o.category ?? ''),
      duration_minutes: dureeOption(c.duration_minutes),
    })
  }
  return sortie
}

/** Nombre total de véhicules : la somme du détail quand il existe, sinon le nombre reçu. Borné. */
export function nombreVehicules(detail: { count: number }[] | null | undefined, recu: number | null | undefined): number {
  const n = detail?.length ? detail.reduce((s, v) => s + Math.max(1, Math.round(v.count)), 0) : Math.max(1, Math.round(recu ?? 1))
  return Math.min(MAX_VEHICULES, n)
}
