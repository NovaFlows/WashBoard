import { describe, expect, it } from 'vitest'
import type { ResumeClient } from './listeClients'
import {
  correspondAuFiltre, etiquettesClient, etiquettesParClient, joursDepuisDerniere, seuilGrosClient,
} from './etiquettesClient'

const NOW = new Date('2026-12-10T10:00:00Z')
const ilYa = (jours: number) => new Date(NOW.getTime() - jours * 86_400_000).toISOString()
const dansJours = (jours: number) => new Date(NOW.getTime() + jours * 86_400_000).toISOString()

const client = (p: Partial<ResumeClient> = {}): ResumeClient => ({
  cle: 'a@x.fr', email: 'a@x.fr', name: 'Alex', phone: '', isProfessional: false, companyName: null, addresses: [],
  derniere: { service: 'Lavage', date: ilYa(10) }, prochain: null, honoredCount: 1, totalRevenue: 50,
  activite: ilYa(10), documentsCount: 0, nePlusContacter: false, source: null, ...p,
})
const cles = (c: ResumeClient, seuil = Infinity) => etiquettesClient(c, NOW, seuil).map(e => e.cle)

describe('étiquettes de parcours', () => {
  it('un client à sa première prestation récente est « nouveau »', () => {
    expect(cles(client({ honoredCount: 1, derniere: { service: 'L', date: ilYa(20) } }))).toEqual(['nouveau'])
  })
  it('une première prestation ancienne (60 j) ne le laisse plus « nouveau », sans être « absent » non plus', () => {
    expect(cles(client({ honoredCount: 1, derniere: { service: 'L', date: ilYa(60) } }))).toEqual([])
  })
  it('3 prestations et une visite récente : « régulier »', () => {
    expect(cles(client({ honoredCount: 3, derniere: { service: 'L', date: ilYa(30) } }))).toEqual(['regulier'])
  })
  it('pas revenu depuis 4 mois : « absent » avec le nombre de mois', () => {
    const e = etiquettesClient(client({ derniere: { service: 'L', date: ilYa(125) } }), NOW, Infinity)
    expect(e).toEqual([{ cle: 'absent', mois: 4 }])
  })
  it('trois mois pile : « absent » ; la veille, non', () => {
    expect(cles(client({ derniere: { service: 'L', date: ilYa(90) } }))).toEqual(['absent'])
    expect(cles(client({ derniere: { service: 'L', date: ilYa(89) } }))).toEqual([])
  })
  it('plus d’un an : « perdu », pas « absent »', () => {
    expect(cles(client({ derniere: { service: 'L', date: ilYa(400) } }))).toEqual(['perdu'])
  })
  it('un rendez-vous à venir efface « absent » : il revient', () => {
    expect(cles(client({ derniere: { service: 'L', date: ilYa(200) }, prochain: { service: 'L', date: dansJours(3) } }))).toEqual(['rdv'])
  })
  it('jamais servi mais rendez-vous prévu : « nouveau » + « rdv »', () => {
    expect(cles(client({ derniere: null, honoredCount: 0, prochain: { service: 'L', date: dansJours(2) } }))).toEqual(['nouveau', 'rdv'])
  })
  it('jamais servi, rien de prévu (client né d’un devis) : aucune étiquette', () => {
    expect(cles(client({ derniere: null, honoredCount: 0 }))).toEqual([])
  })
  it('une entreprise reçoit « pro » en plus de son parcours', () => {
    expect(cles(client({ isProfessional: true, honoredCount: 4, derniere: { service: 'L', date: ilYa(10) } }))).toEqual(['regulier', 'pro'])
  })
})

describe('gros client', () => {
  const fichier = (montants: number[]) => montants.map((m, i) => client({ cle: `c${i}`, honoredCount: 3, totalRevenue: m }))

  it('trop peu de clients revenus : personne n’est « gros », le mot n’a pas de sens', () => {
    expect(seuilGrosClient(fichier([900, 400, 300, 100]))).toBe(Infinity)
  })
  it('le seuil est celui des 10 % qui ont le plus dépensé', () => {
    const f = fichier([1000, 900, 800, 700, 600, 500, 400, 300, 200, 100])
    expect(seuilGrosClient(f)).toBe(1000)
    const f20 = fichier(Array.from({ length: 20 }, (_, i) => (i + 1) * 100))
    expect(seuilGrosClient(f20)).toBe(1900)
  })
  it('un client venu une seule fois n’est jamais « gros », même s’il a beaucoup dépensé', () => {
    const f = [...fichier([1000, 900, 800, 700, 600]), client({ cle: 'solo', honoredCount: 1, totalRevenue: 5000 })]
    const seuil = seuilGrosClient(f)
    expect(cles(f[5], seuil)).not.toContain('gros')
    expect(cles(f[0], seuil)).toContain('gros')
  })
  it('« gros » vient en premier dans la liste', () => {
    const c = client({ honoredCount: 5, totalRevenue: 800, derniere: { service: 'L', date: ilYa(10) } })
    expect(cles(c, 500)).toEqual(['gros', 'regulier'])
  })
})

describe('filtres', () => {
  it('« absent » regroupe aussi les perdus de vue', () => {
    expect(correspondAuFiltre([{ cle: 'perdu' }], 'absent')).toBe(true)
    expect(correspondAuFiltre([{ cle: 'absent', mois: 3 }], 'absent')).toBe(true)
    expect(correspondAuFiltre([{ cle: 'nouveau' }], 'absent')).toBe(false)
  })
  it('étiquettes de tout un fichier, par clé de client', () => {
    const m = etiquettesParClient([client({ cle: 'x' }), client({ cle: 'y', derniere: { service: 'L', date: ilYa(200) } })], NOW)
    expect(m.get('y')?.[0].cle).toBe('absent')
    expect(m.size).toBe(2)
  })
  it('jours depuis la dernière prestation', () => {
    expect(joursDepuisDerniere(client({ derniere: { service: 'L', date: ilYa(12) } }), NOW)).toBe(12)
    expect(joursDepuisDerniere(client({ derniere: null }), NOW)).toBeNull()
  })
})
