import { describe, it, expect } from 'vitest'
import { designationLigne, prestationPourDevis } from './prestationsDevis'

const base = { id: 's1', name: 'Intérieur', price: 35, vehicle_types: ['citadine', 'suv'], vehicle_price_overrides: {} }

describe('prestationPourDevis', () => {
  it('un seul prix pour tous les types : pas de choix à faire', () => {
    expect(prestationPourDevis(base)).toEqual({ id: 's1', name: 'Intérieur', price: 35 })
  })

  it('des prix différents selon le type : chaque type porte son prix', () => {
    const p = prestationPourDevis({ ...base, vehicle_price_overrides: { suv: 45 } }, { types: [{ id: 'citadine', name: 'Ma citadine' }, { id: 'suv', name: 'SUV' }] })
    expect(p.types).toEqual([{ id: 'citadine', nom: 'Ma citadine', prix: 35 }, { id: 'suv', nom: 'SUV', prix: 45 }])
  })

  it('un prix venu de la base en texte reste un nombre', () => {
    const p = prestationPourDevis({ ...base, price: '35.00' as unknown as number, vehicle_price_overrides: { suv: 45 } })
    expect(p.price).toBe(35)
    expect(p.types?.[0].prix).toBe(35)
  })

  it('un seul type proposé : pas de choix', () => {
    expect(prestationPourDevis({ ...base, vehicle_types: ['suv'], vehicle_price_overrides: { suv: 45 } }).types).toBeUndefined()
  })
})

describe('designationLigne', () => {
  it('ajoute le type quand on en a choisi un', () => {
    expect(designationLigne('Intérieur', 'SUV')).toBe('Intérieur — SUV')
    expect(designationLigne('Intérieur')).toBe('Intérieur')
  })
})
