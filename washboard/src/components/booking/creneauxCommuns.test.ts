import { describe, it, expect } from 'vitest'
import { ENTETES_SEMAINE, MOIS_LONGS, MONTH_NAMES, embedDuration, grilleDuMois, memeJour } from './creneauxCommuns'

// Ce que partagent la page de réservation actuelle et l'ancienne (laveurs en mode `custom`).

describe('embedDuration', () => {
  it('lit la durée d’un objet, du premier élément d’un tableau, et 60 min à défaut', () => {
    expect(embedDuration({ duration_minutes: 45 })).toBe(45)
    expect(embedDuration([{ duration_minutes: 90 }, { duration_minutes: 10 }])).toBe(90)
    expect(embedDuration(null)).toBe(60)
    expect(embedDuration([])).toBe(60)
  })
})

describe('grilleDuMois', () => {
  it('décale le 1er sur son jour de semaine, lundi en premier', () => {
    // 1er février 2026 : un dimanche, donc six cases vides avant.
    const g = grilleDuMois(new Date(2026, 1, 15))
    expect(g.slice(0, 6).every(c => c === null)).toBe(true)
    expect(g[6]).toEqual(new Date(2026, 1, 1))
    expect(g).toHaveLength(6 + 28)
  })

  it('ne met aucune case vide quand le mois commence un lundi', () => {
    // 1er juin 2026 : un lundi, 30 jours.
    const g = grilleDuMois(new Date(2026, 5, 1))
    expect(g[0]).toEqual(new Date(2026, 5, 1))
    expect(g).toHaveLength(30)
    expect(g[29]).toEqual(new Date(2026, 5, 30))
  })

  it('compte 29 jours en février d’une année bissextile', () => {
    expect(grilleDuMois(new Date(2028, 1, 1)).filter(c => c !== null)).toHaveLength(29)
  })
})

describe('memeJour et libellés', () => {
  it('compare le jour, pas l’heure', () => {
    expect(memeJour(new Date(2026, 5, 1, 8), new Date(2026, 5, 1, 22))).toBe(true)
    expect(memeJour(new Date(2026, 5, 1), new Date(2026, 5, 2))).toBe(false)
  })

  it('douze mois, sept jours', () => {
    expect(MONTH_NAMES).toHaveLength(12)
    expect(MOIS_LONGS).toHaveLength(12)
    expect(ENTETES_SEMAINE).toHaveLength(7)
  })
})
