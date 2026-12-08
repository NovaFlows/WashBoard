import { describe, it, expect } from 'vitest'
import { PALETTE_LAVEURS, couleurValide, couleursDesLaveurs } from './couleursLaveurs'

describe('couleurValide', () => {
  it('accepte une couleur de la palette, quelle que soit la casse', () => {
    expect(couleurValide(PALETTE_LAVEURS[0])).toBe(true)
    expect(couleurValide(PALETTE_LAVEURS[0].toUpperCase())).toBe(true)
  })
  it('refuse tout le reste : autre couleur, texte, vide, nombre', () => {
    for (const v of ['#123456', 'red', '', null, undefined, 12, '<script>']) expect(couleurValide(v)).toBe(false)
  })
})

describe('couleursDesLaveurs', () => {
  it('donne à chacun une couleur différente, dans l’ordre de la palette', () => {
    const c = couleursDesLaveurs([{ id: 'a' }, { id: 'b' }, { id: 'c' }])
    expect([c.get('a'), c.get('b'), c.get('c')]).toEqual([PALETTE_LAVEURS[0], PALETTE_LAVEURS[1], PALETTE_LAVEURS[2]])
  })
  it('respecte la couleur choisie par le manager et n’en donne pas deux fois la même', () => {
    const c = couleursDesLaveurs([{ id: 'a' }, { id: 'b', couleur: PALETTE_LAVEURS[0] }])
    expect(c.get('b')).toBe(PALETTE_LAVEURS[0])
    expect(c.get('a')).toBe(PALETTE_LAVEURS[1])
  })
  it('ignore une couleur invalide stockée en base', () => {
    const c = couleursDesLaveurs([{ id: 'a', couleur: 'n’importe quoi' }])
    expect(c.get('a')).toBe(PALETTE_LAVEURS[0])
  })
  it('recommence au début de la palette quand il y a plus de laveurs que de couleurs', () => {
    const membres = Array.from({ length: PALETTE_LAVEURS.length + 2 }, (_, i) => ({ id: `m${i}` }))
    const c = couleursDesLaveurs(membres)
    expect(c.size).toBe(membres.length)
    expect([...c.values()].every(v => (PALETTE_LAVEURS as readonly string[]).includes(v))).toBe(true)
  })
  it('liste vide : rien', () => {
    expect(couleursDesLaveurs([]).size).toBe(0)
  })
})
