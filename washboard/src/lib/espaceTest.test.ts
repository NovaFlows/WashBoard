import { describe, expect, it } from 'vitest'
import { aUnEspaceTest, estEspaceTest, passageDepuis } from './espaceTest'

describe('espaceTest', () => {
  it('va du vrai compte à la copie sans mot de passe', () => {
    expect(passageDepuis('kookii-clean')).toEqual({ vers: 'kookii-clean-test', motDePasseExige: false })
    expect(aUnEspaceTest('kookii-clean')).toBe(true)
    expect(estEspaceTest('kookii-clean')).toBe(false)
  })
  it('exige le mot de passe pour revenir', () => {
    expect(passageDepuis('kookii-clean-test')).toEqual({ vers: 'kookii-clean', motDePasseExige: true })
    expect(estEspaceTest('kookii-clean-test')).toBe(true)
    expect(aUnEspaceTest('kookii-clean-test')).toBe(false)
  })
  it('AutoNett a la sienne', () => {
    expect(passageDepuis('autonettoyage')).toEqual({ vers: 'autonett-test', motDePasseExige: false })
    expect(passageDepuis('autonett-test')).toEqual({ vers: 'autonettoyage', motDePasseExige: true })
  })
  it('ne propose rien aux autres comptes', () => {
    for (const s of ['autre', '', null, undefined]) {
      expect(passageDepuis(s)).toBeNull()
      expect(aUnEspaceTest(s) || estEspaceTest(s)).toBe(false)
    }
  })
})
