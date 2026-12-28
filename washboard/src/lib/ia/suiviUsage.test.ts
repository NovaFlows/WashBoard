import { describe, expect, it } from 'vitest'
import { NOTIFICATION_EQUIPE, PRESENTATION } from './annonce'
import { chargerSuiviUsage, resumerUsage } from './suiviUsage'
import { fauxAdmin } from './fauxAdmin.test-aide'
import { budgetDuJour } from './usage'

const MIDI = Date.parse('2026-12-28T12:00:00Z')
const laveur = (id: string, slug: string, plus = {}) => ({ id, slug, name: id.toUpperCase(), plan: 'starter', subscription_status: 'active', ...plus }) as never
const msg = (washer_id: string, cree_le: string, agent = 'equipe') => ({ washer_id, agent, cree_le })

describe('qui parle à « Mon équipe » (outil interne)', () => {
  it('compte par laveur et par période, le plus actif d’abord, nos comptes à la fin', () => {
    const r = resumerUsage([laveur('nous', 'autonettoyage'), laveur('a', 'a'), laveur('b', 'b'), laveur('c', 'c'), laveur('d', 'd')], [
      ...Array.from({ length: 5 }, () => msg('nous', '2026-12-28T09:00:00Z')), msg('a', '2026-12-28T09:00:00Z', 'prix'),
      msg('b', '2026-12-28T08:00:00Z', 'secretaire'), msg('b', '2026-12-28T08:01:00Z'), msg('b', '2026-12-28T08:02:00Z'), msg('b', '2026-12-27T08:00:00Z', 'chiffres'), msg('d', '2026-12-10T08:00:00Z'),
    ], [{ washer_id: 'b', jour: '2026-12-28', montant: budgetDuJour('starter', '2026-12-28') / 2 }, { washer_id: 'c', jour: '2026-12-28', montant: 10 }], MIDI)
    expect(r.jour).toEqual([
      { id: 'b', name: 'B', interne: false, messages: 3, avec: ['Toute l’équipe', 'Léa'], pourcent: 50 },
      { id: 'a', name: 'A', interne: false, messages: 1, avec: ['Sofia'], pourcent: 0 },
      { id: 'c', name: 'C', interne: false, messages: 0, avec: [], pourcent: 1 },
      { id: 'nous', name: 'NOUS', interne: true, messages: 5, avec: ['Toute l’équipe'], pourcent: 0 },
    ])
    expect(r.hier.map(l => [l.id, l.messages])).toEqual([['b', 1]])
    expect(r.semaine[0]).toMatchObject({ id: 'b', messages: 4 })
  })
  it('le jour est celui du laveur : minuit passé à Paris, c’est encore hier à Cayenne', () => {
    const r = resumerUsage([laveur('g', 'g', { phone: '+594694000000' })], [msg('g', '2026-12-28T01:00:00Z')], [], MIDI)
    expect([r.jour.length, r.hier.length]).toEqual([0, 1])
  })
  it('lit la base, et ne demande JAMAIS le texte des messages', async () => {
    const tables = { discussions_equipe: [{ id: '1', washer_id: 'a', agent: 'prix', cree_le: '2026-12-28T09:00:00Z', 'contenu->>de': 'moi' }, { id: '2', washer_id: 'a', agent: 'prix', cree_le: '2026-12-28T09:00:01Z', 'contenu->>de': 'collegue' }], usage_equipe_ia: [], washers: [laveur('a', 'a')] }
    const vrai = fauxAdmin(tables), demandes: string[] = []
    const espion = { from: (t: string) => { const q = vrai.from(t), s = q.select; q.select = (c: string, o?: object) => { demandes.push(`${t}:${c}`); return s(c, o) }; return q } }
    expect((await chargerSuiviUsage(espion as never, MIDI))!.jour).toMatchObject([{ id: 'a', messages: 1 }])
    expect(demandes.find(d => d.startsWith('discussions_equipe'))).toBe('discussions_equipe:id, washer_id, agent, cree_le')
  })
  it('base muette : rien, sans casser ; personne : trois listes vides', async () => {
    for (const t of ['discussions_equipe', 'usage_equipe_ia', 'washers']) expect(await chargerSuiviUsage(fauxAdmin({ usage_equipe_ia: [{ washer_id: 'a', jour: '2026-12-28', montant: 1 }] }, [t]), MIDI), t).toBeNull()
    expect(await chargerSuiviUsage(fauxAdmin({}), MIDI)).toEqual({ jour: [], hier: [], semaine: [] })
  })
})

describe('l’annonce', () => {
  it('le titre tient sur un iPhone, et les 8 collègues se présentent', () => {
    expect(NOTIFICATION_EQUIPE.title.length).toBeLessThanOrEqual(26)
    expect(PRESENTATION).toHaveLength(8)
  })
})
