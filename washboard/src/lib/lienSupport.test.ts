import { describe, it, expect } from 'vitest'
import { signerJetonSupport, signatureSupportValide, valeurCookieAcces, accesSupportTermine } from './lienSupport'

const env = { SUPABASE_SERVICE_ROLE_KEY: 'cle-de-test-pas-un-vrai-secret' }
const FIN = '2026-11-30T15:00:00.000Z'

describe('lien d’accès support signé (F19)', () => {
  it('accepte un jeton signé par le serveur', () => {
    const sig = signerJetonSupport('abc123', FIN, env)!
    expect(signatureSupportValide('abc123', FIN, sig, env)).toBe(true)
  })
  it('refuse un autre jeton ou une autre fin avec la même signature', () => {
    const sig = signerJetonSupport('abc123', FIN, env)!
    expect(signatureSupportValide('jeton-de-l-attaquant', FIN, sig, env)).toBe(false)
    expect(signatureSupportValide('abc123', '2099-01-01T00:00:00.000Z', sig, env)).toBe(false)
  })
  it('refuse une signature absente, mal formée ou sans secret', () => {
    expect(signatureSupportValide('abc123', FIN, null, env)).toBe(false)
    expect(signatureSupportValide('abc123', FIN, 'zz', env)).toBe(false)
    expect(signatureSupportValide('abc123', FIN, 'a'.repeat(64), {})).toBe(false)
    expect(signerJetonSupport('abc123', FIN, {})).toBeNull()
  })
})

describe('fin de l’accès support (F13)', () => {
  const avant = new Date('2026-11-30T14:30:00Z').getTime()
  const apres = new Date('2026-11-30T15:00:01Z').getTime()
  it('ouvert avant la fin, terminé après', () => {
    const v = valeurCookieAcces(FIN, env)!
    expect(accesSupportTermine(v, avant, env)).toBe(false)
    expect(accesSupportTermine(v, apres, env)).toBe(true)
  })
  it('un cookie dont on a repoussé la fin est traité comme terminé', () => {
    const v = valeurCookieAcces(FIN, env)!
    const triche = v.replace(FIN, '2099-01-01T00:00:00.000Z')
    expect(accesSupportTermine(triche, avant, env)).toBe(true)
  })
  it('un cookie illisible est traité comme terminé', () => {
    expect(accesSupportTermine('n-importe-quoi', avant, env)).toBe(true)
  })
})
