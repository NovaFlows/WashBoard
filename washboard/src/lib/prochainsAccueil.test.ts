import { describe, expect, it } from 'vitest'
import { repartirProchains } from './prochainsAccueil'

const rdv = (id: string, status: string) => ({ id, status })

describe('repartirProchains', () => {
  it('ne montre une demande en attente que dans « À confirmer » : ni en vedette, ni dans « Ensuite »', () => {
    const emeric = rdv('emeric', 'pending')
    const { prochain, ensuite } = repartirProchains([emeric], null)
    expect(prochain).toBeNull()
    expect(ensuite).toEqual([])
  })

  it('met en vedette le premier rendez-vous CONFIRMÉ, même derrière une demande en attente', () => {
    const attente = rdv('attente', 'pending')
    const sophie = rdv('sophie', 'confirmed')
    const { prochain, ensuite } = repartirProchains([attente, sophie], null)
    expect(prochain).toBe(sophie)
    expect(ensuite).toEqual([])
  })

  it('ne répète pas la vedette dans « Ensuite »', () => {
    const a = rdv('a', 'confirmed'), b = rdv('b', 'confirmed'), c = rdv('c', 'confirmed')
    const { prochain, ensuite } = repartirProchains([a, b, c], null)
    expect(prochain).toBe(a)
    expect(ensuite).toEqual([b, c])
  })

  it('laisse passer devant le rendez-vous du jour, et garde tous les suivants confirmés', () => {
    const aujourdhui = rdv('jour', 'pending')
    const a = rdv('a', 'confirmed'), b = rdv('b', 'pending')
    const { prochain, ensuite } = repartirProchains([a, b], aujourdhui)
    expect(prochain).toBe(aujourdhui)
    expect(ensuite).toEqual([a])
  })

  it('ne casse pas sans rien à montrer', () => {
    expect(repartirProchains([], null)).toEqual({ prochain: null, ensuite: [] })
  })
})
