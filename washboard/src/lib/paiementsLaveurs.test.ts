import { describe, it, expect } from 'vitest'
import { echeanceEnClair, joursAvant, potentielPayant } from './paiementsLaveurs'

// Jeudi 10 décembre 2026, 10h à Paris.
const NOW = new Date('2026-12-10T09:00:00Z')
const ilYaJ = (j: number) => new Date(NOW.getTime() - j * 864e5).toISOString()

describe('échéance', () => {
  it('compte les jours à l’heure de Paris', () => {
    // 23h30 UTC le 10 = 00h30 le 11 à Paris : demain.
    expect(joursAvant('2026-12-10T23:30:00Z', NOW)).toBe(1)
  })
  it('dit aujourd’hui, demain, dans n j, en retard', () => {
    expect(echeanceEnClair('2026-12-10T08:00:00Z', NOW)).toBe('aujourd’hui')
    expect(echeanceEnClair('2026-12-11T08:00:00Z', NOW)).toBe('demain')
    expect(echeanceEnClair('2026-12-15T08:00:00Z', NOW)).toBe('dans 5 j')
    expect(echeanceEnClair('2026-12-07T08:00:00Z', NOW)).toBe('en retard de 3 j')
  })
})

describe('potentielPayant', () => {
  const base = { pagePrete: true, visites30: 0, reservations30: 0 }
  it('page pas prête : peu probable', () => {
    expect(potentielPayant({ ...base, pagePrete: false, derniereConnexion: ilYaJ(0) }, NOW)).toBe('faible')
  })
  it('jamais connecté ou silencieux depuis plus de 14 jours : peu probable', () => {
    expect(potentielPayant({ ...base, derniereConnexion: null }, NOW)).toBe('faible')
    expect(potentielPayant({ ...base, visites30: 20, derniereConnexion: ilYaJ(15) }, NOW)).toBe('faible')
  })
  it('page prête, de l’activité, connecté cette semaine : fort', () => {
    expect(potentielPayant({ ...base, visites30: 5, derniereConnexion: ilYaJ(2) }, NOW)).toBe('fort')
    expect(potentielPayant({ ...base, reservations30: 1, derniereConnexion: ilYaJ(7) }, NOW)).toBe('fort')
  })
  it('page prête mais peu d’activité, ou un peu de silence : moyen', () => {
    expect(potentielPayant({ ...base, visites30: 4, derniereConnexion: ilYaJ(1) }, NOW)).toBe('moyen')
    expect(potentielPayant({ ...base, visites30: 20, derniereConnexion: ilYaJ(10) }, NOW)).toBe('moyen')
  })
})
