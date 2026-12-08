import { describe, it, expect } from 'vitest'
import { dateDepuisMinutes, minutesDepuisMinuitDe, nouveauDebutMin, PAS_MIN } from './glisserRdv'

const base = { dureeMin: 60, minParPx: 1, plageDebutMin: 8 * 60, plageFinMin: 20 * 60 }

describe('nouveauDebutMin', () => {
  it('descendre de 30 px à 1 min/px décale de 30 minutes', () => {
    expect(nouveauDebutMin({ ...base, debutMin: 14 * 60, deltaPx: 30 })).toBe(14 * 60 + 30)
  })
  it('monter décale vers l’avant dans la journée (heure plus tôt)', () => {
    expect(nouveauDebutMin({ ...base, debutMin: 14 * 60, deltaPx: -45 })).toBe(13 * 60 + 15)
  })
  it('se cale sur le quart d’heure', () => {
    expect(nouveauDebutMin({ ...base, debutMin: 14 * 60, deltaPx: 22 })).toBe(14 * 60 + 15)
    expect(nouveauDebutMin({ ...base, debutMin: 14 * 60, deltaPx: 23 })).toBe(14 * 60 + 30)
    expect(PAS_MIN).toBe(15)
  })
  it('un tout petit geste ne change rien, même si le début n’est pas sur un quart d’heure', () => {
    expect(nouveauDebutMin({ ...base, debutMin: 14 * 60 + 10, deltaPx: 3 })).toBe(14 * 60 + 10)
    expect(nouveauDebutMin({ ...base, debutMin: 14 * 60 + 10, deltaPx: -7 })).toBe(14 * 60 + 10)
  })
  it('ne sort pas de la plage affichée : début au plus tôt', () => {
    expect(nouveauDebutMin({ ...base, debutMin: 9 * 60, deltaPx: -500 })).toBe(8 * 60)
  })
  it('ne sort pas de la plage affichée : la fin du rendez-vous reste dans la plage', () => {
    expect(nouveauDebutMin({ ...base, debutMin: 18 * 60, deltaPx: 500 })).toBe(19 * 60)
  })
  it('tient compte de l’échelle de la grille (minutes par pixel)', () => {
    expect(nouveauDebutMin({ ...base, minParPx: 0.5, debutMin: 14 * 60, deltaPx: 60 })).toBe(14 * 60 + 30)
  })
  it('un rendez-vous plus long que la plage reste au début de la plage', () => {
    expect(nouveauDebutMin({ ...base, dureeMin: 15 * 60, debutMin: 9 * 60, deltaPx: 100 })).toBe(8 * 60)
  })
})

describe('dateDepuisMinutes / minutesDepuisMinuitDe', () => {
  it('reconstitue la date locale à l’heure voulue et lit l’heure en minutes', () => {
    const jour = new Date(2026, 11, 9, 3, 7)
    const d = dateDepuisMinutes(jour, 14 * 60 + 45)
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()]).toEqual([2026, 11, 9, 14, 45])
    expect(minutesDepuisMinuitDe(d)).toBe(14 * 60 + 45)
  })
})
