import { describe, it, expect } from 'vitest'
import { signerJetonSupport, signatureSupportValide } from './lienSupport'

const env = { SUPABASE_SERVICE_ROLE_KEY: 'cle-de-test-pas-un-vrai-secret' }

describe('lien d’accès support signé', () => {
  it('accepte un jeton signé par le serveur', () => {
    const sig = signerJetonSupport('abc123', env)!
    expect(signatureSupportValide('abc123', sig, env)).toBe(true)
  })
  it('refuse un jeton d’un autre compte avec la même signature', () => {
    const sig = signerJetonSupport('abc123', env)!
    expect(signatureSupportValide('jeton-de-l-attaquant', sig, env)).toBe(false)
  })
  it('refuse une signature absente, mal formée ou sans secret', () => {
    expect(signatureSupportValide('abc123', null, env)).toBe(false)
    expect(signatureSupportValide('abc123', 'zz', env)).toBe(false)
    expect(signatureSupportValide('abc123', 'a'.repeat(64), {})).toBe(false)
    expect(signerJetonSupport('abc123', {})).toBeNull()
  })
})
