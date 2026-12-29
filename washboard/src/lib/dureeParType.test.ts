import { describe, it, expect } from 'vitest'
import { vehicleDuration, maxVehicleDuration, dureeReservation, dureeRdv, dureeTotale } from './pricing'
import { lireDureesParType } from './prestation'
import { FORMULAIRE_VIDE, changerDureeType, basculerType, corpsPrestation, resumePrixParType, phrasesDuree } from './prestationForm'

const svc = { duration_minutes: 60, vehicle_types: ['citadine', 'SUV'], vehicle_duration_overrides: { SUV: 90 } }

describe('vehicleDuration', () => {
  it('prend la surcharge du type, sinon la durée de base', () => {
    expect(vehicleDuration(svc, 'SUV')).toBe(90)
    expect(vehicleDuration(svc, 'citadine')).toBe(60)
    expect(vehicleDuration(svc, null)).toBe(60)
    expect(vehicleDuration({ duration_minutes: 45 }, 'SUV')).toBe(45)
  })
  it('ignore une surcharge nulle ou négative', () => {
    expect(vehicleDuration({ duration_minutes: 60, vehicle_duration_overrides: { SUV: 0 } }, 'SUV')).toBe(60)
  })
  it('maxVehicleDuration : le type le plus long', () => {
    expect(maxVehicleDuration(svc)).toBe(90)
    expect(maxVehicleDuration({ duration_minutes: 60, vehicle_types: [] })).toBe(60)
  })
})

describe('dureeReservation', () => {
  it('un type unique × nombre de véhicules, options comprises', () => {
    expect(dureeReservation(svc, [], [{ duration_minutes: 15 }], 2, 'SUV')).toBe((90 + 15) * 2)
  })
  it('véhicule par véhicule, chacun avec sa durée et ses options', () => {
    const vehicules = [
      { type: 'SUV', count: 1, addons: [{ duration_minutes: 30 }] },
      { type: 'citadine', count: 2, addons: [] },
    ]
    expect(dureeReservation(svc, vehicules, null, 3)).toBe(90 + 30 + 60 * 2)
  })
  it('ancien format (options communes) : base par type + options par véhicule', () => {
    const vehicules = [{ type: 'SUV', count: 1 }, { type: 'citadine', count: 1 }]
    expect(dureeReservation(svc, vehicules, [{ duration_minutes: 10 }], 2)).toBe(90 + 60 + 10 * 2)
  })
  it('sans surcharge, identique à dureeTotale', () => {
    const base = { duration_minutes: 75 }
    const cas: [Parameters<typeof dureeTotale>[1], Parameters<typeof dureeTotale>[2], number][] = [
      [[], [{ duration_minutes: 20 }], 2],
      [[{ type: 'a', count: 2 }], [{ duration_minutes: 20 }], 2],
      [[{ type: 'a', count: 1, addons: [{ duration_minutes: 5 }] }, { type: 'b', count: 2, addons: [] }], null, 3],
    ]
    for (const [v, o, n] of cas) expect(dureeReservation(base, v, o, n)).toBe(dureeTotale(75, v, o, n))
  })
})

describe('dureeRdv', () => {
  it('la fin enregistrée fait foi', () => {
    expect(dureeRdv({ scheduled_at: '2026-12-24T09:00:00Z', ends_at: '2026-12-24T10:30:00Z', services: { duration_minutes: 30 } })).toBe(90)
  })
  it('sans fin enregistrée : ancien calcul', () => {
    expect(dureeRdv({ scheduled_at: '2026-12-24T09:00:00Z', ends_at: null, vehicle_count: 2, selected_addons: [{ duration_minutes: 15 }], services: { duration_minutes: 60 } })).toBe(150)
  })
  it('fin incohérente (avant le début) : ancien calcul', () => {
    expect(dureeRdv({ scheduled_at: '2026-12-24T09:00:00Z', ends_at: '2026-12-24T08:00:00Z' }, 45)).toBe(45)
  })
})

describe('lireDureesParType', () => {
  it('accepte un objet de durées valides, vide si absent', () => {
    expect(lireDureesParType({ SUV: 90 })).toEqual({ SUV: 90 })
    expect(lireDureesParType(undefined)).toEqual({})
    expect(lireDureesParType(null)).toEqual({})
  })
  it('refuse une durée invalide ou hors plafond', () => {
    expect(lireDureesParType({ SUV: 0 })).toBeNull()
    expect(lireDureesParType({ SUV: 481 })).toBeNull()
    expect(lireDureesParType({ SUV: 'abc' })).toBeNull()
    expect(lireDureesParType({ SUV: 12.5 })).toBeNull()
    expect(lireDureesParType([90])).toBeNull()
  })
})

describe('formulaire : durée par type', () => {
  const form = { ...FORMULAIRE_VIDE, duration_minutes: '60', vehicle_types: ['citadine', 'SUV'] }
  it('saisir, puis vider une durée', () => {
    const f = changerDureeType(form, 'SUV', '90')
    expect(f.vehicle_duration_overrides).toEqual({ SUV: 90 })
    expect(changerDureeType(f, 'SUV', '').vehicle_duration_overrides).toEqual({})
  })
  it('décocher un type retire sa durée', () => {
    const f = basculerType(changerDureeType(form, 'SUV', '90'), 'SUV')
    expect(f.vehicle_duration_overrides).toEqual({})
  })
  it('non envoyée tant que le laveur n’y a pas touché', () => {
    expect('vehicle_duration_overrides' in corpsPrestation(form)).toBe(false)
    expect(corpsPrestation(changerDureeType(form, 'SUV', '90')).vehicle_duration_overrides).toEqual({ SUV: 90 })
  })
  it('résumé de la section', () => {
    expect(resumePrixParType(form)).toBe('Prix et durée de base pour tous')
    expect(resumePrixParType(changerDureeType(form, 'SUV', '90'))).toBe('1 durée différente')
  })
  it('l’alerte horaires tient compte du type le plus long', () => {
    const dispo = [{ day_of_week: 1, start_time: '09:00', end_time: '10:00' }]
    expect(phrasesDuree(dispo, form)).toEqual([])
    expect(phrasesDuree(dispo, changerDureeType(form, 'SUV', '90')).length).toBe(1)
  })
})
