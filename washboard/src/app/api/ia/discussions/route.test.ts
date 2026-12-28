import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fauxAdmin } from '@/lib/ia/fauxAdmin.test-aide'
import { SLUG_DEMO } from '@/lib/slugDemo'

// Les discussions de « Mon équipe » retrouvées d'un appareil à l'autre. Ce qui compte : chacun les siennes, 30 jours, et jamais deux fois la même validation.
const etat = vi.hoisted(() => ({ tables: {} as Record<string, Record<string, unknown>[]>, pannes: [] as string[], connecte: true, support: false, id: 'w1' }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => fauxAdmin(etat.tables, etat.pannes) }))
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => (etat.support ? { value: 'x' } : undefined) }) }))
vi.mock('@/lib/requireWasher', async () => {
  const { NextResponse } = await import('next/server')
  return { requireWasher: async () => (etat.connecte ? { ok: true, ctx: { washerId: etat.id } } : { ok: false, response: NextResponse.json({}, { status: 401 }) }) }
})
const { DELETE, GET, POST } = await import('./route')
const { lireDiscussions, garderMessages, prendreProposition, purgerDiscussions } = await import('@/lib/ia/discussionsServeur')

const T = 'discussions_equipe', JOUR = 86_400_000
const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const requete = (method: string, corps: unknown) => new Request('https://www.washboard.fr/x', { method, body: JSON.stringify(corps) }) as never
const garder = async (corps: unknown) => (await POST(requete('POST', corps))).status
const msg = (n: number, plus: object = {}) => ({ id: ID(n), le: Date.now() + n, de: 'moi', texte: `m${n}`, ...plus })
const action = { outil: 'bloquer_un_moment', titre: 'Bloquer', resume: 'Samedi.', args: { du: '2099-01-02' } }
const admin = () => fauxAdmin(etat.tables, etat.pannes)
const ligne = (n: number) => etat.tables[T].find(l => l.id === ID(n) && l.washer_id === etat.id)
let n = 0

beforeEach(() => {
  Object.assign(etat, { pannes: [], connecte: true, support: false, id: `w${++n}` })
  etat.tables = { washers: [{ id: etat.id, slug: 'autonettoyage', plan: 'pro', subscription_status: 'active' }], [T]: [] }
})

describe('discussions de « Mon équipe »', () => {
  it('ce qui est écrit sur un appareil se relit sur l’autre, pour ce laveur seulement', async () => {
    etat.tables[T].push({ washer_id: 'voisin', id: ID(9), agent: 'secretaire', cree_le: new Date().toISOString(), contenu: { de: 'moi', texte: 'chez le voisin' } })
    expect(await garder({ agent: 'secretaire', messages: [msg(1), msg(2, { de: 'collegue', etat: 'attente', actions: [action] })] })).toBe(200)
    const r = await GET(), { fils } = await r.json()
    expect(r.headers.get('cache-control')).toContain('no-store')
    expect(Object.keys(fils)).toEqual(['secretaire'])
    expect(fils.secretaire).toHaveLength(2)
    expect(fils.secretaire.find((m: { id: string }) => m.id === ID(2))).toMatchObject({ de: 'collegue', texte: 'm2', etat: 'attente', actions: [action] })
    expect(JSON.stringify(fils)).not.toContain('voisin')
  })
  it('un identifiant déjà pris par un voisin ne touche pas son message', async () => {
    etat.tables[T].push({ washer_id: 'voisin', id: ID(1), agent: 'prix', contenu: { de: 'moi', texte: 'à lui' } })
    await garder({ agent: 'prix', messages: [msg(1)] })
    expect(etat.tables[T].find(l => l.washer_id === 'voisin')!.contenu).toEqual({ de: 'moi', texte: 'à lui' })
    await DELETE(requete('DELETE', { agent: 'prix' }))
    expect(etat.tables[T].map(l => l.washer_id)).toEqual(['voisin'])
  })
  it('la discussion de toute l’équipe garde qui a répondu', async () => {
    expect(await garder({ agent: 'equipe', messages: [msg(1, { de: 'collegue', qui: 'chiffres' })] })).toBe(200)
    expect((await (await GET()).json()).fils.equipe[0].qui).toBe('chiffres')
    expect(await garder({ agent: 'equipe', messages: [msg(1, { qui: 'pirate' })] })).toBe(400)
  })
  it('la corbeille n’efface que ce collègue', async () => {
    await garder({ agent: 'prix', messages: [msg(1)] }); await garder({ agent: 'page', messages: [msg(2)] })
    expect((await DELETE(requete('DELETE', { agent: 'prix' }))).status).toBe(200)
    expect(Object.keys((await lireDiscussions(admin(), etat.id))!)).toEqual(['page'])
  })
  it('une proposition ne se valide qu’une fois, et un appareil en retard ne la rouvre pas', async () => {
    await garder({ agent: 'prix', messages: [msg(1, { de: 'collegue', etat: 'attente', actions: [action] })] })
    expect(await prendreProposition(admin(), 'voisin', ID(1))).toBe(true) // inconnue chez lui : rien à bloquer
    expect(ligne(1)!.etat).toBe('attente')
    expect(await prendreProposition(admin(), etat.id, ID(1))).toBe(true)
    expect(await prendreProposition(admin(), etat.id, ID(1))).toBe(false)
    await garder({ agent: 'prix', messages: [msg(1, { de: 'collegue', etat: 'remplacee', actions: [action] })] })
    expect(ligne(1)!.etat).toBe('validee')
    await garder({ agent: 'prix', messages: [msg(1, { de: 'collegue', etat: 'validee', actions: [action], faites: [{ titre: 'Bloquer', ok: true }] })] })
    expect(ligne(1)!.contenu).toMatchObject({ faites: [{ ok: true }] })
  })
  it('30 jours : plus montré, puis effacé ; une date folle ne contourne rien', async () => {
    const t = Date.now()
    await garderMessages(admin(), etat.id, 'prix', [msg(1, { le: t - 29 * JOUR }), msg(2, { le: t + 900 * JOUR }), msg(3, { le: t - 400 * JOUR })] as never, t)
    expect(Date.parse(String(ligne(1)!.cree_le))).toBe(t - 29 * JOUR)
    for (const i of [2, 3]) expect(Date.parse(String(ligne(i)!.cree_le))).toBe(t)
    expect((await lireDiscussions(admin(), etat.id, t + 2 * JOUR))!.prix).toHaveLength(2)
    await purgerDiscussions(admin(), t + 2 * JOUR)
    expect(etat.tables[T]).toHaveLength(2)
  })
  it('refuse ce qui n’a pas la bonne forme', async () => {
    const mauvais = [null, { agent: 'prix' }, { agent: 'toString', messages: [msg(1)] }, { agent: 'prix', messages: [] }, { agent: 'prix', messages: [{ ...msg(1), id: 'x' }] },
      { agent: 'prix', messages: [msg(1, { de: 'pirate' })] }, { agent: 'prix', messages: [msg(1, { etat: 'envoi' })] }, { agent: 'prix', messages: [msg(1, { texte: 'x'.repeat(20_001) })] },
      { agent: 'prix', messages: [msg(1, { actions: [{ ...action, args: { a: 'x'.repeat(41_000) } }] })] }]
    for (const c of mauvais) expect(await garder(c), JSON.stringify(c)?.slice(0, 80)).toBe(400)
    expect((await DELETE(requete('DELETE', { agent: 'x' }))).status).toBe(400)
    expect(etat.tables[T]).toEqual([])
  })
  it('fermées sans connexion, au dépannage, à la démo, en Découverte', async () => {
    const tous = async () => [(await GET()).status, await garder({ agent: 'prix', messages: [msg(1)] }), (await DELETE(requete('DELETE', { agent: 'prix' }))).status]
    etat.connecte = false; expect(await tous()).toEqual([401, 401, 401])
    Object.assign(etat, { connecte: true, support: true }); expect(await tous()).toEqual([403, 403, 403])
    etat.support = false; etat.tables.washers[0].slug = SLUG_DEMO; expect(await tous()).toEqual([403, 403, 403])
    Object.assign(etat.tables.washers[0], { slug: 'autonettoyage', plan: 'decouverte' }); expect(await tous()).toEqual([403, 403, 403])
    etat.tables.washers[0].plan = 'pro'; etat.pannes = ['washers']; expect(await tous()).toEqual([500, 500, 500])
  })
  it('table en panne : l’écran le sait et garde tout sur l’appareil, « Valider » marche quand même', async () => {
    etat.pannes = [T]
    expect((await GET()).status).toBe(503)
    expect(await garder({ agent: 'prix', messages: [msg(1)] })).toBe(500)
    expect((await DELETE(requete('DELETE', { agent: 'prix' }))).status).toBe(500)
    expect(await prendreProposition(admin(), etat.id, ID(1))).toBe(true)
    await expect(purgerDiscussions(admin())).resolves.toBeUndefined()
  })
  it('trop d’enregistrements d’un coup : ralenti', async () => {
    let dernier = 0
    for (let i = 0; i < 201; i++) dernier = await garder({ agent: 'prix', messages: [msg(1)] })
    expect(dernier).toBe(429)
  })
})
