import { describe, expect, it } from 'vitest'
import { FAMILLES, OUTILS, OUTILS_GUIDES, estOutilGuide, nomOutil, outilPrevenu, outilsBranches, recoitDesDemandes } from './mesOutils'

const RIEN = { googleAgenda: false, assistants: [], pixel: false, adresseAlerte: null }

describe('Mes outils', () => {
  it('chaque outil est unique, et chaque famille en a au moins un', () => {
    expect(new Set(OUTILS.map(o => o.id)).size).toBe(OUTILS.length)
    for (const f of FAMILLES) expect(OUTILS.some(o => o.famille === f.cle)).toBe(true)
  })

  it('les outils à étapes', () => {
    expect(OUTILS_GUIDES.filter(recoitDesDemandes)).toEqual(['facebook-ads', 'google-ads', 'formulaire'])
    expect([estOutilGuide('make'), estOutilGuide('dougs'), estOutilGuide('../x')]).toEqual([true, false, false])
    expect(nomOutil('google-ads')).toBe('Google Ads')
  })

  it('reconnaît à qui est l’adresse prévenue', () => {
    expect(outilPrevenu(null)).toBeNull()
    expect(outilPrevenu('https://hook.eu2.make.com/abc')).toBe('make')
    expect(outilPrevenu('https://hook.integromat.com/abc')).toBe('make')
    expect(outilPrevenu('https://hooks.zapier.com/hooks/catch/1/2')).toBe('zapier')
    expect(outilPrevenu('https://fauxmake.com/abc')).toBe('autre')
    expect(outilPrevenu('pas une adresse')).toBe('autre')
  })

  it('ne dit « branché » que pour ce qui l’est', () => {
    expect(outilsBranches(RIEN)).toEqual([])
    expect(outilsBranches({ googleAgenda: true, assistants: ['claude'], pixel: true, adresseAlerte: 'https://hook.eu2.make.com/abc' }))
      .toEqual(['pixel', 'google-agenda', 'claude', 'make'])
  })
})
