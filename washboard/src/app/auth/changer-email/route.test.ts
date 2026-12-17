import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

// Arrivée du lien de changement d'adresse. Ce qui compte : les deux jetons sont présentés à
// Supabase côté serveur, l'adresse n'est donnée pour changée que si Supabase l'a appliquée (session
// rendue), un jeton refusé ou une demande mal formée mène à la page « lien non valable », aucune
// session n'est ouverte et le journal ne porte ni jeton ni adresse.

type Reponse = { data: { session: unknown; user: { id: string } | null }; error: { code?: string } | null }

class Redirection extends Error {
  constructor(public url: string) { super(`redirect ${url}`) }
}
vi.mock('next/navigation', () => ({ redirect: (url: string) => { throw new Redirection(url) } }))

const { verifyOtp, creerClient } = vi.hoisted(() => {
  const verifyOtp = vi.fn()
  return { verifyOtp, creerClient: vi.fn(() => ({ auth: { verifyOtp } })) }
})
vi.mock('@supabase/supabase-js', () => ({ createClient: creerClient }))
const { journal } = vi.hoisted(() => ({ journal: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }))
vi.mock('@/lib/logger', () => ({ logger: journal }))

const { GET, HEAD } = await import('./route')

const NOUVELLE = 'n'.repeat(56)
const ANCIENNE = 'a'.repeat(56)
const SANS_EFFET: Reponse = { data: { session: null, user: { id: 'u1' } }, error: null }
const APPLIQUE: Reponse = { data: { session: { access_token: 'x' }, user: { id: 'u1' } }, error: null }
const REFUSE: Reponse = { data: { session: null, user: null }, error: { code: 'otp_expired' } }

let n = 0
async function ouvrir(query: string): Promise<string> {
  const requete = new NextRequest(`https://www.washboard.fr/auth/changer-email${query}`, { headers: { 'x-forwarded-for': `10.7.${++n % 250}.${Math.floor(n / 250) + 1}` } })
  try {
    await GET(requete)
  } catch (e) {
    if (e instanceof Redirection) return e.url
    throw e
  }
  throw new Error('aucune redirection')
}
const valide = `?n=${NOUVELLE}&a=${ANCIENNE}`

beforeEach(() => {
  verifyOtp.mockReset()
  creerClient.mockClear()
  journal.error.mockClear(); journal.warn.mockClear(); journal.info.mockClear()
})

describe('GET /auth/changer-email', () => {
  it('changement sécurisé : la 1re confirmation n’applique rien, la 2e applique', async () => {
    verifyOtp.mockResolvedValueOnce(SANS_EFFET).mockResolvedValueOnce(APPLIQUE)
    expect(await ouvrir(valide)).toBe('/changer-email?resultat=ok')
    expect(verifyOtp.mock.calls.map(c => c[0])).toEqual([
      { token_hash: NOUVELLE, type: 'email_change' },
      { token_hash: ANCIENNE, type: 'email_change' },
    ])
    expect(journal.info).toHaveBeenCalledWith('auth.changer_email.adresse_changee', { userId: 'u1' })
  })

  it('réglage sans double confirmation : la 1re suffit, la 2e n’est pas présentée', async () => {
    verifyOtp.mockResolvedValueOnce(APPLIQUE)
    expect(await ouvrir(valide)).toBe('/changer-email?resultat=ok')
    expect(verifyOtp).toHaveBeenCalledTimes(1)
  })

  it('jeton refusé (déjà servi, expiré) : page « lien non valable »', async () => {
    verifyOtp.mockResolvedValueOnce(REFUSE)
    expect(await ouvrir(valide)).toBe('/changer-email?resultat=invalide')
    expect(journal.warn).toHaveBeenCalledWith('auth.changer_email.lien_invalide', { code: 'otp_expired' })
  })

  it('second jeton refusé : jamais présenté comme un succès', async () => {
    verifyOtp.mockResolvedValueOnce(SANS_EFFET).mockResolvedValueOnce(REFUSE)
    expect(await ouvrir(valide)).toBe('/changer-email?resultat=invalide')
  })

  it('jetons acceptés mais rien d’appliqué : signalé comme erreur, pas comme succès', async () => {
    verifyOtp.mockResolvedValue(SANS_EFFET)
    expect(await ouvrir(valide)).toBe('/changer-email?resultat=invalide')
    expect(journal.error).toHaveBeenCalledWith('auth.changer_email.non_applique', {})
  })

  it('jeton absent ou mal formé : Supabase n’est pas appelé', async () => {
    for (const query of ['', `?n=${NOUVELLE}`, `?a=${ANCIENNE}`, `?n=court&a=${ANCIENNE}`, `?n=${NOUVELLE}&a=${'a'.repeat(30)}%26x%3D1`]) {
      expect(await ouvrir(query)).toBe('/changer-email?resultat=invalide')
    }
    expect(creerClient).not.toHaveBeenCalled()
    expect(verifyOtp).not.toHaveBeenCalled()
  })

  it('le client Supabase ne garde aucune session', async () => {
    verifyOtp.mockResolvedValueOnce(SANS_EFFET).mockResolvedValueOnce(APPLIQUE)
    await ouvrir(valide)
    expect((creerClient.mock.calls[0] as unknown[])[2]).toEqual({ auth: { persistSession: false, autoRefreshToken: false } })
  })

  it('aucun jeton dans les journaux', async () => {
    verifyOtp.mockResolvedValueOnce(REFUSE)
    await ouvrir(valide)
    verifyOtp.mockResolvedValueOnce(SANS_EFFET).mockResolvedValueOnce(APPLIQUE)
    await ouvrir(valide)
    const tout = JSON.stringify([journal.info.mock.calls, journal.warn.mock.calls, journal.error.mock.calls])
    expect(tout).not.toContain(NOUVELLE)
    expect(tout).not.toContain(ANCIENNE)
  })

  it('au-delà de 30 ouvertures par quart d’heure depuis une même adresse IP : page « lien non valable »', async () => {
    verifyOtp.mockResolvedValue(REFUSE)
    const ip = `10.6.${n % 250}.9`
    const depuis = () => new NextRequest(`https://www.washboard.fr/auth/changer-email${valide}`, { headers: { 'x-forwarded-for': ip } })
    for (let i = 0; i < 30; i++) await GET(depuis()).catch(() => undefined)
    expect(verifyOtp).toHaveBeenCalledTimes(30)
    await GET(depuis()).catch(() => undefined)
    expect(verifyOtp).toHaveBeenCalledTimes(30)
    expect(journal.warn).toHaveBeenCalledWith('auth.changer_email.rate_limited', {})
  })

  it('HEAD (contrôle de lien) ne consomme aucun jeton', async () => {
    const res = HEAD()
    expect(res.status).toBe(200)
    expect(verifyOtp).not.toHaveBeenCalled()
  })
})
