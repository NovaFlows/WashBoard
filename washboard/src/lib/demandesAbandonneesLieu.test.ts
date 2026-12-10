import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { resoudreLieu } from './demandesAbandonneesLieu'

const reponse = (properties: Record<string, unknown> | null) => ({ json: async () => ({ features: properties ? [{ properties }] : [] }) }) as unknown as Response

describe('resoudreLieu : ville et département d’une adresse saisie à la main', () => {
  const fetchMock = vi.fn()
  beforeEach(() => { fetchMock.mockReset(); vi.stubGlobal('fetch', fetchMock) })
  afterEach(() => { vi.unstubAllGlobals() })

  it('code postal dans le texte : aucun appel externe', async () => {
    expect(await resoudreLieu('10 rue de la Paix 75002 Paris')).toEqual({ ville: 'Paris', departement: '75' })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('sans code postal : interroge l’API adresse et en tire le département', async () => {
    fetchMock.mockResolvedValue(reponse({ score: 0.92, postcode: '92000', city: 'Nanterre' }))
    expect(await resoudreLieu('12 rue Voltaire Nanterre')).toEqual({ ville: 'Nanterre', departement: '92' })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('résultat trop incertain (score bas) : aucun département plutôt qu’un faux', async () => {
    fetchMock.mockResolvedValue(reponse({ score: 0.2, postcode: '13001', city: 'Marseille' }))
    expect(await resoudreLieu('quelque part près de chez moi')).toEqual({ ville: null, departement: null })
  })

  it('API indisponible : le prospect est quand même enregistré, sans département', async () => {
    fetchMock.mockRejectedValue(new Error('timeout'))
    expect(await resoudreLieu('12 rue Voltaire Nanterre')).toEqual({ ville: null, departement: null })
  })

  it('pas d’adresse : on garde le repli (anciennes pages)', async () => {
    expect(await resoudreLieu(undefined, { ville: 'Lyon', departement: null })).toEqual({ ville: 'Lyon', departement: null })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('adresse trop courte : pas d’appel externe', async () => {
    expect(await resoudreLieu('Rue')).toEqual({ ville: null, departement: null })
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
