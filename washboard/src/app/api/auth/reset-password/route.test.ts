import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

const { generateLink, envoyer, trouverCompte } = vi.hoisted(() => ({
  generateLink: vi.fn(),
  envoyer: vi.fn(),
  trouverCompte: vi.fn(),
}))
vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({ auth: { admin: { generateLink } } }) }))
vi.mock('resend', () => ({ Resend: class { emails = { send: envoyer } } }))
vi.mock('@/lib/compteParEmail', () => ({ trouverCompteParEmail: trouverCompte }))
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }))

const { POST } = await import('./route')

let n = 0
const requete = (email: string) => new NextRequest('https://www.washboard.fr/api/auth/reset-password', {
  method: 'POST',
  headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.3.0.${++n}`, origin: 'https://www.washboard.fr' },
  body: JSON.stringify({ email }),
})

beforeEach(() => {
  generateLink.mockReset().mockResolvedValue({ data: { properties: { action_link: 'https://lien' } }, error: null })
  envoyer.mockReset().mockResolvedValue({})
  trouverCompte.mockReset()
})

describe('POST /api/auth/reset-password', () => {
  it('compte confirmé : le lien part', async () => {
    trouverCompte.mockResolvedValue({ id: 'u1', email: `a${n}@b.fr`, email_confirmed_at: '2026-11-01T00:00:00Z' })
    const res = await POST(requete(`a${n}@b.fr`))
    expect(res.status).toBe(200)
    expect(generateLink).toHaveBeenCalledOnce()
    expect(envoyer).toHaveBeenCalledOnce()
  })

  it('adresse sans compte : même réponse, rien n’est envoyé (F8)', async () => {
    trouverCompte.mockResolvedValue(null)
    const res = await POST(requete(`inconnu${n}@b.fr`))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ success: true })
    expect(generateLink).not.toHaveBeenCalled()
  })

  it('inscription au numéro non vérifié : aucun lien, il confirmerait le compte (F12)', async () => {
    trouverCompte.mockResolvedValue({ id: 'u2', email: `p${n}@b.fr`, email_confirmed_at: null })
    const res = await POST(requete(`p${n}@b.fr`))
    expect(res.status).toBe(200)
    expect(generateLink).not.toHaveBeenCalled()
    expect(envoyer).not.toHaveBeenCalled()
  })
})

describe('POST /api/auth/reset-password — corps mal formé', () => {
  it('JSON invalide, corps vide ou e-mail qui n’est pas un texte : 400, rien n’est envoyé', async () => {
    const brut = (corps: string) => new NextRequest('https://www.washboard.fr/api/auth/reset-password', {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.4.0.${++n}`, origin: 'https://www.washboard.fr' }, body: corps,
    })
    for (const corps of ['{"email":', '', '{"email":123}', '{"email":["a@b.fr"]}']) {
      expect((await POST(brut(corps))).status).toBe(400)
    }
    expect(envoyer).not.toHaveBeenCalled()
  })
})
