import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

const { verifyOtp, redirect } = vi.hoisted(() => ({
  verifyOtp: vi.fn(),
  redirect: vi.fn((url: string) => { throw new Error(`REDIRECT:${url}`) }),
}))
vi.mock('next/navigation', () => ({ redirect }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth: { verifyOtp } }) }))
vi.mock('@/lib/logger', () => ({ logger: { warn: vi.fn() } }))

const { GET } = await import('./route')
const { signerJetonSupport } = await import('@/lib/lienSupport')

const appel = async (params: string) => {
  try { await GET(new NextRequest(`https://www.washboard.fr/auth/support?${params}`)); return 'aucune' } catch (e) { return (e as Error).message }
}

beforeEach(() => {
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'cle-de-test-pas-un-vrai-secret')
  verifyOtp.mockReset().mockResolvedValue({ error: null })
})

describe('GET /auth/support (F19)', () => {
  it('lien signé : session ouverte côté serveur, direction le tableau de bord', async () => {
    const sig = signerJetonSupport('jeton-1')
    expect(await appel(`token_hash=jeton-1&sig=${sig}`)).toBe('REDIRECT:/dashboard')
    expect(verifyOtp).toHaveBeenCalledWith({ token_hash: 'jeton-1', type: 'magiclink' })
  })

  it('jeton sans signature, ou signé pour un autre jeton : refusé sans rien vérifier', async () => {
    const sig = signerJetonSupport('jeton-1')
    expect(await appel('token_hash=jeton-attaquant')).toBe('REDIRECT:/login?lien=invalide')
    expect(await appel(`token_hash=jeton-attaquant&sig=${sig}`)).toBe('REDIRECT:/login?lien=invalide')
    expect(verifyOtp).not.toHaveBeenCalled()
  })

  it('jeton expiré : retour à la connexion', async () => {
    verifyOtp.mockResolvedValue({ error: { code: 'otp_expired' } })
    const sig = signerJetonSupport('jeton-2')
    expect(await appel(`token_hash=jeton-2&sig=${sig}`)).toBe('REDIRECT:/login?lien=invalide')
  })
})
