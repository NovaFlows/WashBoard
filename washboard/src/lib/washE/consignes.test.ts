import { describe, expect, it } from 'vitest'
import { GUIDE_WASH_E } from './complements'
import { MAX_HISTORIQUE, MAX_QUESTION, consignes, construireMessages, liensAutorises, nettoyerLiens } from './consignes'

describe('consignes', () => {
  it('contiennent les règles et tout le guide, et ne changent pas d’une question à l’autre (cache)', () => {
    const texte = consignes()
    expect(texte).toContain('Tu es Wash-E')
    expect(texte).toContain('"equipe"')
    for (const s of GUIDE_WASH_E) for (const e of s.entries) expect(texte).toContain(e.question)
    expect(consignes()).toBe(texte)
  })
  it('donnent les vrais chiffres des offres', () => {
    expect(consignes()).toContain('Starter : 19 € par mois')
  })
})

describe('liens', () => {
  it('seuls les liens du guide sont gardés', () => {
    const ok = liensAutorises()
    expect(ok.has('/dashboard/parametres/horaires')).toBe(true)
    expect(nettoyerLiens('Voir [vos horaires](/dashboard/parametres/horaires).')).toBe('Voir [vos horaires](/dashboard/parametres/horaires).')
    expect(nettoyerLiens('Allez sur [ce site](https://pirate.example) puis [ici](javascript:void).')).toBe('Allez sur ce site puis ici.')
  })
})

describe('construireMessages', () => {
  it('une seule question : un message utilisateur, avec la page et l’offre en tête', () => {
    expect(construireMessages([], 'Bonjour ?', { page: '/dashboard', offre: 'Pro' })).toEqual([
      { role: 'user', content: '[Page : /dashboard · Offre : Pro]\nBonjour ?' },
    ])
  })
  it('les rôles alternent et commencent par l’utilisateur', () => {
    const m = construireMessages([
      { de: 'wash', texte: 'Salut' }, { de: 'moi', texte: 'a' }, { de: 'moi', texte: 'b' }, { de: 'wash', texte: 'c' },
    ], 'd', {})
    expect(m.map(x => x.role)).toEqual(['user', 'assistant', 'user'])
    expect(m[0].content).toBe('a\nb')
    expect(m[2].content).toBe('d')
  })
  it('la question du moment ne s’accole pas à une réponse de Wash-E', () => {
    const m = construireMessages([{ de: 'moi', texte: 'a' }, { de: 'wash', texte: 'r' }], 'b', {})
    expect(m.at(-1)).toEqual({ role: 'user', content: 'b' })
  })
  it('borne l’historique et la question', () => {
    const long = Array.from({ length: 20 }, (_, i) => ({ de: (i % 2 ? 'wash' : 'moi') as 'moi' | 'wash', texte: `t${i}` }))
    expect(construireMessages(long, 'x'.repeat(MAX_QUESTION + 100), {}).flatMap(m => m.content.split('\n')).length).toBeLessThanOrEqual(MAX_HISTORIQUE + 2)
    expect(construireMessages([], 'x'.repeat(MAX_QUESTION + 100), {})[0].content.length).toBe(MAX_QUESTION)
  })
})

describe('fiche produit', () => {
  it('est dans les consignes, et ses liens sont autorisés', async () => {
    const { consignes, liensAutorises } = await import('./consignes')
    expect(consignes()).toContain('Rappel de rendez-vous par e-mail')
    expect(liensAutorises().has('/dashboard/clients/messages')).toBe(true)
  })
  it('le guide de connexion à Claude et ChatGPT ne va qu’aux laveurs qui ont l’écran, avec les mêmes boutons que lui', async () => {
    expect(consignes()).not.toContain('## Relier Claude')
    const texte = consignes({ assistants: true }), { readFileSync } = await import('fs')
    expect(texte).toContain('## Relier Claude')
    expect(liensAutorises().has('/dashboard/parametres/assistants/agents')).toBe(true)
    const ecran = readFileSync('src/components/ia/ConnexionsAssistants.tsx', 'utf8')
    for (const b of ['Ajouter un connecteur personnalisé', 'Ajouter un serveur MCP personnalisé', 'URL du serveur', 'Je comprends et souhaite continuer', 'Créer en tant que plugin', 'Connecter WashBoard']) {
      expect(ecran).toContain(b)
      expect(texte).toContain(b)
    }
  })
  it('la fiche de Muse ne va qu’aux laveurs chez qui il est ouvert, avec les mêmes boutons que l’écran', async () => {
    expect(consignes({ assistants: true })).not.toContain('## Muse, l')
    // Les gestes « terrain » ne sont promis qu'aux laveurs qui les ont.
    expect(consignes({ assistants: true, muse: true })).not.toContain('terminer un rendez-vous, noter un acompte')
    expect(consignes({ assistants: true, muse: true, terrain: true })).toContain('terminer un rendez-vous, noter un acompte')
    const texte = consignes({ assistants: true, muse: true }), { readFileSync } = await import('fs')
    const ecran = readFileSync('src/components/ia/ConnexionsAssistants.tsx', 'utf8')
    for (const b of ['Coffre-fort d’identifiants', 'petit personnage blanc']) {
      expect(ecran).toContain(b)
      expect(texte).toContain(b)
    }
  })
  it('la fiche détaillée des contrats ne va qu’aux laveurs chez qui ils sont ouverts', () => {
    expect(consignes()).not.toContain('## Contrats et abonnements')
    expect(consignes({ contrats: true })).toContain('## Contrats et abonnements')
    expect(liensAutorises().has('/dashboard/chiffres/contrats')).toBe(true)
  })
})
