import { describe, it, expect } from 'vitest'
import { MARQUES, modelesDe, typePourClasse, listeUtile, nomDeVoiture } from './voitures'

const t = (id: string, nom = id) => ({ id, nom })

describe('liste des voitures', () => {
  it('Renault Clio V est une citadine', () => {
    expect(modelesDe('Renault').find(m => m.nom === 'Clio V')?.classe).toBe('citadine')
  })
  it('les marques sont triées et chaque marque a des modèles', () => {
    expect(MARQUES).toEqual([...MARQUES].sort((a, b) => a.localeCompare(b, 'fr')))
    for (const m of MARQUES) expect(modelesDe(m).length, m).toBeGreaterThan(0)
  })
  it('les générations se rangent dans l’ordre (Clio II, III, IV, V)', () => {
    const clio = modelesDe('Renault').map(m => m.nom).filter(n => n.startsWith('Clio'))
    expect(clio).toEqual(['Clio II', 'Clio III', 'Clio IV', 'Clio V'])
  })
  it('marque inconnue : aucune suggestion', () => {
    expect(modelesDe('Marque inventée')).toEqual([])
  })
  it('aucun modèle en double dans une marque', () => {
    for (const m of MARQUES) {
      const noms = modelesDe(m).map(x => x.nom)
      expect(new Set(noms).size, m).toBe(noms.length)
    }
  })
})

describe('typePourClasse', () => {
  it('prend le type du laveur qui correspond', () => {
    expect(typePourClasse('citadine', [t('citadine'), t('berline'), t('SUV')])).toBe('citadine')
    expect(typePourClasse('SUV', [t('citadine'), t('berline'), t('SUV')])).toBe('SUV')
  })
  it('reconnaît un type ajouté à la main par son nom', () => {
    expect(typePourClasse('berline', [t('a1', 'Citadines'), t('b2', 'Berlines')])).toBe('b2')
  })
  it('une citadine se range avec « citadine 2p » si c’est tout ce que propose le laveur', () => {
    expect(typePourClasse('citadine', [t('citadine_2p'), t('berline')])).toBe('citadine_2p')
  })
  it('ne devine pas : pas de berline proposée, pas de choix', () => {
    expect(typePourClasse('berline', [t('citadine'), t('SUV')])).toBeNull()
    expect(typePourClasse('SUV', [t('petite', 'Petite'), t('grande', 'Grande')])).toBeNull()
  })
  it('un monospace retombe sur « 7 places » faute de monospace', () => {
    expect(typePourClasse('monospace', [t('7places'), t('berline')])).toBe('7places')
  })
})

describe('listeUtile', () => {
  it('affichée quand un type proposé correspond à une voiture', () => {
    expect(listeUtile([t('citadine'), t('SUV')])).toBe(true)
  })
  it('masquée pour des types sans rapport avec les voitures', () => {
    expect(listeUtile([t('petite', 'Petite'), t('canape', 'Canapé')])).toBe(false)
    expect(listeUtile([t('moto'), t('scooter')])).toBe(false)
  })
})

it('nomDeVoiture', () => {
  expect(nomDeVoiture('Renault', 'Clio V')).toBe('Renault Clio V')
})
