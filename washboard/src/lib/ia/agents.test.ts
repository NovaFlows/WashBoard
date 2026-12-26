import { describe, expect, it } from 'vitest'
import { de } from '@/lib/i18n/dictionnaires/de'
import { en } from '@/lib/i18n/dictionnaires/en'
import { es } from '@/lib/i18n/dictionnaires/es'
import { AGENTS_IA, REGLES_AGENT, texteAgent } from './agents'

describe('Agents IA', () => {
  it('chaque agent parle de WashBoard et porte les règles communes', () => {
    expect(new Set(AGENTS_IA.map(a => a.id)).size).toBe(AGENTS_IA.length)
    for (const a of AGENTS_IA) {
      const texte = texteAgent(a, c => c)
      expect(a.lignes[0]).toContain('WashBoard')
      expect(texte).toContain('attends mon accord')
      expect(texte.split('\n')).toHaveLength(a.lignes.length + REGLES_AGENT.length)
    }
  })
  it.each([['en', en], ['es', es], ['de', de]] as const)('tout est traduit : %s', (_, dico) => {
    for (const c of [...REGLES_AGENT, ...AGENTS_IA.flatMap(a => [a.nom, a.quoi, ...a.lignes])]) {
      const traduit = (dico as Record<string, unknown>)[c]
      expect(traduit, c).toBeTruthy()
      // La numérotation des étapes survit à la traduction.
      expect(/^\d\. /.exec(String(traduit))?.[0]).toBe(/^\d\. /.exec(c)?.[0])
    }
  })
})
