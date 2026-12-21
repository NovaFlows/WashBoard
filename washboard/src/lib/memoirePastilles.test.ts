import { describe, expect, it } from 'vitest'
import { pastilleEnMemoire, pastilleFraiche, retenirPastille } from './memoirePastilles'

describe('memoirePastilles', () => {
  it('garde la réponse et la dit fraîche pendant la durée donnée', () => {
    retenirPastille('non-lues', 'a', 3, 1_000)
    expect(pastilleEnMemoire('non-lues', 'a')).toBe(3)
    expect(pastilleFraiche('non-lues', 'a', 60_000, 60_999)).toBe(true)
    expect(pastilleFraiche('non-lues', 'a', 60_000, 61_000)).toBe(false)
  })

  it('garde un zéro (rien à lire), différent de « jamais lu »', () => {
    retenirPastille('non-lues', 'zero', 0, 0)
    expect(pastilleEnMemoire('non-lues', 'zero')).toBe(0)
  })

  it('ne montre jamais la réponse d’un autre laveur ni d’une autre pastille', () => {
    retenirPastille('est-equipe', 'equipe', { membre: true }, 0)
    expect(pastilleEnMemoire('est-equipe', 'laveur')).toBeNull()
    expect(pastilleFraiche('est-equipe', 'laveur', 60_000, 0)).toBe(false)
    expect(pastilleEnMemoire('non-lues', 'equipe')).toBeNull()
  })

  it('ne garde rien sans slug', () => {
    retenirPastille('non-lues', undefined, 5, 0)
    expect(pastilleEnMemoire('non-lues', undefined)).toBeNull()
    expect(pastilleFraiche('non-lues', undefined, 60_000, 0)).toBe(false)
  })
})
