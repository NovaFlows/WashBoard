import { describe, expect, it } from 'vitest'
import { autresOptionsAEnvoyer, dureeAvecOptions, optionsChoisies, optionsDuService, prixAvantRemise, refusAutresOptions } from './optionsRendezVousManuel'
import { supplementsALaSaisie } from './supplement'

const service = {
  price: 40,
  duration_minutes: 60,
  vehicle_price_overrides: { SUV: 55 },
  vehicle_duration_overrides: { SUV: 90 },
  addons: [
    { id: 'a1', label: 'Shampoing sièges', price: 25, category: 'Intérieur', duration_minutes: 30 },
    { id: 'a2', label: 'Cire', price: 15, category: 'Extérieur' },
    { id: '', label: '  ', price: 5, category: '' },
  ],
}

const choix = (o: Partial<{ vehicle_type: string; vehicle_count: number; options: string[]; autres_options: { cle: string; nom: string; prix: string }[] }> = {}) => ({
  vehicle_type: 'citadine', vehicle_count: 1, options: [], autres_options: [], ...o,
})

describe('options d’un rendez-vous saisi par le laveur', () => {
  it('ne propose que les options nommées de la prestation', () => {
    expect(optionsDuService(service).map(o => o.id)).toEqual(['a1', 'a2'])
    expect(optionsDuService(null)).toEqual([])
    expect(optionsDuService({ ...service, addons: null })).toEqual([])
  })

  it('reprend le prix et la durée du catalogue pour les options cochées', () => {
    expect(optionsChoisies(service, ['a2', 'inconnue'])).toEqual([{ id: 'a2', label: 'Cire', price: 15, category: 'Extérieur' }])
  })

  it('compte les options pour chaque véhicule et les autres options une seule fois', () => {
    expect(prixAvantRemise(service, choix())).toBe(40)
    expect(prixAvantRemise(service, choix({ options: ['a1'] }))).toBe(65)
    expect(prixAvantRemise(service, choix({ vehicle_type: 'SUV', vehicle_count: 2, options: ['a1', 'a2'] }))).toBe(190)
    expect(prixAvantRemise(service, choix({ vehicle_count: 2, autres_options: [{ cle: 'x', nom: 'Poils d’animaux', prix: '12,50' }] }))).toBe(92.5)
    expect(prixAvantRemise(undefined, choix())).toBeNull()
  })

  it('ajoute la durée des options à chaque véhicule', () => {
    expect(dureeAvecOptions(service, choix({ options: ['a1'] }))).toBe(90)
    expect(dureeAvecOptions(service, choix({ vehicle_type: 'SUV', vehicle_count: 2, options: ['a1'] }))).toBe(240)
  })

  it('refuse une autre option à moitié remplie, ignore une ligne vide', () => {
    expect(refusAutresOptions([{ cle: 'x', nom: '', prix: '' }])).toBeNull()
    expect(refusAutresOptions([{ cle: 'x', nom: 'Cire', prix: '' }])).toBe('Indiquez le prix de l’autre option')
    expect(refusAutresOptions([{ cle: 'x', nom: '', prix: '10' }])).toBe('Indiquez le nom de l’autre option')
    expect(refusAutresOptions([{ cle: 'x', nom: 'a'.repeat(81), prix: '10' }])).toBe('Nom de l’option trop long')
    expect(refusAutresOptions([{ cle: 'x', nom: 'Cire', prix: '10,5' }])).toBeNull()
  })

  it('envoie les autres options au format du supplément', () => {
    expect(autresOptionsAEnvoyer([{ cle: 'x', nom: '  Poils   d’animaux ', prix: '12,5' }, { cle: 'y', nom: '', prix: '' }]))
      .toEqual([{ id: 'supplement:nouveau-1', label: 'Poils d’animaux', price: 12.5, category: 'supplement' }])
  })
})

describe('supplementsALaSaisie (serveur)', () => {
  let n = 0
  const id = () => `id-${++n}`

  it('relit nom et prix et refait l’identifiant', () => {
    n = 0
    expect(supplementsALaSaisie([{ id: 'supplement:nouveau-1', label: ' Cire ', price: 12.5 }], id))
      .toEqual([{ id: 'supplement:id-1', label: 'Cire', price: 12.5, category: 'supplement' }])
  })

  it('écarte ce qui n’est pas une autre option valable', () => {
    expect(supplementsALaSaisie([
      { id: 'a1', label: 'Option du catalogue', price: 10 },
      { id: 'supplement:x', label: '', price: 10 },
      { id: 'supplement:y', label: 'Prix négatif', price: -5 },
      { id: 'supplement:z', label: 'Gratuit', price: 0 },
      { id: 'supplement:w', label: 'a'.repeat(81), price: 10 },
    ], id)).toEqual([])
    expect(supplementsALaSaisie(null, id)).toEqual([])
  })

  it('en garde cinq au plus', () => {
    const recues = Array.from({ length: 7 }, (_, i) => ({ id: `supplement:${i}`, label: `Option ${i}`, price: 1 }))
    expect(supplementsALaSaisie(recues, id)).toHaveLength(5)
  })
})
