import { afterEach, describe, expect, it, vi } from 'vitest'
import { lieuxPossiblesDuClient, paysDuLaveur } from './lieu'

const ville = (name: string, postcode: string) => ({ properties: { type: 'municipality', name, postcode, city: name, score: 0.95 } })
const rue = (label: string, city: string) => ({ properties: { type: 'street', name: 'Rue', label, city, postcode: '60230', score: 0.8 } })
const chez = (center_address: string, phone = '0600000000') => ({ phone, zone_config: { center_address } })
const zone = { zone_config: { center_address: 'Maffliers, France', center_lat: 49.08, center_lng: 2.31 } }
const urls: string[] = []
function service(villes: unknown[], tout: unknown[] = villes) {
  vi.stubGlobal('fetch', async (u: string) => { urls.push(u); return Response.json({ features: u.includes('type=municipality') ? villes : tout }) })
}
afterEach(() => { urls.length = 0; vi.unstubAllGlobals(); vi.unstubAllEnvs() })

describe('la ville écrite par le client', () => {
  it('trouve Chambly sans code postal, en cherchant autour du laveur', async () => {
    service([ville('Chambly', '60230')])
    expect(await lieuxPossiblesDuClient('chambly', zone)).toEqual([{ adresse: '60230 Chambly, France', sur: true }])
    expect(urls.every(u => u.includes('lat=49.08'))).toBe(true)
  })
  it('garde toutes les villes du même nom, et ignore les arrondissements', async () => {
    service([ville('Saint-Denis', '93200'), ville('Saint-Denis', '11310')])
    expect((await lieuxPossiblesDuClient('St Denis', zone)).map(l => l.adresse)).toEqual(['93200 Saint-Denis, France', '11310 Saint-Denis, France'])
    service([ville('Lyon', '69001'), ville('Lyon 3e Arrondissement', '69003')])
    expect(await lieuxPossiblesDuClient('Lyon', zone)).toEqual([{ adresse: '69001 Lyon, France', sur: true }])
  })
  it('n’est pas sûr quand le nom est peut-être raccourci', async () => {
    service([ville('Montigny-le-Bretonneux', '78180')])
    expect((await lieuxPossiblesDuClient('Montigny', zone)).every(l => !l.sur)).toBe(true)
    service(['02110', '14210', '18250', '45170', '50540'].map(c => ville('Montigny', c)))
    expect((await lieuxPossiblesDuClient('Montigny', zone)).every(l => !l.sur)).toBe(true)
    // Beauvais et Beauvais-sur-Matha : les deux sont dans la liste, inutile de demander un code postal.
    service([ville('Beauvais', '60000'), ville('Beauvais-sur-Matha', '17490')])
    expect(await lieuxPossiblesDuClient('Beauvais', zone)).toEqual([{ adresse: '60000 Beauvais, France', sur: true }, { adresse: '17490 Beauvais-sur-Matha, France', sur: true }])
  })
  it('refuse une rue trouvée dans une autre ville', async () => {
    service([], [rue('Rue de la Republique 71110 Chambilly', 'Chambilly')])
    expect(await lieuxPossiblesDuClient('12 rue de la République Chambly', zone)).toEqual([])
    service([], [rue('Rue Henri Barbusse 60230 Chambly', 'Chambly')])
    expect(await lieuxPossiblesDuClient('12 rue Henri Barbusse Chambly', zone)).toEqual([{ adresse: 'Rue Henri Barbusse 60230 Chambly, France', sur: true }])
  })
  it('déduit le pays du laveur de son adresse, sinon de son numéro', () => {
    const code = (base_address: string, phone = '') => paysDuLaveur({ base_address, phone }).code
    expect(['Lausanne, Suisse', 'Wanze, Belgique', '97300 Cayenne', '97600 Kaweni', '97400 Saint-Denis, France', '12 rue de Belgique, 69001 Lyon', 'Montréal, QC, Canada'].map(a => code(a))).toEqual(['CH', 'BE', 'GF', 'YT', 'RE', 'FR', 'CA'])
    expect(['+41791234567', '+32470123456', '0694123456', '0639123456', '0692123456', '0612345678', '+352621123456'].map(t => code('', t))).toEqual(['CH', 'BE', 'GF', 'YT', 'RE', 'FR', 'LU'])
    expect(code('12 rue case en paille', '0694123456')).toBe('GF')
  })
  it('reste sur le territoire du laveur', async () => {
    service([ville('Le Port', '97420'), ville('Le Port', '09320')])
    expect(await lieuxPossiblesDuClient('Le Port', chez('97400 Saint-Denis'))).toEqual([{ adresse: '97420 Le Port, La Réunion', sur: true }])
    expect(await lieuxPossiblesDuClient('Le Port', zone)).toEqual([{ adresse: '09320 Le Port, France', sur: true }])
  })
  it('cherche en Suisse pour un laveur suisse, puis de l’autre côté de la frontière', async () => {
    vi.stubEnv('GOOGLE_MAPS_API_KEY', 'cle')
    vi.stubGlobal('fetch', async (u: string) => {
      urls.push(u)
      const dansLePays = u.includes('country:CH'), ailleurs = u.includes('Annemasse')
      return Response.json({ status: 'OK', results: [dansLePays && ailleurs ? { formatted_address: 'Suisse', types: ['country'], partial_match: true } : { formatted_address: ailleurs ? '74100 Annemasse, France' : '1260 Nyon, Suisse', types: ['locality'], geometry: { location: { lat: 46.2, lng: 6.1 } } }] })
    })
    expect(await lieuxPossiblesDuClient('Nyon', chez('', '+41791234567'))).toEqual([{ adresse: '1260 Nyon, Suisse', sur: true }])
    expect(urls.every(u => u.includes('country:CH'))).toBe(true)
    expect(await lieuxPossiblesDuClient('Annemasse', chez('Genève, Suisse'))).toEqual([{ adresse: '74100 Annemasse, France', sur: false }])
  })
  it('n’interroge personne avec un code postal français, et survit à une panne', async () => {
    service([])
    expect((await lieuxPossiblesDuClient('60230 Chambly', zone))[0].adresse).toBe('60230 Chambly, France')
    expect((await lieuxPossiblesDuClient('97351 Matoury', chez('97300 Cayenne')))[0].adresse).toBe('97351 Matoury, Guyane française')
    expect(urls).toEqual([])
    vi.stubGlobal('fetch', async () => { throw new Error('panne') })
    expect(await lieuxPossiblesDuClient('Chambly', zone)).toEqual([{ adresse: 'Chambly, France', sur: false }])
  })
})
