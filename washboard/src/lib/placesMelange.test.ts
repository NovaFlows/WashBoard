import { describe, it, expect } from 'vitest'
import { melanger } from './placesMelange'

describe('melanger', () => {
  it('rend les pays courants tels quels quand les autres sources ne répondent rien', () => {
    expect(melanger(['a', 'b', 'c', 'd', 'e'], [], [])).toEqual(['a', 'b', 'c', 'd', 'e'])
    expect(melanger(['a', 'b', 'c', 'd', 'e'], [])).toEqual(['a', 'b', 'c', 'd', 'e'])
  })
  it('ne montre que l’outre-mer quand rien ne sort des pays courants', () => {
    expect(melanger([], ['g1', 'g2'])).toEqual(['g1', 'g2'])
  })
  it('alterne courants et outre-mer, outre-mer d’abord, sans dépasser 5', () => {
    expect(melanger(['a', 'b', 'c', 'd', 'e'], ['g1', 'g2', 'g3', 'g4', 'g5'])).toEqual(['g1', 'a', 'g2', 'b', 'g3'])
  })
  it('complète avec les pays courants si l’outre-mer en a peu', () => {
    expect(melanger(['a', 'b', 'c', 'd', 'e'], ['g1'])).toEqual(['g1', 'a', 'b', 'c', 'd'])
  })
  it('limite les autres pays à deux places, après les trois premières', () => {
    expect(melanger(['a', 'b', 'c', 'd', 'e'], [], ['x1', 'x2', 'x3', 'x4', 'x5'])).toEqual(['a', 'b', 'c', 'x1', 'x2'])
  })
  it('les autres pays comblent la place quand le reste en donne peu', () => {
    expect(melanger(['a'], [], ['x1', 'x2', 'x3'])).toEqual(['a', 'x1', 'x2', 'x3'])
    expect(melanger([], [], ['x1', 'x2', 'x3', 'x4', 'x5', 'x6'])).toEqual(['x1', 'x2', 'x3', 'x4', 'x5'])
  })
  it('vide si rien nulle part', () => {
    expect(melanger([], [], [])).toEqual([])
  })
})
