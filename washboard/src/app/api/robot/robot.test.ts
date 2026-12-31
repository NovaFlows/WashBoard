import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fauxAdmin } from '@/lib/ia/fauxAdmin.test-aide'

const A = '11111111-1111-4111-8111-111111111111', B = '22222222-2222-4222-8222-222222222222'
const etat = vi.hoisted(() => ({ tables: {} as Record<string, Record<string, unknown>[]>, support: false, moteur: 0, remplace: undefined as string | undefined, alertes: [] as unknown[][] }))
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => (etat.support ? { value: 'x' } : undefined) }) }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => fauxAdmin(etat.tables) }))
vi.mock('@/lib/requireWasher', () => ({ requireWasher: async () => ({ ok: true, ctx: { washerId: 'w1' } }) }))
vi.mock('@/lib/push', () => ({ notifierLaveur: async (...a: unknown[]) => { etat.alertes.push(a) } }))
vi.mock('@/lib/robot/moteur', () => ({ repondreAuClient: async ({ transmettre }: { transmettre: (q: string, remplace?: string) => Promise<void> }) => { etat.moteur++; await transmettre('Le plafonnier ?', etat.remplace); return { texte: 'Je transmets.', transmis: 'Le plafonnier ?', cout: 1, etapes: 1 } } }))
const { PUT } = await import('./route')
const questions = await import('./questions/route')
const { POST: essayer } = await import('./essai/route')
const req = (corps?: unknown, suite = '') => new Request(`https://www.washboard.fr/x${suite}`, { method: 'POST', body: corps ? JSON.stringify(corps) : undefined })
const TOURS = { tours: [{ de: 'client', texte: 'Le plafonnier ?' }] }

beforeEach(() => {
  Object.assign(etat, { support: false, moteur: 0, remplace: undefined, alertes: [] })
  etat.tables = {
    washers: [{ id: 'w1', slug: 'autonettoyage', name: 'T', plan: 'pro', subscription_status: 'active' }], services: [], service_categories: [], availabilities: [], promotions: [],
    robot_reglages: [{ washer_id: 'w1', actif: true }],
    robot_questions: [{ id: A, washer_id: 'w1', question: 'Le plafonnier ?', reponse: null, reglee_le: null }, { id: B, washer_id: 'voisin', question: 'Secret', reponse: null, reglee_le: null }],
  }
  process.env.ANTHROPIC_API_KEY = 'cle-de-test'
})

describe('/api/robot', () => {
  it('répond, garde la question et prévient le laveur', async () => {
    const r = await essayer(req(TOURS))
    expect([r.status, await r.json()]).toEqual([200, { texte: 'Je transmets.', transmis: 'Le plafonnier ?' }])
    expect(etat.tables.robot_questions.at(-1)).toMatchObject({ washer_id: 'w1', question: 'Le plafonnier ?', essai: true })
    expect(etat.alertes[0][0]).toBe('w1')
  })
  it('une demande complétée remplace celle qui attend, jamais celle d’un voisin', async () => {
    etat.tables.robot_questions[0].question = 'Plafonnier'; etat.tables.robot_questions[1].question = 'Plafonnier'; etat.remplace = 'Plafonnier'
    await essayer(req(TOURS))
    expect(etat.tables.robot_questions.map(q => q.question)).toEqual(['Le plafonnier ?', 'Plafonnier'])
  })
  it('revient vers le client, seulement pour une question de cette conversation', async () => {
    const tours = [TOURS.tours[0], { de: 'robot', texte: 'Je transmets.', transmis: 'Le plafonnier ?' }]
    expect((await essayer(req({ tours, reprise: { question: 'Le plafonnier ?', reponse: 'Oui' } }))).status).toBe(200)
    expect((await essayer(req({ tours, reprise: { question: 'Autre ?', reponse: 'Oui' } }))).status).toBe(400)
    expect((await essayer(req({ tours }))).status).toBe(400)
  })
  it('se tait quand il est éteint, ou quand le laveur a pris la main', async () => {
    expect(await (await essayer(req({ tours: [TOURS.tours[0], { de: 'laveur', texte: 'Oui' }, TOURS.tours[0]] }))).json()).toEqual({ silence: true })
    etat.tables.robot_reglages[0].actif = false
    expect(await (await essayer(req(TOURS))).json()).toEqual({ silence: true })
    expect(etat.moteur).toBe(0)
  })
  it('reste fermé aux autres comptes et pendant un dépannage', async () => {
    etat.support = true
    expect((await essayer(req(TOURS))).status).toBe(403)
    etat.support = false; etat.tables.washers[0].slug = 'kookii-clean'
    expect((await essayer(req(TOURS))).status).toBe(403)
    expect((await PUT(req({ actif: true }))).status).toBe(403)
  })
  it('retient la réponse du laveur, sans toucher aux questions d’un autre', async () => {
    expect((await questions.PATCH(req({ id: A, question: 'Plafonnier', reponse: 'Oui' }))).status).toBe(200)
    expect(etat.tables.robot_questions[0]).toMatchObject({ question: 'Plafonnier', reponse: 'Oui' })
    expect((await questions.PATCH(req({ id: B, reponse: 'Oui' }))).status).toBe(404)
    await questions.DELETE(req(undefined, `?id=${B}`))
    expect(etat.tables.robot_questions.find(q => q.id === B)).toMatchObject({ reponse: null })
  })
  it('refuse une réponse vide ou trop longue', async () => {
    expect((await questions.POST(req({ question: 'a', reponse: ' ' }))).status).toBe(400)
    expect((await questions.POST(req({ question: 'a', reponse: 'x'.repeat(601) }))).status).toBe(400)
  })
})
