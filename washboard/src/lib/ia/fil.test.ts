import { describe, expect, it } from 'vitest'
import { completer, estOui, fusionner, garderFils, lireFils, morceaux, oublierFils, toursDuFil, type MsgFil } from './fil'

const depot = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v) } } }
const actions = [{ outil: 'bloquer_un_moment', titre: 'Bloquer un moment', resume: 'Samedi matin.', args: {} }]

describe('les conversations de « Mon équipe » dans le navigateur', () => {
  it('« oui » vaut le bouton, une phrase qui commence par oui non', () => {
    for (const x of ['Oui', 'ok !', ' vas-y ', 'Valider', 'yes', 'sí', 'Ja.']) expect(estOui(x), x).toBe(true)
    for (const x of ['oui mais dimanche', 'non', '', 'jamais']) expect(estOui(x), x).toBe(false)
  })
  it('redit au collègue ce qu’il a proposé et ce qui en est advenu', () => {
    const fil = (etat?: MsgFil['etat']): MsgFil[] => [{ de: 'moi', texte: 'Bloque samedi' }, { de: 'collegue', texte: '', actions, etat }]
    expect(toursDuFil(fil('refusee'))).toEqual([{ de: 'moi', texte: 'Bloque samedi' }, { de: 'note', texte: 'Tu as proposé au laveur : Bloquer un moment (Samedi matin.). Il a touché « Non » : rien n’a été fait.' }])
    expect(toursDuFil(fil('remplacee'))[1].texte).toContain('sans valider')
    expect(toursDuFil(fil())[1].texte).toContain('En attente')
  })
  it('dans le groupe, chaque message garde qui l’a écrit', () => {
    expect(toursDuFil([{ de: 'collegue', qui: 'prix', texte: 'x', actions, etat: 'attente' }]).map(t => t.qui)).toEqual(['prix', 'prix'])
  })
  it('garde les 60 derniers messages, par laveur', () => {
    const d = depot()
    garderFils('a', { secretaire: Array.from({ length: 70 }, (_, i) => ({ de: 'moi' as const, texte: `${i}` })) }, d)
    expect(lireFils('a', d).secretaire).toHaveLength(60)
    expect(lireFils('a', d).secretaire.at(-1)!.texte).toBe('69')
    expect(lireFils('b', d)).toEqual({})
  })
  it('page fermée pendant « Valider » : le bouton ne revient pas', () => {
    const d = depot()
    garderFils('a', { prix: [{ de: 'collegue', texte: 'x', actions, etat: 'envoi' }] }, d)
    expect(lireFils('a', d).prix[0].etat).toBe('validee')
  })
  it('un stockage abîmé, plein ou refusé ne casse rien', () => {
    const lu = (v: string) => lireFils('a', { getItem: () => v })
    expect([lu('{'), lu('[]'), lu('null'), lu('{"prix":3}')]).toEqual([{}, {}, {}, {}])
    expect(lu('{"prix":[null,{"de":"pirate","texte":"x"},{"de":"moi","texte":"ok"}]}').prix).toEqual([{ de: 'moi', texte: 'ok' }])
    expect(() => garderFils('a', {}, { setItem: () => { throw new Error('plein') } })).not.toThrow()
  })
  it('chaque message reçoit un identifiant et une date croissante, une seule fois', () => {
    const [a, b] = completer([{ de: 'moi', texte: 'a' }, { de: 'collegue', texte: 'b' }], 1000)
    expect([a.le, b.le]).toEqual([1000, 1001])
    expect(a.id).toMatch(/^[0-9a-f-]{36}$/)
    const suite = completer([a, b, { de: 'moi', texte: 'c' }], 500)
    expect(suite[0]).toBe(a)
    expect(suite[2].le).toBe(1002)
    const natif = crypto.randomUUID
    Object.defineProperty(crypto, 'randomUUID', { value: undefined, configurable: true })
    try { expect(completer([{ de: 'moi', texte: 'x' }], 1)[0].id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/) }
    finally { Object.defineProperty(crypto, 'randomUUID', { value: natif, configurable: true }) }
  })
  it('ce que l’appareil avait gardé rejoint le serveur, qui a raison sur les messages connus', () => {
    const m = (id: string, le: number, texte: string): MsgFil => ({ id, le, de: 'moi', texte })
    const r = fusionner({ prix: [m('1', 1, 'serveur'), m('3', 3, 'c')] }, { prix: [m('1', 1, 'vieux'), m('2', 2, 'b')], page: [m('4', 4, 'd')] })
    expect(r.prix.map(x => x.texte)).toEqual(['serveur', 'b', 'c'])
    expect(r.page).toHaveLength(1)
  })
  it('oublie la réserve de l’appareil sans jamais casser', () => {
    const ote: string[] = []
    oublierFils('a', { removeItem: k => { ote.push(k) } })
    expect(ote).toEqual(['wb-equipe-a'])
    expect(() => oublierFils('a', { removeItem: () => { throw new Error('refusé') } })).not.toThrow()
  })
  it('met en gras et en puces, rien d’autre', () => {
    expect(morceaux('**9 h** : Thomas\n- Julie\n<b>x</b>')).toEqual([{ gras: true, texte: '9 h' }, { gras: false, texte: ' : Thomas\n• Julie\n<b>x</b>' }])
  })
})
