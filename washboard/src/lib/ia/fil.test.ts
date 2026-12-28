import { describe, expect, it } from 'vitest'
import { estOui, garderFils, lireFils, morceaux, toursDuFil, type MsgFil } from './fil'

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
  it('met en gras et en puces, rien d’autre', () => {
    expect(morceaux('**9 h** : Thomas\n- Julie\n<b>x</b>')).toEqual([{ gras: true, texte: '9 h' }, { gras: false, texte: ' : Thomas\n• Julie\n<b>x</b>' }])
  })
})
