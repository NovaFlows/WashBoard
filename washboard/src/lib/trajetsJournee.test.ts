import { describe, it, expect } from 'vitest'
import { dateDuJour, verdictsCreneaux, type AnalyseJournee } from './trajetsJournee'

// Vendredi 11 septembre 2026 à Paris (UTC+2). Un rendez-vous de 10:00 à 11:00 à Paris
// (08:00-09:00 UTC), à 20 min de route du client dans les deux sens.
const JOUR = dateDuJour('2026-09-11')
const analyse = (actif = true): AnalyseJournee => ({
  contraintes: [{ start: '2026-09-11T08:00:00Z', end: '2026-09-11T09:00:00Z', travelToNew: 20 * 60, travelFromNew: 20 * 60 }],
  fenetres: [{ start: '2026-09-11T06:30:00Z', end: '2026-09-11T10:30:00Z' }],
  remise: { type: 'fixed', value: 10 },
  actif,
})

describe('dateDuJour', () => {
  it('porte le jour civil demandé', () => {
    expect([JOUR.getFullYear(), JOUR.getMonth() + 1, JOUR.getDate()]).toEqual([2026, 9, 11])
  })
})

describe('verdictsCreneaux', () => {
  it('refuse un horaire qui chevauche ou ne laisse pas le temps de route', () => {
    const v = verdictsCreneaux(analyse(), JOUR, ['09:00', '10:00', '11:10', '11:30'], 60, 'Europe/Paris')
    expect(v.infaisables).toEqual(['09:00', '10:00', '11:10'])
  })

  it('signale comme avantageux un horaire faisable dans la fenêtre du rendez-vous voisin', () => {
    const v = verdictsCreneaux(analyse(), JOUR, ['11:30', '14:00'], 60, 'Europe/Paris')
    expect(v.avantageux).toEqual(['11:30'])
  })

  it('aucun horaire avantageux quand le laveur ne propose pas la remise', () => {
    expect(verdictsCreneaux(analyse(false), JOUR, ['11:30'], 60, 'Europe/Paris').avantageux).toEqual([])
  })

  it('ne renvoie que des heures demandées, jamais celle des autres rendez-vous', () => {
    const v = verdictsCreneaux(analyse(), JOUR, ['14:00'], 60, 'Europe/Paris')
    expect(v).toEqual({ infaisables: [], avantageux: [] })
  })
})
