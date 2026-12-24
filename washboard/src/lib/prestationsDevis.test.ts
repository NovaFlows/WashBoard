import { describe, it, expect } from 'vitest'
import { categoriesDesPrestations, designationLigne, devisPourCategorie, prestationPourDevis } from './prestationsDevis'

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

describe('devisPourCategorie', () => {
  const auto = prestationPourDevis(base, { name: 'Voitures', types: [] })
  const canape = prestationPourDevis({ ...base, id: 's2', name: 'Canapé 3 places' }, { name: 'Canapés', types: [] })
  const toutes = [auto, canape]

  it('un devis de canapé ne propose que les prestations de canapé', () => {
    expect(devisPourCategorie(toutes, 'Canapés')).toEqual({ prestations: [canape], objet: 'canape' })
    expect(devisPourCategorie(toutes, 'Voitures')).toEqual({ prestations: [auto], objet: 'vehicule' })
  })
  it('une catégorie sans prestation n’en propose aucune, plutôt que celles des voitures', () => {
    expect(devisPourCategorie(toutes, 'Tapis')).toEqual({ prestations: [], objet: 'tapis' })
  })
  it('« Autre » et l’absence de catégorie proposent tout', () => {
    expect(devisPourCategorie(toutes, 'Autre')).toEqual({ prestations: toutes, objet: 'autre' })
    expect(devisPourCategorie(toutes, null)).toEqual({ prestations: toutes, objet: null })
  })
  it('liste les catégories une seule fois', () => {
    expect(categoriesDesPrestations([auto, canape, auto])).toEqual(['Voitures', 'Canapés'])
  })
})
