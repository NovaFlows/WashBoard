import { describe, it, expect } from 'vitest'
import { melanger } from './placesMelange'

describe('melanger', () => {
  it('rend les pays courants tels quels quand l’outre-mer ne répond rien', () => {
    expect(melanger(['a', 'b', 'c', 'd', 'e'], [])).toEqual(['a', 'b', 'c', 'd', 'e'])
  })
  it('ne montre que l’outre-mer quand rien ne sort des pays courants', () => {
    expect(melanger([], ['g1', 'g2'])).toEqual(['g1', 'g2'])
  })
  it('alterne, outre-mer d’abord, sans dépasser 5', () => {
    expect(melanger(['a', 'b', 'c', 'd', 'e'], ['g1', 'g2', 'g3', 'g4', 'g5'])).toEqual(['g1', 'a', 'g2', 'b', 'g3'])
  })
  it('complète avec les pays courants si l’outre-mer en a peu', () => {
    expect(melanger(['a', 'b', 'c', 'd', 'e'], ['g1'])).toEqual(['g1', 'a', 'b', 'c', 'd'])
  })
  it('vide si rien nulle part', () => {
    expect(melanger([], [])).toEqual([])
  })
})
