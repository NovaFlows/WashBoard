import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest, NextResponse } from 'next/server'

// Ce qui compte : on n'entre JAMAIS dans le vrai compte sans son mot de passe, et le navigateur ne choisit pas le compte.

let slug: string | null
let connecte: boolean
const signInWithPassword = vi.fn()
const verifyOtp = vi.fn()
const generateLink = vi.fn()

vi.mock('@/lib/requireWasher', () => ({
  requireWasher: async () => connecte
    ? { ok: true, ctx: { washerId: `w-${slug}-${n}`, supabase: { auth: { signInWithPassword, verifyOtp } } } }
    : { ok: false, response: NextResponse.json({}, { status: 401 }) },
}))
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: () => ({ select: () => ({ eq: (col: string, v: string) => ({
      maybeSingle: async () => ({ data: col === 'id' ? { slug } : { user_id: `u-${v}` }, error: null }),
    }) }) }),
    auth: { admin: { getUserById: async (id: string) => ({ data: { user: { email: `${id}@exemple.fr` } }, error: null }), generateLink } },
  }),
}))
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }))

const { POST } = await import('./route')
const ORIGINE = 'https://www.washboard.fr'
let n = 0
const appeler = (corps: unknown = {}, origin = ORIGINE) => POST(new NextRequest(`${ORIGINE}/api/espace-test`, {
  method: 'POST', body: JSON.stringify(corps),
  headers: { 'content-type': 'application/json', origin, 'x-forwarded-for': `10.9.0.${n}` },
}))

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_APP_URL', ORIGINE)
  n++
  slug = 'kookii-clean'
  connecte = true
  signInWithPassword.mockReset().mockResolvedValue({ error: null })
  verifyOtp.mockReset().mockResolvedValue({ error: null })
  generateLink.mockReset().mockResolvedValue({ data: { properties: { hashed_token: 'jeton' } }, error: null })
})

describe('POST /api/espace-test', () => {
  it('ouvre la copie sans mot de passe depuis le vrai compte', async () => {
    expect((await appeler()).status).toBe(200)
    expect(generateLink).toHaveBeenCalledWith({ type: 'magiclink', email: 'u-kookii-clean-test@exemple.fr' })
    expect(verifyOtp).toHaveBeenCalledWith({ type: 'magiclink', token_hash: 'jeton' })
    expect(signInWithPassword).not.toHaveBeenCalled()
  })

  it('revient sur le vrai compte avec son mot de passe seulement', async () => {
    slug = 'kookii-clean-test'
    expect((await appeler({ motDePasse: 'secret' })).status).toBe(200)
    expect(signInWithPassword).toHaveBeenCalledWith({ email: 'u-kookii-clean@exemple.fr', password: 'secret' })
    expect(generateLink).not.toHaveBeenCalled()
  })

  it('refuse le retour sans mot de passe, ou avec un mauvais, sans donner l’adresse', async () => {
    slug = 'kookii-clean-test'
    for (const corps of [{}, { motDePasse: '' }, { motDePasse: { a: 1 } }, null]) expect((await appeler(corps)).status).toBe(400)
    expect(signInWithPassword).not.toHaveBeenCalled()
    signInWithPassword.mockResolvedValue({ error: { code: 'invalid_credentials' } })
    const r = await appeler({ motDePasse: 'faux' })
    expect(r.status).toBe(400)
    expect(await r.json()).toEqual({ error: 'Mot de passe incorrect.' })
    expect(generateLink).not.toHaveBeenCalled()
  })

  it('bloque après trop d’essais', async () => {
    slug = 'kookii-clean-test'
    signInWithPassword.mockResolvedValue({ error: { code: 'invalid_credentials' } })
    for (let i = 0; i < 6; i++) expect((await appeler({ motDePasse: 'faux' })).status).toBe(400)
    expect((await appeler({ motDePasse: 'secret' })).status).toBe(429)
    expect(signInWithPassword).toHaveBeenCalledTimes(6)
  })

  it('refuse les autres comptes, les visiteurs et les autres sites', async () => {
    slug = 'autre-laveur'
    expect((await appeler({ motDePasse: 'secret' })).status).toBe(403)
    connecte = false
    expect((await appeler()).status).toBe(401)
    connecte = true
    slug = 'kookii-clean'
    expect((await appeler({}, 'https://ailleurs.example')).status).toBe(403)
    expect(generateLink).not.toHaveBeenCalled()
  })

  it('dit de réessayer quand la connexion est en panne', async () => {
    generateLink.mockResolvedValue({ data: null, error: null })
    expect((await appeler()).status).toBe(503)
    slug = 'kookii-clean-test'
    signInWithPassword.mockResolvedValue({ error: { code: 'unexpected_failure' } })
    expect((await appeler({ motDePasse: 'secret' })).status).toBe(503)
  })
})
