import { describe, it, expect } from 'vitest'
import { dureeOption, optionsAuCatalogue, nombreVehicules, MAX_VEHICULES } from './optionsReservation'

const catalogue = [
  { id: 'cire', label: 'Cire', price: 15, category: 'ext', duration_minutes: 20 },
  { id: 'vomi', label: 'Nettoyage vomi', price: 40, category: 'int', duration_minutes: 45 },
]

describe('dureeOption', () => {
  it('garde une durée normale', () => expect(dureeOption(30)).toBe(30))
  it('ramène une durée négative à 0', () => expect(dureeOption(-100000)).toBe(0))
  it('borne une durée énorme à une journée', () => expect(dureeOption(100000)).toBe(1440))
  it('ignore une valeur absente ou invalide', () => {
    expect(dureeOption(undefined)).toBe(0)
    expect(dureeOption('abc')).toBe(0)
  })
})

describe('optionsAuCatalogue', () => {
  it('reprend prix, libellé et durée du catalogue, pas ceux reçus', () => {
    const r = optionsAuCatalogue([{ id: 'cire', label: 'x', price: 0, category: 'x', duration_minutes: 100000 }], catalogue)
    expect(r).toEqual([{ id: 'cire', label: 'Cire', price: 15, category: 'ext', duration_minutes: 20 }])
  })
  it('retire une option inventée', () => {
    expect(optionsAuCatalogue([{ id: 'x', label: 'x', price: 0, category: 'x', duration_minutes: 100000 }], catalogue)).toEqual([])
  })
  it('ne garde une option en double qu’une fois', () => {
    expect(optionsAuCatalogue([{ id: 'cire' }, { id: 'cire' }], catalogue)).toHaveLength(1)
  })
  it('garde une prestation supplémentaire déjà relue en base, durée bornée', () => {
    const r = optionsAuCatalogue([{ id: 'prestation:abc', label: 'Intérieur', price: 30, category: 'prestation', duration_minutes: -5 }], catalogue)
    expect(r).toEqual([{ id: 'prestation:abc', label: 'Intérieur', price: 30, category: 'prestation', duration_minutes: 0 }])
  })
  it('liste vide ou absente', () => {
    expect(optionsAuCatalogue(undefined, catalogue)).toEqual([])
    expect(optionsAuCatalogue([{ id: 'cire' }], undefined)).toEqual([])
  })
})

describe('nombreVehicules', () => {
  it('somme le détail plutôt que le nombre reçu', () => expect(nombreVehicules([{ count: 1 }, { count: 2 }], 99)).toBe(3))
  it('prend le nombre reçu sans détail', () => expect(nombreVehicules(undefined, 2)).toBe(2))
  it('borne le total', () => expect(nombreVehicules([{ count: 80 }, { count: 80 }], 1)).toBe(MAX_VEHICULES))
})
