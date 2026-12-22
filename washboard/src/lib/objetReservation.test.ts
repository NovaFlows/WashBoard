import { describe, expect, it } from 'vitest'
import { objetDeCategorie, PHRASES_OBJET } from './objetReservation'
import { en } from './i18n/dictionnaires/en'
import { es } from './i18n/dictionnaires/es'
import { de } from './i18n/dictionnaires/de'

const voitures = [{ id: 'citadine', nom: 'Citadine' }, { id: 'SUV', nom: 'SUV / 4x4' }]
const canapes = [{ id: 'a1', nom: '2 places' }, { id: 'a2', nom: 'Canapé d’angle' }]

describe('objetDeCategorie', () => {
  it('reconnaît les objets nommés par la catégorie, avec ou sans accent', () => {
    expect(objetDeCategorie('Voiture', voitures)).toBe('vehicule')
    expect(objetDeCategorie('Canapé', canapes)).toBe('canape')
    expect(objetDeCategorie('CANAPES', canapes)).toBe('canape')
    expect(objetDeCategorie('matelas ', [{ id: 'm', nom: 'matelas' }])).toBe('matelas')
    expect(objetDeCategorie('Tapis', [{ id: 't', nom: 'Moquettes' }])).toBe('tapis')
  })

  it('garde « véhicule » quand la catégorie porte un autre nom mais propose des voitures', () => {
    for (const nom of ['Intérieur', 'Professionnels et flottes', 'INTERIEUR : FORFAIT GOLD', null]) {
      expect(objetDeCategorie(nom, voitures)).toBe('vehicule')
    }
    expect(objetDeCategorie('Forfaits', [{ id: 'vehicule', nom: 'Véhicule' }])).toBe('vehicule')
  })

  it('prend une phrase neutre pour le reste, et quand la catégorie mélange les objets', () => {
    expect(objetDeCategorie('Nettoyage complet', [{ id: 'x', nom: 'Très sale' }])).toBe('autre')
    expect(objetDeCategorie('Lavage textile', canapes)).toBe('autre')
    expect(objetDeCategorie('Voiture et canapé', voitures)).toBe('autre')
  })

  it('a toutes ses phrases traduites', () => {
    const phrases = [...Object.values(PHRASES_OBJET).flatMap(p => [p.prix, p.titre]), 'Quantité', 'Choisissez un type', 'Mélanger plusieurs types', 'Prix pour votre sélection']
    for (const dico of [en, es, de]) for (const p of phrases) expect(dico[p], p).toBeTruthy()
  })
})
