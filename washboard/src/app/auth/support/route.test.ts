import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'

const { verifyOtp, redirect, poses } = vi.hoisted(() => ({
  verifyOtp: vi.fn(),
  redirect: vi.fn((url: string) => { throw new Error(`REDIRECT:${url}`) }),
  poses: [] as { nom: string; valeur: string }[],
}))
vi.mock('next/navigation', () => ({ redirect }))
vi.mock('next/headers', () => ({ cookies: async () => ({ set: (nom: string, valeur: string) => { poses.push({ nom, valeur }) } }) }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth: { verifyOtp } }) }))
vi.mock('@/lib/logger', () => ({ logger: { warn: vi.fn() } }))

const { GET } = await import('./route')
const { signerJetonSupport, accesSupportTermine } = await import('@/lib/lienSupport')

const FIN = '2026-11-30T15:00:00.000Z'
const appel = async (params: string) => {
  try { await GET(new NextRequest(`https://www.washboard.fr/auth/support?${params}`)); return 'aucune' } catch (e) { return (e as Error).message }
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-11-30T14:10:00Z'))
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'cle-de-test-pas-un-vrai-secret')
  verifyOtp.mockReset().mockResolvedValue({ error: null })
  poses.length = 0
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs() })

describe('GET /auth/support', () => {
  it('lien signé : session ouverte côté serveur, fin de l’accès posée, direction le tableau de bord (F19, F13)', async () => {
    const sig = signerJetonSupport('jeton-1', FIN)
    expect(await appel(`token_hash=jeton-1&fin=${FIN}&sig=${sig}`)).toBe('REDIRECT:/dashboard')
    expect(verifyOtp).toHaveBeenCalledWith({ token_hash: 'jeton-1', type: 'magiclink' })
    expect(poses).toHaveLength(1)
    expect(accesSupportTermine(poses[0].valeur, new Date('2026-11-30T14:59:00Z').getTime())).toBe(false)
    expect(accesSupportTermine(poses[0].valeur, new Date('2026-11-30T15:00:01Z').getTime())).toBe(true)
  })

  it('jeton sans signature, ou signé pour un autre jeton : refusé sans rien vérifier (F19)', async () => {
    const sig = signerJetonSupport('jeton-1', FIN)
    expect(await appel(`token_hash=jeton-attaquant&fin=${FIN}`)).toBe('REDIRECT:/login?lien=invalide')
    expect(await appel(`token_hash=jeton-attaquant&fin=${FIN}&sig=${sig}`)).toBe('REDIRECT:/login?lien=invalide')
    expect(verifyOtp).not.toHaveBeenCalled()
  })

  it('accès déjà terminé : refusé (F13)', async () => {
    vi.setSystemTime(new Date('2026-11-30T15:05:00Z'))
    const sig = signerJetonSupport('jeton-1', FIN)
    expect(await appel(`token_hash=jeton-1&fin=${FIN}&sig=${sig}`)).toBe('REDIRECT:/login?lien=invalide')
    expect(verifyOtp).not.toHaveBeenCalled()
  })

  it('jeton expiré chez Supabase : retour à la connexion', async () => {
    verifyOtp.mockResolvedValue({ error: { code: 'otp_expired' } })
    const sig = signerJetonSupport('jeton-2', FIN)
    expect(await appel(`token_hash=jeton-2&fin=${FIN}&sig=${sig}`)).toBe('REDIRECT:/login?lien=invalide')
    expect(poses).toHaveLength(0)
  })
})
