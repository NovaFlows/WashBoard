import { describe, it, expect, vi, beforeEach } from 'vitest'

const ID = '0b7d3c2e-4f1a-4c8e-9d2b-7a6f5e4d3c2b'

const etat = vi.hoisted(() => ({
  user: { id: 'equipe-1' } as { id: string } | null,
  equipe: true,
  laveur: { id: '0b7d3c2e-4f1a-4c8e-9d2b-7a6f5e4d3c2b' } as Record<string, unknown> | null,
  appareils: 1,
  questions: [] as Record<string, unknown>[],
  messages: [] as Record<string, unknown>[],
  notifier: vi.fn(),
}))

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: etat.user } }) } }),
}))
vi.mock('@/lib/supportAccess', () => ({ isSupportMember: () => etat.equipe }))
vi.mock('@/lib/push', () => ({ notifierLaveur: etat.notifier }))
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      const b: Record<string, unknown> = {}
      Object.assign(b, {
        select: () => (table === 'push_subscriptions' ? { eq: async () => ({ count: etat.appareils, error: null }) } : b),
        eq: () => b,
        maybeSingle: async () => ({ data: etat.laveur, error: null }),
        insert: async (v: Record<string, unknown>) => {
          if (table === 'support_questions') etat.questions.push(v)
          if (table === 'support_messages') etat.messages.push(v)
          return { error: null }
        },
      })
      return b
    },
  }),
}))

const { POST } = await import('./route')

function appeler(corps: unknown) {
  return POST(new Request('https://x/api', { method: 'POST', body: JSON.stringify(corps) }) as never, { params: Promise.resolve({ id: ID }) })
}

beforeEach(() => {
  etat.user = { id: 'equipe-1' }
  etat.equipe = true
  etat.laveur = { id: ID }
  etat.appareils = 1
  etat.questions = []
  etat.messages = []
  etat.notifier.mockReset()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.spyOn(console, 'info').mockImplementation(() => {})
  vi.spyOn(console, 'log').mockImplementation(() => {})
})

describe('POST /api/support/laveurs/[id]/message', () => {
  it('refuse hors équipe, sans rien écrire ni notifier', async () => {
    etat.equipe = false
    expect((await appeler({ text: 'Bonjour' })).status).toBe(401)
    expect(etat.questions).toHaveLength(0)
    expect(etat.notifier).not.toHaveBeenCalled()
  })

  it('refuse un message vide', async () => {
    expect((await appeler({ text: '   ' })).status).toBe(400)
    expect(etat.questions).toHaveLength(0)
  })

  it('refuse quand le laveur n’a aucun appareil notifié', async () => {
    etat.appareils = 0
    const res = await appeler({ text: 'Bonjour' })
    expect(res.status).toBe(409)
    expect(etat.questions).toHaveLength(0)
    expect(etat.notifier).not.toHaveBeenCalled()
  })

  it('ouvre un fil dont le premier message est de l’équipe, puis notifie', async () => {
    const res = await appeler({ text: 'Bonjour, besoin d’aide ?' })
    expect(res.status).toBe(200)
    expect(etat.questions).toHaveLength(1)
    expect(etat.questions[0]).toMatchObject({ washer_id: ID, is_read_by_washer: false, is_read_by_team: true })
    expect(etat.messages[0]).toMatchObject({ author_type: 'team', created_by: 'equipe-1', body: 'Bonjour, besoin d’aide ?' })
    expect(etat.notifier).toHaveBeenCalledWith(ID, expect.objectContaining({ url: expect.stringContaining('/dashboard/assistance?fil=') }))
  })
})
