import { describe, it, expect, vi } from 'vitest'
import { DELAI_MIN_MS, jetonOuverture, verifierOuverture, turnstileActif, verifierHumain } from './antiRobot'

const ENV = { SUPABASE_SERVICE_ROLE_KEY: 'secret-de-test' }
const T0 = Date.parse('2026-12-03T10:00:00Z')

describe('preuve d’ouverture', () => {
  it('passe après 3 secondes, refuse avant', () => {
    const jeton = jetonOuverture(T0, ENV)!
    expect(verifierOuverture(jeton, T0 + DELAI_MIN_MS, ENV)).toBe('ok')
    expect(verifierOuverture(jeton, T0 + 60 * 60_000, ENV)).toBe('ok')
    expect(verifierOuverture(jeton, T0 + DELAI_MIN_MS - 1, ENV)).toBe('trop_rapide')
    expect(verifierOuverture(jeton, T0, ENV)).toBe('trop_rapide')
  })

  it('refuse un jeton absent, mal formé ou falsifié', () => {
    const jeton = jetonOuverture(T0, ENV)!
    const plusTard = T0 + 10_000
    for (const faux of [undefined, null, 42, '', 'abc', `${T0}.${'0'.repeat(64)}`, `${T0 - 60_000}${jeton.slice(13)}`]) {
      expect(verifierOuverture(faux, plusTard, ENV)).toBe('absent')
    }
    expect(verifierOuverture(jeton, plusTard, { SUPABASE_SERVICE_ROLE_KEY: 'autre-secret' })).toBe('absent')
  })

  it('sans secret configuré, ne bloque personne', () => {
    expect(jetonOuverture(T0, {})).toBeNull()
    expect(verifierOuverture(undefined, T0, {})).toBe('ok')
  })
})

describe('vérification Cloudflare', () => {
  const CLES = { TURNSTILE_SECRET_KEY: 's', NEXT_PUBLIC_TURNSTILE_SITE_KEY: 'p' }
  const repondre = (corps: unknown, ok = true) => vi.fn(async () => ({ ok, json: async () => corps }) as Response)

  it('inactive tant que les deux clés ne sont pas configurées', async () => {
    expect(turnstileActif({})).toBe(false)
    expect(turnstileActif({ TURNSTILE_SECRET_KEY: 's' })).toBe(false)
    expect(turnstileActif(CLES)).toBe(true)
    const appel = repondre({ success: false })
    expect(await verifierHumain(undefined, '1.2.3.4', { TURNSTILE_SECRET_KEY: 's' }, appel)).toBe('inactif')
    expect(appel).not.toHaveBeenCalled()
  })

  it('accepte un jeton validé, refuse un jeton absent ou rejeté', async () => {
    const valide = repondre({ success: true })
    expect(await verifierHumain('jeton', '1.2.3.4', CLES, valide)).toBe('ok')
    const corps = (valide.mock.calls[0] as unknown as [string, RequestInit])[1].body as URLSearchParams
    expect(corps.get('response')).toBe('jeton')
    expect(corps.get('remoteip')).toBe('1.2.3.4')
    expect(await verifierHumain(undefined, '1.2.3.4', CLES, valide)).toBe('refuse')
    expect(await verifierHumain('x'.repeat(5000), '1.2.3.4', CLES, valide)).toBe('refuse')
    expect(await verifierHumain('jeton', '1.2.3.4', CLES, repondre({ success: false, 'error-codes': ['invalid-input-response'] }))).toBe('refuse')
    expect(await verifierHumain('jeton', '1.2.3.4', CLES, repondre({ success: false, 'error-codes': ['timeout-or-duplicate'] }))).toBe('refuse')
  })

  it('Cloudflare en panne : on laisse passer', async () => {
    expect(await verifierHumain('jeton', null, CLES, repondre({}, false))).toBe('indisponible')
    expect(await verifierHumain('jeton', null, CLES, repondre({ success: false, 'error-codes': ['internal-error'] }))).toBe('indisponible')
    expect(await verifierHumain('jeton', null, CLES, vi.fn(async () => { throw new Error('réseau') }))).toBe('indisponible')
  })
})
