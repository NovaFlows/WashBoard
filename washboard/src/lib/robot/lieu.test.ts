import { afterEach, describe, expect, it, vi } from 'vitest'
import { lieuxPossiblesDuClient } from './lieu'

const ville = (name: string, postcode: string) => ({ properties: { type: 'municipality', name, postcode, city: name, score: 0.95 } })
const rue = (label: string, city: string) => ({ properties: { type: 'street', name: 'Rue', label, city, postcode: '60230', score: 0.8 } })
const zone = { center_address: 'Maffliers, France', center_lat: 49.08, center_lng: 2.31 }
const urls: string[] = []
function service(villes: unknown[], tout: unknown[] = villes) {
  vi.stubGlobal('fetch', async (u: string) => { urls.push(u); return Response.json({ features: u.includes('type=municipality') ? villes : tout }) })
}
afterEach(() => { urls.length = 0; vi.unstubAllGlobals() })

describe('la ville écrite par le client', () => {
  it('trouve Chambly sans code postal, en cherchant autour du laveur', async () => {
    service([ville('Chambly', '60230')])
    expect(await lieuxPossiblesDuClient('chambly', zone)).toEqual([{ adresse: '60230 Chambly, France', sur: true }])
    expect(urls.every(u => u.includes('lat=49.08'))).toBe(true)
  })
  it('garde toutes les villes du même nom, et ignore les arrondissements', async () => {
    service([ville('Saint-Denis', '93200'), ville('Saint-Denis', '97400')])
    expect((await lieuxPossiblesDuClient('St Denis', zone)).map(l => l.adresse)).toEqual(['93200 Saint-Denis, France', '97400 Saint-Denis, France'])
    service([ville('Lyon', '69001'), ville('Lyon 3e Arrondissement', '69003')])
    expect(await lieuxPossiblesDuClient('Lyon', zone)).toEqual([{ adresse: '69001 Lyon, France', sur: true }])
  })
  it('n’est pas sûr quand le nom est peut-être raccourci', async () => {
    service([ville('Beaumont', '63110'), ville('Beaumont-sur-Oise', '95260')])
    expect((await lieuxPossiblesDuClient('Beaumont', zone)).every(l => !l.sur)).toBe(true)
  })
  it('refuse une rue trouvée dans une autre ville', async () => {
    service([], [rue('Rue de la Republique 71110 Chambilly', 'Chambilly')])
    expect(await lieuxPossiblesDuClient('12 rue de la République Chambly', zone)).toEqual([])
    service([], [rue('Rue Henri Barbusse 60230 Chambly', 'Chambly')])
    expect(await lieuxPossiblesDuClient('12 rue Henri Barbusse Chambly', zone)).toEqual([{ adresse: 'Rue Henri Barbusse 60230 Chambly, France', sur: true }])
  })
  it('n’interroge personne avec un code postal ou à l’étranger, et survit à une panne', async () => {
    service([])
    expect((await lieuxPossiblesDuClient('60230 Chambly', zone))[0].adresse).toBe('60230 Chambly, France')
    expect((await lieuxPossiblesDuClient('Namur', { center_address: 'Liège, Belgique' }))[0].adresse).toBe('Namur, Belgique')
    expect(urls).toEqual([])
    vi.stubGlobal('fetch', async () => { throw new Error('panne') })
    expect(await lieuxPossiblesDuClient('Chambly', zone)).toEqual([{ adresse: 'Chambly, France', sur: false }])
  })
})
