import { describe, it, expect } from 'vitest'
import { dureeLavageMin, etapeValide, etatAvancement, formaterDuree, texteNotification } from './avancementRdv'

describe('etatAvancement', () => {
  it('attendu, arrivé, terminé', () => {
    expect(etatAvancement({})).toBe('attendu')
    expect(etatAvancement(null)).toBe('attendu')
    expect(etatAvancement({ arrivee_at: '2026-12-09T09:00:00Z' })).toBe('arrive')
    expect(etatAvancement({ arrivee_at: '2026-12-09T09:00:00Z', lavage_termine_at: '2026-12-09T10:00:00Z' })).toBe('termine')
  })
})

describe('etapeValide', () => {
  it('n’accepte que les deux étapes connues', () => {
    expect(etapeValide('arrive')).toBe(true)
    expect(etapeValide('termine')).toBe(true)
    expect(etapeValide('annule')).toBe(false)
    expect(etapeValide(undefined)).toBe(false)
  })
})

describe('dureeLavageMin', () => {
  it('arrondit à la minute', () => {
    expect(dureeLavageMin('2026-12-09T09:00:00Z', '2026-12-09T10:12:20Z')).toBe(72)
  })
  it('jamais moins d’une minute', () => {
    expect(dureeLavageMin('2026-12-09T09:00:00Z', '2026-12-09T09:00:10Z')).toBe(1)
  })
  it('null si l’ordre est inversé ou si une date est illisible', () => {
    expect(dureeLavageMin('2026-12-09T10:00:00Z', '2026-12-09T09:00:00Z')).toBeNull()
    expect(dureeLavageMin('n’importe quoi', '2026-12-09T09:00:00Z')).toBeNull()
  })
})

describe('formaterDuree', () => {
  it('minutes, heures pleines, heures et minutes', () => {
    expect(formaterDuree(45)).toBe('45 min')
    expect(formaterDuree(60)).toBe('1 h')
    expect(formaterDuree(72)).toBe('1 h 12')
    expect(formaterDuree(125)).toBe('2 h 05')
  })
})

describe('texteNotification', () => {
  it('arrivée : le laveur, l’heure du rendez-vous, le client', () => {
    const t = texteNotification('arrive', 'Yanis', 'Dupont', '14:00', null)
    expect(t.title).toContain('Yanis')
    expect(t.body).toContain('14:00')
    expect(t.body).toContain('Dupont')
  })
  it('fin du lavage : la durée de la prestation', () => {
    const t = texteNotification('termine', 'Ryan', 'Martin', '10:30', 72)
    expect(t.title).toContain('Ryan')
    expect(t.body).toContain('1 h 12')
  })
  it('fin du lavage sans durée connue : pas de durée inventée', () => {
    expect(texteNotification('termine', 'Ryan', 'Martin', '10:30', null).body).not.toContain('prestation')
  })
})
