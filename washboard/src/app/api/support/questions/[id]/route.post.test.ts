import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// POST /api/support/questions/[id] — réponse du laveur dans son fil : plafond de réponses
// compté en base, et une seule notification à l'équipe tant qu'elle n'a pas lu le fil
// (audit Claude Security, 2026-11-30, F14).

const etat = { recents: 0, luParEquipe: true as boolean | null, inserts: 0 }
const { notifierEquipe } = vi.hoisted(() => ({ notifierEquipe: vi.fn(async () => {}) }))

function builder(table: string) {
  let compte = false
  const b: Record<string, unknown> = {}
  const self = () => b
  Object.assign(b, {
    select: (_c: string, opts?: { count?: string }) => { compte = !!opts?.count; return b },
    eq: self, order: self,
    gte: () => (compte ? Promise.resolve({ count: etat.recents, error: null }) : b),
    insert: async () => { etat.inserts++; return { error: null } },
    maybeSingle: async () => ({ data: { id: 'q1', is_read_by_team: etat.luParEquipe }, error: null }),
    single: async () => (table === 'washers'
      ? { data: { name: 'Kooki Clean' }, error: null }
      : { data: { id: 'q1', subject: 'Aide', status: 'open', support_messages: [] }, error: null }),
  })
  return b
}

const supabase = {
  from: (table: string) => builder(table),
  auth: { getUser: async () => ({ data: { user: { id: 'u1' } } }) },
}

vi.mock('@/lib/requireWasher', () => ({ requireWasher: async () => ({ ok: true, ctx: { supabase, washerId: 'w1' } }) }))
vi.mock('@/lib/push', () => ({ notifierEquipe }))
vi.mock('@/lib/supportMapping', () => ({ mapThreadRow: (r: unknown) => r }))

const { POST } = await import('./route')

async function repondre(text = 'Toujours bloqué') {
  const req = new Request('https://www.washboard.fr/api/support/questions/q1', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text }),
  }) as unknown as Parameters<typeof POST>[0]
  return POST(req, { params: Promise.resolve({ id: 'q1' }) })
}

beforeEach(() => {
  etat.recents = 0; etat.luParEquipe = true; etat.inserts = 0
  notifierEquipe.mockClear()
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => vi.restoreAllMocks())

describe('POST /api/support/questions/[id] (F14)', () => {
  it('enregistre la réponse et prévient l’équipe qui avait lu le fil', async () => {
    expect((await repondre()).status).toBe(200)
    expect(etat.inserts).toBe(1)
    expect(notifierEquipe).toHaveBeenCalledOnce()
  })

  it('ne renotifie pas l’équipe tant qu’elle n’a pas lu le fil', async () => {
    etat.luParEquipe = false
    expect((await repondre()).status).toBe(200)
    expect(notifierEquipe).not.toHaveBeenCalled()
  })

  it('refuse au-delà de 20 réponses en une heure, sans rien enregistrer', async () => {
    etat.recents = 20
    expect((await repondre()).status).toBe(429)
    expect(etat.inserts).toBe(0)
    expect(notifierEquipe).not.toHaveBeenCalled()
  })
})
