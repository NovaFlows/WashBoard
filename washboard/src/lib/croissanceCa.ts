// Carte « Chiffre d'affaires » de l'accueil sur ordinateur : l'encaissé cumulé de la période en
// cours, face à celui de la période précédente.
//
// Même définition de l'encaissé que Chiffres › Argent (`chiffresArgent.ts`) : rendez-vous terminés,
// nets de remise, plus les factures écrites à la main et marquées payées.
//
// L'écart se mesure À LA MÊME DATE (le 12 du mois contre le 12 du mois d'avant). Comparer douze
// jours à un mois entier ferait croire à une chute chaque début de mois.

import { revenuNet } from './pricing'
import { ajouterJours, deplacer, jourParisDe, plageDe } from './chiffresPeriode'
import type { ReservationArgent } from './chiffresArgent'

export type TypeCroissance = 'semaine' | 'mois' | 'annee'

/** Montant encaissé par jour (`AAAA-MM-JJ`) ; les jours sans recette sont absents. */
export type EncaisseParJour = Record<string, number>

export type Croissance = {
  /** Jours de la période en cours, du premier au dernier (à venir compris). */
  jours: string[]
  /** Cumul de la période en cours, un point par jour, jusqu'à aujourd'hui seulement. */
  actuel: number[]
  /** Cumul de la période précédente, sur toute sa durée. */
  precedent: number[]
  /** Encaissé de la période en cours. */
  total: number
  /** Encaissé de la période précédente au même jour. */
  precedentMemeJour: number
  /** `total − precedentMemeJour`, sur les montants arrondis à l'euro, comme ils s'affichent. */
  ecart: number
  /** `null` quand il n'y avait rien à la même date : aucun pourcentage n'a de sens. */
  pourcent: number | null
}

/** Premier jour utile à la carte : le 1er janvier de l'année dernière. */
export const debutCroissance = (aujourdhui: string): string => `${Number(aujourdhui.slice(0, 4)) - 1}-01-01`

export function encaisseParJour(lignes: ReservationArgent[], fuseau?: string): EncaisseParJour {
  const parJour: EncaisseParJour = {}
  for (const l of lignes) {
    if (l.status !== 'done') continue
    const jour = jourParisDe(l.scheduled_at, fuseau)
    if (!jour) continue
    const net = revenuNet([{ booked_price: l.booked_price, smart_discount: l.smart_discount ?? null, is_smart_slot: l.is_smart_slot ?? null }])
    parJour[jour] = (parJour[jour] ?? 0) + net
  }
  return parJour
}

function joursEntre(debut: string, fin: string): string[] {
  const jours: string[] = []
  for (let j = debut; j <= fin; j = ajouterJours(j, 1)) jours.push(j)
  return jours
}

function cumuler(jours: string[], parJour: EncaisseParJour): number[] {
  let somme = 0
  return jours.map(j => (somme += parJour[j] ?? 0))
}

export function croissance(type: TypeCroissance, parJour: EncaisseParJour, aujourdhui: string): Croissance {
  const periode = { type, ref: aujourdhui }
  const plage = plageDe(periode)
  const plagePrec = plageDe(deplacer(periode, -1, aujourdhui))
  const jours = joursEntre(plage.debut, plage.fin)
  const precedent = cumuler(joursEntre(plagePrec.debut, plagePrec.fin), parJour)

  const rang = jours.indexOf(aujourdhui)
  const cumul = cumuler(jours, parJour)
  const actuel = cumul.slice(0, rang + 1)
  // Un rendez-vous terminé avant sa date compte déjà dans Chiffres : il compte donc ici aussi.
  actuel[rang] = cumul[cumul.length - 1]

  const total = actuel[rang]
  // Le dernier jour d'une période se compare à la période précédente entière (28 février / 31 janvier).
  const precedentMemeJour = precedent[rang === jours.length - 1 ? precedent.length - 1 : Math.min(rang, precedent.length - 1)]
  const ecart = Math.round(total) - Math.round(precedentMemeJour)
  return {
    jours, actuel, precedent, total, precedentMemeJour, ecart,
    pourcent: Math.round(precedentMemeJour) > 0 ? Math.round((ecart / Math.round(precedentMemeJour)) * 100) : null,
  }
}

/** Graduations rondes (0, 500, 1 000…) qui couvrent `max` en trois ou quatre pas. */
export function graduations(max: number): number[] {
  const brut = Math.max(max, 10) / 3
  const puissance = 10 ** Math.floor(Math.log10(brut))
  const pas = [1, 2, 2.5, 5, 10].map(m => m * puissance).find(p => p >= brut - 1e-9)!
  const n = Math.ceil(Math.max(max, 10) / pas - 1e-9)
  return Array.from({ length: n + 1 }, (_, i) => i * pas)
}
