import { describe, it, expect, vi, beforeEach } from 'vitest'

const fetchPlaces = vi.fn()
vi.mock('@/lib/googleMaps', () => ({ fetchPlaces: (...a: unknown[]) => fetchPlaces(...a) }))
const { chercherFiches, proposerFiches, verifierFiche } = await import('./ficheGoogle')

const lieu = (id: string, plus: object = {}) => ({ id, types: ['car_wash', 'establishment'], displayName: { text: `Laveur ${id}` }, ...plus })
beforeEach(() => { fetchPlaces.mockReset() })

describe('chercherFiches', () => {
  it('la fiche au même numéro passe en tête, quelle que soit son écriture', async () => {
    fetchPlaces.mockResolvedValue({ data: { places: [
      lieu('a', { rating: 4.2, userRatingCount: 5, shortFormattedAddress: '1 rue A, Lyon' }),
      lieu('b', { rating: 5, userRatingCount: 101, internationalPhoneNumber: '+33 6 12 34 56 78' }),
    ] } })
    const r = await chercherFiches('laveur', '0612345678')
    expect(r).toEqual([
      { id: 'b', nom: 'Laveur b', lieu: null, note: 5, avis: 101, memeTelephone: true },
      { id: 'a', nom: 'Laveur a', lieu: '1 rue A, Lyon', note: 4.2, avis: 5, memeTelephone: false },
    ])
    expect(JSON.parse(fetchPlaces.mock.calls[0][3].body)).toMatchObject({ includePureServiceAreaBusinesses: true })
  })

  it('écarte les simples adresses et limite à cinq', async () => {
    fetchPlaces.mockResolvedValue({ data: { places: [lieu('rue', { types: ['premise', 'street_address'] }), ...Array.from({ length: 8 }, (_, i) => lieu(String(i)))] } })
    expect((await chercherFiches('laveur', null))!.map(f => f.id)).toEqual(['0', '1', '2', '3', '4'])
  })

  it('sans numéro, aucune fiche n’est présentée comme celle du laveur', async () => {
    fetchPlaces.mockResolvedValue({ data: { places: [lieu('a')] } })
    expect((await chercherFiches('laveur', null))![0].memeTelephone).toBe(false)
  })

  it('distingue la panne de l’absence de résultat', async () => {
    fetchPlaces.mockResolvedValue(null)
    expect(await chercherFiches('laveur', null)).toBeNull()
    fetchPlaces.mockResolvedValue({ data: {} })
    expect(await chercherFiches('laveur', null)).toEqual([])
  })
})

describe('proposerFiches', () => {
  it('le nom suffit : une seule recherche', async () => {
    fetchPlaces.mockResolvedValue({ data: { places: [lieu('a', { internationalPhoneNumber: '+33 6 12 34 56 78' })] } })
    await proposerFiches('Kooki', '0612345678')
    expect(fetchPlaces).toHaveBeenCalledTimes(1)
  })

  it('nom trop courant : le numéro retrouve la bonne fiche, sans doublon', async () => {
    fetchPlaces.mockResolvedValueOnce({ data: { places: [lieu('autre')] } })
    fetchPlaces.mockResolvedValueOnce({ data: { places: [lieu('moi', { internationalPhoneNumber: '+33 6 12 34 56 78' }), lieu('voisin')] } })
    expect((await proposerFiches('My Clean', '0612345678'))!.map(f => f.id)).toEqual(['moi', 'autre'])
  })
})

describe('verifierFiche', () => {
  it.each([
    ['une entreprise', { data: { id: 'a', types: ['establishment'] } }, 'ok'],
    ['une adresse', { data: { id: 'a', types: ['street_address'] } }, 'invalide'],
    ['un identifiant inconnu', { introuvable: true }, 'invalide'],
    ['une panne', null, 'panne'],
  ])('%s', async (_nom, reponse, attendu) => {
    fetchPlaces.mockResolvedValue(reponse)
    expect(await verifierFiche('ChIJ3ZJDzvYZ2EURMjh3k2Dj7jQ')).toBe(attendu)
  })

  it.each(['..', 'a/b', 'court', 'x'.repeat(201)])('« %s » est refusé sans appeler Google', async id => {
    expect(await verifierFiche(id)).toBe('invalide')
    expect(fetchPlaces).not.toHaveBeenCalled()
  })
})
