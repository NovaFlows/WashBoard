import { describe, expect, it } from 'vitest'
import { assembler, suivrePauses } from './pauses'

/** Joue une suite de [durée en ms, volume] et rend les moments où l'on coupe. */
function jouer(...sons: [number, number][]) {
  const p = suivrePauses(0), coupes: number[] = []
  let t = 0
  for (const [duree, volume] of sons) for (const fin = t + duree; t < fin;) { t += 50; if (p.mesurer(volume, t)) { coupes.push(t); p.recommencer(t) } }
  return { coupes, parole: p.parole() }
}
const VOIX = 0.1, CALME = 0.002

describe('où couper un message parlé', () => {
  it('à la fin d’une phrase, une seule fois, et jamais pendant le silence qui suit', () => {
    const { coupes, parole } = jouer([2000, VOIX], [5000, CALME])
    expect(coupes).toEqual([2700])
    expect(parole).toBe(false) // le silence restant ne sera pas envoyé
  })
  it('pas sur une hésitation, mais une respiration suffit quand la phrase est longue', () => {
    expect(jouer([1500, VOIX], [600, CALME], [2000, VOIX], [600, CALME], [300, VOIX]).coupes).toEqual([])
    expect(jouer([8000, VOIX], [450, CALME], [500, VOIX]).coupes).toEqual([8400])
  })
  it('sans pause, coupe quand même au bout de 20 secondes', () => { expect(jouer([21_000, VOIX]).coupes).toEqual([20_000]) })
  it('silence seul : rien à envoyer', () => { expect(jouer([20_000, CALME])).toEqual({ coupes: [], parole: false }) })
  it('un moteur qui tourne n’est pas une voix, et n’empêche pas de l’entendre', () => {
    const p = suivrePauses(0)
    let t = 0
    for (; t < 60_000; t += 50) if (p.mesurer(0.02, t)) p.recommencer(t)
    p.recommencer(t)
    for (const fin = t + 1000; t < fin; t += 50) p.mesurer(0.02, t)
    expect(p.parole()).toBe(false)
    p.mesurer(0.15, t)
    expect(p.parole()).toBe(true)
  })
  it('recolle les morceaux dans l’ordre, sans ceux qui manquent', () => { expect(assembler([' Bonjour Léa,', null, '', 'bloque samedi. '])).toBe('Bonjour Léa, bloque samedi.') })
})
