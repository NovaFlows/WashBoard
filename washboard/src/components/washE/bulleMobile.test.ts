import { describe, expect, it } from 'vitest'
import { coinLePlusProche } from './BulleMobile'

// Écran de 400 × 800 : le milieu est à x = 200, y = 400.
describe('coin le plus proche de la bulle de Wash-E', () => {
  it('juste au-dessus du milieu, à droite du centre : en haut à droite', () => {
    expect(coinLePlusProche(260, 380, 400, 800)).toEqual({ h: 'haut', g: 'droite' })
  })
  it('juste au-dessus du milieu, à gauche du centre : en haut à gauche', () => {
    expect(coinLePlusProche(140, 380, 400, 800)).toEqual({ h: 'haut', g: 'gauche' })
  })
  it('en dessous du milieu : en bas, à gauche ou à droite selon le côté', () => {
    expect(coinLePlusProche(100, 700, 400, 800)).toEqual({ h: 'bas', g: 'gauche' })
    expect(coinLePlusProche(350, 500, 400, 800)).toEqual({ h: 'bas', g: 'droite' })
  })
})
