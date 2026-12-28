import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EQUIPE_DE_DEPART } from '@/lib/ia/equipe'
import { MAX_OCTETS, coutDictee, formatAudio, formulaireDictee } from '@/lib/ia/dictee'
import { fauxAdmin } from '@/lib/ia/fauxAdmin.test-aide'
import { budgetDuJour, jourUsage } from '@/lib/ia/usage'

// Un message parlé devient du texte. Ce qui compte : limite du jour respectée, rien de gardé, et une demande qu'OpenAI accepte.
const etat = vi.hoisted(() => ({ tables: {} as Record<string, Record<string, unknown>[]>, pannes: [] as string[], connecte: true, id: 'w1', journal: [] as unknown[] }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => fauxAdmin(etat.tables, etat.pannes) }))
vi.mock('@/lib/i18n/serveur', () => ({ getLangue: async () => 'en' }))
vi.mock('@/lib/logger', () => { const n = (...a: unknown[]) => { etat.journal.push(a) }; return { logger: { info: n, warn: n, error: n } } })
vi.mock('@/lib/requireWasher', async () => {
  const { NextResponse } = await import('next/server')
  return { requireWasher: async () => (etat.connecte ? { ok: true, ctx: { washerId: etat.id } } : { ok: false, response: NextResponse.json({}, { status: 401 }) }) }
})
const { POST } = await import('./route')
const openai = vi.fn()
const parler = async (octets = 4000, type: string | null = 'audio/webm;codecs=opus') => {
  const r = await POST(new Request('https://www.washboard.fr/x', { method: 'POST', headers: type ? { 'Content-Type': type } : {}, body: new Uint8Array(octets) }) as never)
  return { statut: r.status, j: await r.json() }
}
const depense = () => etat.tables.usage_equipe_ia?.[0]?.montant
let n = 0
beforeEach(() => {
  Object.assign(etat, { pannes: [], connecte: true, id: `w${++n}`, journal: [] })
  etat.tables = { washers: [{ id: etat.id, slug: 'autonettoyage', plan: 'pro', subscription_status: 'active' }] }
  vi.stubEnv('OPENAI_API_KEY', 'cle-de-test'); vi.stubGlobal('fetch', openai)
  openai.mockReset().mockImplementation(async () => Response.json({ text: ' Bloque samedi. ', usage: { type: 'duration', seconds: 20 } }))
})
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals() })

describe('POST /api/ia/dictee', () => {
  it('rend le texte, compte la durée, et ne journalise pas ce qui a été dit', async () => {
    expect(await parler()).toEqual({ statut: 200, j: { texte: 'Bloque samedi.', usage: { pourcent: 1, plusHaut: false } } })
    expect(depense()).toBe(1500)
    expect(JSON.stringify(etat.journal)).not.toContain('samedi')
    const [url, o] = openai.mock.calls[0] as [string, { headers: Record<string, string>; body: FormData }]
    expect([url, o.headers.Authorization]).toEqual(['https://api.openai.com/v1/audio/transcriptions', 'Bearer cle-de-test'])
    expect([o.body.get('model'), o.body.getAll('languages[]'), (o.body.get('file') as File).name]).toEqual(['gpt-transcribe', ['en', 'fr'], 'message.webm'])
    expect(o.body.getAll('keywords[]')).toContain('Léa')
    expect(o.body.has('language')).toBe(false)
  })
  it('un morceau suivant part avec ce qui a été dit avant', async () => {
    const avec = async (v: string) => { await POST(new Request('https://x.fr', { method: 'POST', headers: { 'Content-Type': 'audio/mp4', 'X-Avant': v }, body: 'x' }) as never); return (openai.mock.calls.at(-1)![1] as { body: FormData }).body.get('prompt') }
    expect(await avec(encodeURIComponent('Samedi, à Orléans'))).toBe('Samedi, à Orléans')
    expect(await avec('%E0%A4%A')).toBeNull()
  })
  it('silence : un texte vide, pas une erreur', async () => {
    openai.mockImplementation(async () => Response.json({ usage: {} }))
    expect((await parler()).j.texte).toBe('')
  })
  it('limite du jour atteinte : OpenAI n’est pas appelé', async () => {
    const jour = jourUsage(Date.now(), 'Europe/Paris')
    etat.tables.usage_equipe_ia = [{ washer_id: etat.id, jour, montant: budgetDuJour('pro', jour) }]
    const { statut, j } = await parler()
    expect([statut, j.usage.pourcent]).toEqual([429, 100])
    expect(openai).not.toHaveBeenCalled()
  })
  it('refuse ce qui n’est pas un court enregistrement', async () => {
    expect([(await parler(10, 'text/html')).statut, (await parler(10, null)).statut, (await parler(0)).statut, (await parler(MAX_OCTETS + 1)).statut]).toEqual([400, 400, 400, 413])
    const annonce = new Request('https://x.fr', { method: 'POST', headers: { 'Content-Type': 'audio/mp4', 'Content-Length': '9000000' }, body: 'x' })
    expect((await POST(annonce as never)).status).toBe(413)
    expect(openai).not.toHaveBeenCalled()
  })
  it('fermé sans connexion, en Découverte, compte suspendu, fiche illisible, sans clé', async () => {
    etat.connecte = false; expect((await parler()).statut).toBe(401)
    etat.connecte = true; etat.tables.washers[0].plan = 'decouverte'; expect((await parler()).statut).toBe(403)
    Object.assign(etat.tables.washers[0], { plan: 'pro', account_status: 'suspended' }); expect((await parler()).statut).toBe(403)
    etat.tables.washers[0].account_status = 'active'; etat.pannes = ['washers']; expect((await parler()).statut).toBe(500)
    etat.pannes = []; vi.stubEnv('OPENAI_API_KEY', ''); expect((await parler()).statut).toBe(503)
  })
  it('OpenAI refuse ou ne répond pas : un message clair, la raison dans le journal, rien de compté', async () => {
    openai.mockImplementation(async () => Response.json({ error: { code: 'insufficient_quota' } }, { status: 429 }))
    expect((await parler()).statut).toBe(502)
    expect(JSON.stringify(etat.journal)).toContain('insufficient_quota')
    openai.mockImplementation(async () => new Response('panne', { status: 500 })); expect((await parler()).statut).toBe(502)
    openai.mockRejectedValue(new Error('délai')); expect((await parler()).statut).toBe(502)
    expect(depense()).toBeUndefined()
  })
  it('trop de messages d’un coup', async () => {
    let dernier = 0
    for (let i = 0; i < 201; i++) dernier = (await parler()).statut
    expect(dernier).toBe(429)
  })
})
describe('la demande à OpenAI', () => {
  it('formats des navigateurs, et rien d’autre', () => {
    expect([formatAudio('audio/mp4')?.nom, formatAudio('audio/ogg;codecs=opus')?.nom, formatAudio('toString'), formatAudio(null)]).toEqual(['message.mp4', 'message.ogg', null, null])
  })
  it('un prénom qui ferait refuser la demande est laissé de côté, le français n’est pas demandé deux fois', () => {
    const f = formulaireDictee(new ArrayBuffer(1), { type: 'audio/mp4', nom: 'message.mp4' }, 'fr', [{ ...EQUIPE_DE_DEPART[0], prenom: 'a\nb' }])
    expect([f.getAll('keywords[]'), f.getAll('languages[]')]).toEqual([['WashBoard'], ['fr']])
  })
  it('sans durée, estime d’après la taille, avec un plafond', () => {
    expect([coutDictee(10, 1), coutDictee(undefined, 40_000), coutDictee('x', 9e9), coutDictee(0, 1)]).toEqual([750, 1500, 9750, 75])
  })
})
