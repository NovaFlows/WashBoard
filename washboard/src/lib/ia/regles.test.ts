import { SLUG_DEMO } from '@/lib/slugDemo'
import { IA_OUVERTE_A_TOUS } from './ouverture'
import { describe, expect, it } from 'vitest'
import { adressesDuClient, baseSite, creerClientId, defiRespecte, lireDemande, ressourceAcceptee, retourVers, serviceDeLAdresse } from './regles'
import { SERVICES_IA, TERRAIN_POUR_LES_BRANCHEMENTS_DES, iaOuverte, iaPermise, serviceOuvert, servicesProposes, suiteConnexion, terrainOuvert, terrainPourConnexion } from './services'
import { traiterMessage, type Serveur } from './protocole'

const env = { SUPABASE_SERVICE_ROLE_KEY: 'secret-de-test', NODE_ENV: 'production' }
const CLAUDE = 'https://claude.ai/api/mcp/auth_callback'
const GEMINI = 'https://oauth-redirect.googleusercontent.com/r/user_bound_custom-mcp-abc_12'

describe('adresses de retour', () => {
  it.each([
    [CLAUDE, 'claude'], ['https://claude.com/api/mcp/auth_callback', 'claude'], ['https://chatgpt.com/connector_platform_oauth_redirect', 'chatgpt'],
    ['https://chatgpt.com/connector/oauth/abc-1_2', 'chatgpt'], [GEMINI, null],
    ['https://agent.meta.ai/api/hatch/oauth/callback', 'muse'],
  ])('%s → %s', (a, s) => expect(serviceDeLAdresse(a)).toBe(s))
  it.each([
    'http://claude.ai/api/mcp/auth_callback', 'https://claude.ai.pirate.fr/api/mcp/auth_callback', 'https://claude.ai@pirate.fr/api/mcp/auth_callback', 'https://claude.ai:8443/api/mcp/auth_callback',
    `${CLAUDE}?x=1`, `${CLAUDE}#x`, 'https://claude.ai/autre', 'https://agent.meta.ai/autre', 'https://meta.ai/api/hatch/oauth/callback', 'https://agent.meta.ai.pirate.fr/api/hatch/oauth/callback', 'https://chatgpt.com/connector/oauth/../../autre', 'https://oauth-redirect.googleusercontent.com/r/projet-pirate', 'pas une adresse', '', null, `${CLAUDE}${'x'.repeat(600)}`,
  ])('refuse %s', a => expect(serviceDeLAdresse(a)).toBeNull())
})

describe('demande d’autorisation', () => {
  const id = creerClientId([CLAUDE], env)
  const p = { response_type: 'code', client_id: id, redirect_uri: CLAUDE, code_challenge: 'a'.repeat(43), code_challenge_method: 'S256', state: 'é&=', resource: 'https://www.washboard.fr/api/mcp' }
  it('accepte une demande complète et renvoie code, état et émetteur', () => {
    const r = lireDemande(p, env)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    const u = new URL(retourVers(r.demande, { code: 'C' }, env))
    expect(Object.fromEntries(u.searchParams)).toEqual({ code: 'C', state: 'é&=', iss: 'https://www.washboard.fr' })
    expect(new URL(retourVers({ ...r.demande, etat: null }, { erreur: 'access_denied' }, env)).searchParams.get('error')).toBe('access_denied')
  })
  it.each([
    ['client', { client_id: undefined }], ['client', { client_id: `${id}x` }], ['client', { client_id: 'a.b.c' }], ['client', { redirect_uri: 'https://claude.com/api/mcp/auth_callback' }], ['client', { redirect_uri: 'https://pirate.fr' }],
    ['type', { response_type: 'token' }], ['pkce', { code_challenge_method: 'plain' }], ['pkce', { code_challenge: undefined }], ['ressource', { resource: 'https://pirate.fr' }], ['etat', { state: 'x'.repeat(5000) }],
  ])('refuse (%s)', (erreur, plus) => expect(lireDemande({ ...p, ...plus }, env)).toEqual({ ok: false, erreur }))
  it('un identifiant signé avec un autre secret, ou au contenu étrange, ne vaut rien', () => {
    expect(adressesDuClient(id, { SUPABASE_SERVICE_ROLE_KEY: 'autre' })).toBeNull()
    expect(adressesDuClient(creerClientId([1] as unknown as string[], env), env)).toBeNull()
    expect(() => creerClientId([CLAUDE], {})).toThrow()
  })
  it('petites règles', () => {
    expect(ressourceAcceptee('https://www.washboard.fr/', env)).toBe(true)
    expect(baseSite({ NEXT_PUBLIC_APP_URL: 'http://localhost:3000/' })).toBe('http://localhost:3000')
    expect(baseSite({})).toBe('https://www.washboard.fr')
    expect(defiRespecte('court', 'x')).toBe(false)
    expect(defiRespecte('a'.repeat(50), null)).toBe(false)
  })
  it('après la connexion, on ne va que vers la page d’autorisation', () => {
    expect(suiteConnexion('/connecter-ia?a=1&b=%20')).toBe('/connecter-ia?a=1&b=%20')
    for (const v of ['https://pirate.fr', '//pirate.fr', '/dashboard', '/connecter-ia', '/connecter-ia/../x?', '/connecter-ia?a\\b', null]) expect(suiteConnexion(v)).toBeNull()
  })
  it('Muse et les gestes « terrain » : ouverts à tous sauf la démo', () => {
    for (const s of ['autonettoyage', 'un-autre-laveur']) expect(serviceOuvert('muse', s)).toBe(true)
    for (const s of [SLUG_DEMO, '', null]) expect(serviceOuvert('muse', s)).toBe(false)
    expect(['autonettoyage', 'autonett-test', 'un-autre-laveur', null].map(terrainOuvert)).toEqual([true, true, true, false])
    // Un assistant relié avant l'ouverture l'a été sur la promesse « sans l'adresse » : il garde ce qu'il avait.
    expect(terrainPourConnexion('un-autre-laveur', '2026-12-31T10:00:00.000Z')).toBe(false)
    expect(terrainPourConnexion('un-autre-laveur', TERRAIN_POUR_LES_BRANCHEMENTS_DES)).toBe(true)
    expect(terrainPourConnexion('un-autre-laveur', null)).toBe(false)
    expect(terrainPourConnexion('autonettoyage', '2026-12-27T10:00:00.000Z')).toBe(true)
    expect(servicesProposes('autonettoyage')).toEqual(['muse', 'claude', 'chatgpt'])
    expect(servicesProposes(null)).toEqual(SERVICES_IA)
    expect(serviceOuvert('claude', 'un-autre-laveur')).toBe(true)
  })
  it('ouvert aux comptes d’essai, ou à tous, à partir du Starter ; jamais sur la démo', () => {
    for (const s of ['autonettoyage', 'kookii-clean-test']) expect(iaOuverte(s)).toBe(true)
    expect(iaOuverte('un-autre-laveur')).toBe(IA_OUVERTE_A_TOUS)
    for (const s of [SLUG_DEMO, '', null]) expect(iaOuverte(s)).toBe(false)
    const w = { slug: 'autonettoyage', subscription_status: 'active' }
    for (const plan of ['starter', 'pro', 'business']) expect(iaPermise({ ...w, plan })).toBe(true)
    expect(iaPermise({ ...w, plan: 'decouverte' })).toBe(false)
    expect(iaPermise({ ...w, plan: 'pro', slug: SLUG_DEMO })).toBe(false)
    expect(iaPermise(null)).toBe(false)
  })
})

describe('protocole MCP', () => {
  const serveur: Serveur = { nom: 'W', version: '1', consignes: 'c', outils: [], appeler: async n => (n === 'bon' ? { content: [{ type: 'text', text: 'ok' }] } : null) }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const dire = async (m: unknown): Promise<{ statut: number; corps: any }> => traiterMessage(m, serveur)
  const moderne = (v: string) => ({ _meta: { 'io.modelcontextprotocol/protocolVersion': v } })
  it('parle la version de 2025', async () => {
    expect((await dire({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } })).corps.result.protocolVersion).toBe('2025-06-18')
    expect((await dire({ jsonrpc: '2.0', id: 0, method: 'initialize', params: { protocolVersion: '1999' } })).corps.result.protocolVersion).toBe('2025-11-25')
    expect(await dire({ jsonrpc: '2.0', method: 'notifications/initialized' })).toEqual({ statut: 202, corps: null })
    expect((await dire({ jsonrpc: '2.0', id: 'a', method: 'ping' })).corps).toEqual({ jsonrpc: '2.0', id: 'a', result: {} })
    expect((await dire({ jsonrpc: '2.0', id: 2, method: 'tools/list' })).corps.result).toEqual({ tools: [] })
  })
  it('parle la version de 2026', async () => {
    const d = (await dire({ jsonrpc: '2.0', id: 1, method: 'server/discover', params: moderne('2026-07-28') })).corps.result
    expect(d).toMatchObject({ resultType: 'complete', supportedVersions: ['2026-07-28'], cacheScope: 'private' })
    expect((await dire({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'bon', ...moderne('2026-07-28') } })).corps.result.resultType).toBe('complete')
    expect(await dire({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: moderne('2030-01-01') })).toMatchObject({ statut: 400, corps: { error: { code: -32022 } } })
  })
  it('répond proprement aux demandes inconnues ou malformées', async () => {
    expect((await dire({ jsonrpc: '2.0', id: 1, method: 'x' })).corps.error.code).toBe(-32601)
    expect((await dire({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'mauvais' } })).corps.error.code).toBe(-32602)
    expect((await dire({ jsonrpc: '2.0', id: 1, method: 'tools/call' })).corps.error.code).toBe(-32602)
    for (const m of [null, [], 'x', { id: 1 }, { jsonrpc: '2.0', id: null, method: 'ping' }]) expect((await dire(m)).statut).toBe(400)
  })
})
