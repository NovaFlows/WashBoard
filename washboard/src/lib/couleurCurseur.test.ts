import { describe, expect, it } from 'vitest'
import { CLARTE_MAX, CLARTE_MIN, SATURATION_MIN_TEINTE, avecClarte, avecTeinte, degradeClarte, degradeTeintes, hexVersTsl, tslVersHex } from './couleurCurseur'

describe('couleurs des curseurs', () => {
  it('lit une couleur hexadécimale, courte ou longue', () => {
    expect(hexVersTsl('#ff0000')).toEqual({ h: 0, s: 100, l: 50 })
    expect(hexVersTsl('#0f0')).toEqual({ h: 120, s: 100, l: 50 })
    expect(hexVersTsl('#ffffff')).toEqual({ h: 0, s: 0, l: 100 })
    expect(hexVersTsl('bleu')).toBeNull()
    expect(hexVersTsl('#12345')).toBeNull()
  })

  it('retombe sur la même couleur après l’aller-retour, à l’arrondi près', () => {
    for (const hex of ['#2563eb', '#1e3a8a', '#16a34a', '#dc2626', '#0f172a', '#a855f7']) {
      const retour = tslVersHex(hexVersTsl(hex)!)
      const ecart = [1, 3, 5].map(i => Math.abs(parseInt(retour.slice(i, i + 2), 16) - parseInt(hex.slice(i, i + 2), 16)))
      expect(Math.max(...ecart)).toBeLessThanOrEqual(4)
    }
  })

  it('écrit en minuscules sur six chiffres', () => {
    expect(tslVersHex({ h: 0, s: 100, l: 50 })).toBe('#ff0000')
    expect(tslVersHex({ h: 240, s: 100, l: 50 })).toBe('#0000ff')
    expect(tslVersHex({ h: 360, s: 0, l: 0 })).toBe('#000000')
  })

  it('une couleur grise prend de la couleur quand on change sa teinte', () => {
    expect(avecTeinte({ h: 0, s: 0, l: 30 }, 200)).toEqual({ h: 200, s: SATURATION_MIN_TEINTE, l: 30 })
    expect(avecTeinte({ h: 10, s: 80, l: 40 }, 120.4)).toEqual({ h: 120, s: 80, l: 40 })
  })

  it('la clarté reste dans les bornes lisibles', () => {
    expect(avecClarte({ h: 10, s: 80, l: 40 }, 2).l).toBe(CLARTE_MIN)
    expect(avecClarte({ h: 10, s: 80, l: 40 }, 99).l).toBe(CLARTE_MAX)
    expect(avecClarte({ h: 10, s: 80, l: 40 }, 33.6)).toEqual({ h: 10, s: 80, l: 34 })
  })

  it('les deux dégradés vont d’un bout à l’autre', () => {
    expect(degradeTeintes()).toMatch(/^linear-gradient\(to right, hsl\(0 .*hsl\(360 /)
    expect(degradeClarte({ h: 220, s: 70, l: 40 })).toContain(`hsl(220 70% ${CLARTE_MIN}%)`)
    expect(degradeClarte({ h: 220, s: 70, l: 40 })).toContain(`hsl(220 70% ${CLARTE_MAX}%)`)
  })
})
