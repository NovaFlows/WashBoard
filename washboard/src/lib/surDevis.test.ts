import { describe, expect, it } from 'vitest'
import { contientDuSurDevis, prestationSurDevis, separerSurDevis } from './surDevis'

const s = (id: string, price: number, prix: Record<string, number> = {}) => ({ id, price, vehicle_types: ['a', 'b'], vehicle_price_overrides: prix })

describe('prestations sur devis', () => {
  it('reconnaît une prestation entière, et un seul type', () => {
    expect(prestationSurDevis(s('x', 0))).toBe(true)
    expect(prestationSurDevis(s('x', 0, { a: 50 }))).toBe(false)
    expect(contientDuSurDevis(s('x', 0, { a: 50 }))).toBe(true)
    expect(contientDuSurDevis(s('x', 40))).toBe(false)
  })
  it('sépare ce qui se réserve de ce qui se demande, type par type', () => {
    const { reservables, surDevis } = separerSurDevis([s('prix', 40), s('devis', 0), s('mixte', 40, { b: 0 })])
    expect(reservables.map(x => [x.id, x.vehicle_types])).toEqual([['prix', ['a', 'b']], ['mixte', ['a']]])
    expect(surDevis.map(x => [x.id, x.vehicle_types])).toEqual([['devis', ['a', 'b']], ['mixte', ['b']]])
  })
})
