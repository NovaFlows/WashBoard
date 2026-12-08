import { describe, it, expect } from 'vitest'
import type { ResumeClient } from './listeClients'
import { OPTIONS_PAR_DEFAUT, aDesFiltres, filtrerClients, lettreClient, parLettre, prestationsPresentes, trierClients } from './filtresListeClients'

const NOW = new Date('2026-12-08T12:00:00Z')
const ilYa = (j: number) => new Date(NOW.getTime() - j * 86_400_000).toISOString()

function client(nom: string, o: Partial<ResumeClient> & { jours?: number; service?: string } = {}): ResumeClient {
  const { jours, service, ...reste } = o
  return {
    cle: nom, email: `${nom}@x.fr`, name: nom, phone: '', isProfessional: false, companyName: null, addresses: [],
    derniere: jours === undefined ? null : { service: service ?? 'Lavage complet', date: ilYa(jours) },
    prochain: null, honoredCount: 2, totalRevenue: 100, activite: jours === undefined ? ilYa(999) : ilYa(jours),
    documentsCount: 0, nePlusContacter: false, source: null, ...reste,
  }
}

describe('trierClients', () => {
  const liste = [client('Zoé', { totalRevenue: 50, jours: 10 }), client('Émile', { totalRevenue: 300, jours: 200 }), client('Adam', { totalRevenue: 300, honoredCount: 5, jours: 40 })]
  it('les plus gros d’abord, puis le plus de prestations', () => {
    expect(trierClients(liste, 'gros').map(c => c.name)).toEqual(['Adam', 'Émile', 'Zoé'])
  })
  it('les plus récents d’abord', () => {
    expect(trierClients(liste, 'recent').map(c => c.name)).toEqual(['Zoé', 'Adam', 'Émile'])
  })
  it('de A à Z sans tenir compte des accents', () => {
    expect(trierClients(liste, 'az').map(c => c.name)).toEqual(['Adam', 'Émile', 'Zoé'])
  })
  it('ne modifie pas la liste d’origine', () => {
    const avant = liste.map(c => c.name)
    trierClients(liste, 'az')
    expect(liste.map(c => c.name)).toEqual(avant)
  })
})

describe('filtrerClients', () => {
  const liste = [
    client('A', { jours: 30, totalRevenue: 50 }),
    client('B', { jours: 120, totalRevenue: 150, service: 'Intérieur' }),
    client('C', { jours: 250, totalRevenue: 400 }),
    client('D', { jours: 500, totalRevenue: 100 }),
    client('E', { totalRevenue: 100 }),
  ]
  const noms = (o: Partial<typeof OPTIONS_PAR_DEFAUT>) => filtrerClients(liste, { ...OPTIONS_PAR_DEFAUT, ...o }, NOW).map(c => c.name)
  it('sans filtre, tout le monde', () => { expect(noms({})).toEqual(['A', 'B', 'C', 'D', 'E']) })
  it('par période de dernière visite', () => {
    expect(noms({ periode: 'moins3' })).toEqual(['A'])
    expect(noms({ periode: '3a6' })).toEqual(['B'])
    expect(noms({ periode: '6a12' })).toEqual(['C'])
    expect(noms({ periode: 'plus12' })).toEqual(['D'])
  })
  it('par montant', () => {
    expect(noms({ montant: 'moins100' })).toEqual(['A'])
    expect(noms({ montant: '100a300' })).toEqual(['B', 'D', 'E'])
    expect(noms({ montant: 'plus300' })).toEqual(['C'])
  })
  it('par prestation', () => { expect(noms({ prestation: 'Intérieur' })).toEqual(['B']) })
  it('les filtres se cumulent', () => { expect(noms({ periode: '3a6', montant: 'plus300' })).toEqual([]) })
})

describe('prestationsPresentes / aDesFiltres', () => {
  it('de la plus fréquente à la plus rare', () => {
    const l = [client('A', { jours: 1, service: 'X' }), client('B', { jours: 1, service: 'Y' }), client('C', { jours: 1, service: 'Y' }), client('D')]
    expect(prestationsPresentes(l)).toEqual(['Y', 'X'])
  })
  it('détecte un filtre posé, pas le tri', () => {
    expect(aDesFiltres(OPTIONS_PAR_DEFAUT)).toBe(false)
    expect(aDesFiltres({ ...OPTIONS_PAR_DEFAUT, tri: 'az' })).toBe(false)
    expect(aDesFiltres({ ...OPTIONS_PAR_DEFAUT, montant: 'plus300' })).toBe(true)
  })
})

describe('lettres A–Z', () => {
  it('une lettre sans accent, # sinon', () => {
    expect(lettreClient(client('Émile'))).toBe('E')
    expect(lettreClient(client('3M Auto'))).toBe('#')
    expect(lettreClient(client('Garage', { isProfessional: true, companyName: 'Dupont SARL' }))).toBe('D')
  })
  it('range par lettre, # en dernier', () => {
    const g = parLettre([client('Zoé'), client('3M'), client('Adam'), client('Alice')])
    expect(g.map(x => x.lettre)).toEqual(['A', 'Z', '#'])
    expect(g[0].clients.map(c => c.name)).toEqual(['Adam', 'Alice'])
  })
})
