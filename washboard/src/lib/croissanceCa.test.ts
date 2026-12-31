import { describe, expect, it } from 'vitest'
import { croissance, debutCroissance, encaisseParJour, graduations } from './croissanceCa'

const rdv = (scheduled_at: string, booked_price: number, plus = {}) => ({ status: 'done', scheduled_at, booked_price, ...plus })

describe('encaisseParJour', () => {
  it('ne compte que le terminé, net de remise, au jour du laveur', () => {
    expect(encaisseParJour([
      rdv('2026-12-10T10:00:00Z', 100, { is_smart_slot: true, smart_discount: 10 }),
      rdv('2026-12-10T14:00:00Z', 50),
      { ...rdv('2026-12-10T15:00:00Z', 999), status: 'confirmed' },
      rdv('2026-12-11T01:00:00Z', 40),
    ], 'America/Cayenne')).toEqual({ '2026-12-10': 180 })
  })
})

describe('croissance', () => {
  it('compare au même jour du mois précédent, pas au mois entier', () => {
    const c = croissance('mois', { '2026-12-03': 200, '2026-12-12': 100, '2026-11-05': 240, '2026-11-20': 900 }, '2026-12-12')
    expect(c).toMatchObject({ total: 300, precedentMemeJour: 240, ecart: 60, pourcent: 25 })
    expect(c.actuel).toHaveLength(12)
    expect(c.jours).toHaveLength(31)
    expect(c.precedent.at(-1)).toBe(1140)
  })
  it('dernier jour d’un mois court : contre le mois précédent entier', () => {
    expect(croissance('mois', { '2027-01-31': 500 }, '2027-02-28').precedentMemeJour).toBe(500)
  })
  it('le 31 contre un mois de 30 jours', () => {
    expect(croissance('mois', { '2026-11-30': 80 }, '2026-12-31')).toMatchObject({ precedentMemeJour: 80, ecart: -80, pourcent: -100 })
  })
  it('semaine à cheval sur deux années', () => {
    const c = croissance('semaine', { '2026-12-28': 60, '2027-01-01': 40, '2026-12-22': 30 }, '2027-01-01')
    expect(c).toMatchObject({ total: 100, precedentMemeJour: 30, ecart: 70 })
  })
  it('année contre année', () => {
    expect(croissance('annee', { '2026-03-01': 100, '2025-03-01': 200, '2025-12-01': 999 }, '2026-06-01')).toMatchObject({ ecart: -100, pourcent: -50 })
  })
  it('pas de pourcentage sans rien avant', () => {
    expect(croissance('mois', { '2026-12-01': 50 }, '2026-12-02')).toMatchObject({ ecart: 50, pourcent: null })
  })
  it('compte un rendez-vous terminé avant sa date', () => {
    expect(croissance('mois', { '2026-12-20': 70 }, '2026-12-12').total).toBe(70)
  })
})

it('debutCroissance couvre toute l’année précédente', () => {
  expect(debutCroissance('2027-01-01')).toBe('2026-01-01')
})

it('graduations rondes', () => {
  expect(graduations(0)).toEqual([0, 5, 10])
  expect(graduations(640)).toEqual([0, 250, 500, 750])
  expect(graduations(1500)).toEqual([0, 500, 1000, 1500])
})
