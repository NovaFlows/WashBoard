import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// Le module garde en mémoire le pixel chargé : on le relit à neuf pour chaque test.
const ID = '123456789012345'

describe('metaPixel', () => {
  let scripts: { id: string; src: string }[]

  beforeEach(() => {
    vi.resetModules()
    scripts = []
    vi.stubGlobal('window', {})
    vi.stubGlobal('document', {
      cookie: '',
      getElementById: (id: string) => scripts.find(s => s.id === id) ?? null,
      createElement: () => ({ remove() { scripts = scripts.filter(s => s !== (this as unknown)) } }),
      head: { appendChild: (s: { id: string; src: string }) => { scripts.push(s) } },
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  const file = () => (window as unknown as { fbq?: { queue: unknown[][] } }).fbq?.queue ?? []

  it('n’envoie ni ne charge rien tant que le pixel n’est pas chargé (pas de pixel, ou visiteur qui n’a pas accepté)', async () => {
    const { evenementPixel } = await import('./metaPixel')
    for (const nom of ['InitiateCheckout', 'Lead', 'Schedule', 'Purchase'] as const) evenementPixel(nom)
    expect(file()).toEqual([])
    expect(scripts).toEqual([])
  })

  it('coupe les envois automatiques de Meta AVANT d’initialiser le pixel', async () => {
    const { chargerPixel } = await import('./metaPixel')
    chargerPixel(ID)
    expect(file()).toEqual([['set', 'autoConfig', false, ID], ['init', ID], ['track', 'PageView']])
  })

  it('n’initialise pas deux fois le même pixel', async () => {
    const { chargerPixel } = await import('./metaPixel')
    chargerPixel(ID)
    chargerPixel(ID)
    expect(file().filter(e => e[0] === 'init')).toHaveLength(1)
    expect(scripts).toHaveLength(1)
  })

  it('n’envoie plus rien après un retrait de l’accord', async () => {
    const { chargerPixel, retirerPixel, evenementPixel } = await import('./metaPixel')
    chargerPixel(ID)
    const avant = file()
    const taille = avant.length
    retirerPixel()
    evenementPixel('Purchase', { value: 30, currency: 'EUR' })
    expect(avant).toHaveLength(taille)
    expect(scripts).toEqual([])
  })

  it('ne transmet rien au serveur sans pixel, ni sans accord sur les coordonnées, ni après un retrait', async () => {
    const m = await import('./metaPixel')
    vi.stubGlobal('window', { location: { search: '?fbclid=abc' } })
    m.accepterCoordonnees(true)
    expect(m.accordPourServeur()).toBeUndefined()
    m.accepterCoordonnees(false)
    m.chargerPixel(ID)
    expect(m.accordPourServeur()).toBeUndefined()
    m.accepterCoordonnees(true)
    expect(m.accordPourServeur()).toMatchObject({ evenement: expect.stringMatching(/^[0-9a-f-]{36}$/), fbc: expect.stringMatching(/^fb\.1\.\d+\.abc$/) })
    m.retirerPixel()
    expect(m.accordPourServeur()).toBeUndefined()
  })

  it('donne au pixel le même numéro qu’au serveur', async () => {
    const m = await import('./metaPixel')
    m.chargerPixel(ID)
    m.evenementPixel('Purchase', { value: 30, currency: 'EUR' }, 'numero-1')
    expect(file().at(-1)).toEqual(['track', 'Purchase', { value: 30, currency: 'EUR' }, { eventID: 'numero-1' }])
  })
})
