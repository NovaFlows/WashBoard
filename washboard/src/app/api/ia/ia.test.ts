import { createHash } from 'crypto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SLUG_DEMO } from '@/lib/slugDemo'
import { fauxAdmin } from '@/lib/ia/fauxAdmin.test-aide'

// Mêmes réponses en local, sur la CI et chez Vercel (qui lance les tests avec NODE_ENV=production).
vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'secret-de-test')
vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://www.washboard.fr')
const etat = vi.hoisted(() => ({ tables: {} as Record<string, Record<string, unknown>[]>, support: false, connecte: true }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => fauxAdmin(etat.tables) }))
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => (etat.support ? { value: 'x' } : undefined) }) }))
vi.mock('@/lib/requireWasher', async () => {
  const { NextResponse } = await import('next/server')
  return { requireWasher: async () => (etat.connecte ? { ok: true, ctx: { washerId: 'w1' } } : { ok: false, response: NextResponse.json({}, { status: 401 }) }) }
})
const { POST: inscrire } = await import('./inscription/route')
const { POST: jeton } = await import('./jeton/route')
const { POST: autoriser } = await import('./connexions/route')
const { POST: mcp, GET: mcpGet } = await import('../mcp/route')

const CLAUDE = 'https://claude.ai/api/mcp/auth_callback', V = 'v'.repeat(50)
const json = (corps: unknown, entetes = {}) => new Request('https://www.washboard.fr/x', { method: 'POST', body: JSON.stringify(corps), headers: { 'Content-Type': 'application/json', Origin: 'https://www.washboard.fr', ...entetes } }) as never
const formulaire = (c: Record<string, string>) => new Request('https://www.washboard.fr/x', { method: 'POST', body: new URLSearchParams(c) })

beforeEach(() => {
  etat.support = false; etat.connecte = true
  etat.tables = { washers: [{ id: 'w1', user_id: 'u1', slug: 'autonettoyage', name: 'T', plan: 'pro', account_status: 'active' }], services: [], service_categories: [] }
})
async function demander(retour = CLAUDE) {
  const { client_id } = await (await inscrire(json({ redirect_uris: [retour] }))).json()
  return { client_id, response_type: 'code', redirect_uri: retour, code_challenge: createHash('sha256').update(V).digest('base64url'), code_challenge_method: 'S256', state: 'S' }
}
async function relier() {
  const demande = await demander()
  const { vers } = await (await autoriser(json({ demande, accepte: true, peutModifier: true }))).json()
  const code = new URL(vers).searchParams.get('code')!
  return (await (await jeton(formulaire({ grant_type: 'authorization_code', code, client_id: demande.client_id, redirect_uri: CLAUDE, code_verifier: V }))).json()) as { access_token: string }
}
const appel = (t: string, method = 'tools/list', params = {}) => mcp(json({ jsonrpc: '2.0', id: 1, method, params }, { Authorization: `Bearer ${t}` }))

describe('du bouton « Connecter » au premier appel', () => {
  it('parcours complet', async () => {
    const { access_token } = await relier()
    const r = await appel(access_token)
    expect(r.status).toBe(200)
    expect((await r.json()).result.tools.length).toBeGreaterThan(8)
    expect((await (await appel(access_token, 'tools/call', { name: 'voir_prestations', arguments: {} })).json()).result.content[0].text).toBe('{"categories":[],"prestations":[]}')
  })
  it('sans jeton : 401 avec l’adresse où demander l’accès', async () => {
    const r = await appel('rien')
    expect(r.status).toBe(401)
    expect(r.headers.get('www-authenticate')).toContain('/.well-known/oauth-protected-resource/api/mcp')
    expect(mcpGet().status).toBe(405)
  })
  it('compte mis en pause ou fonction refermée : l’accès tombe aussitôt', async () => {
    const { access_token } = await relier()
    etat.tables.washers[0].account_status = 'suspended'
    expect((await appel(access_token)).status).toBe(401)
    Object.assign(etat.tables.washers[0], { account_status: 'active', plan: 'decouverte' })
    expect((await appel(access_token)).status).toBe(401)
    expect((await autoriser(json({ demande: await demander(), accepte: true }))).status).toBe(403)
    Object.assign(etat.tables.washers[0], { plan: 'starter' })
    expect((await appel(access_token)).status).toBe(200)
    Object.assign(etat.tables.washers[0], { slug: SLUG_DEMO })
    expect((await appel(access_token)).status).toBe(401)
  })
  it('Muse : accepté chez tous dès le Starter, refusé en Découverte', async () => {
    const corps = { demande: await demander('https://agent.meta.ai/api/hatch/oauth/callback'), accepte: true }
    expect((await autoriser(json(corps))).status).toBe(200)
    expect(etat.tables.connexions_ia[0].service).toBe('muse')
    Object.assign(etat.tables.washers[0], { slug: 'un-autre-laveur', plan: 'starter' })
    expect((await autoriser(json(corps))).status).toBe(200)
    Object.assign(etat.tables.washers[0], { plan: 'decouverte' })
    expect((await autoriser(json(corps))).status).toBe(403)
  })
  it('« Refuser » ne crée rien', async () => {
    const { vers } = await (await autoriser(json({ demande: await demander(), accepte: false }))).json()
    expect(new URL(vers).searchParams.get('error')).toBe('access_denied')
    expect(etat.tables.connexions_ia).toBeUndefined()
  })
  it('refuse un autre site, une session de dépannage, un visiteur, un compte non ouvert, une demande trafiquée', async () => {
    const demande = await demander(), corps = { demande, accepte: true }
    expect((await autoriser(json(corps, { Origin: 'https://pirate.fr' }))).status).toBe(403)
    expect((await autoriser(json({ ...corps, demande: { ...demande, redirect_uri: 'https://pirate.fr' } }))).status).toBe(400)
    etat.support = true
    expect((await autoriser(json(corps))).status).toBe(403)
    etat.support = false; etat.connecte = false
    expect((await autoriser(json(corps))).status).toBe(401)
    etat.connecte = true; etat.tables.washers[0].slug = SLUG_DEMO
    expect((await autoriser(json(corps))).status).toBe(403)
    expect(etat.tables.connexions_ia).toBeUndefined()
  })
  it('inscription et jetons : refus attendus', async () => {
    for (const redirect_uris of [undefined, [], ['https://pirate.fr'], [CLAUDE, 'https://pirate.fr']]) expect((await inscrire(json({ redirect_uris }))).status).toBe(400)
    expect(await (await jeton(formulaire({ grant_type: 'password' }))).json()).toEqual({ error: 'unsupported_grant_type' })
    expect(await (await jeton(formulaire({ grant_type: 'refresh_token', refresh_token: 'x', client_id: 'y' }))).json()).toEqual({ error: 'invalid_grant' })
    expect(await (await jeton(formulaire({ grant_type: 'refresh_token', resource: 'https://pirate.fr' }))).json()).toEqual({ error: 'invalid_target' })
  })
})
