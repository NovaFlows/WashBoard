import { describe, it, expect, vi, beforeEach } from 'vitest'

const upsert = vi.fn()
let washer: Record<string, unknown> | null
let ignores: unknown[]

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      if (table === 'washers') return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: washer }) }) }) }
      if (table === 'services') return { select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { id: 's1' } }) }) }) }) }
      return {
        select: () => ({ eq: () => ({ eq: () => ({ or: () => ({ limit: async () => ({ data: ignores, error: null }) }) }) }) }),
        upsert: (...a: unknown[]) => { upsert(...a); return Promise.resolve({ error: null }) },
      }
    },
  }),
}))

import { POST } from './route'

const W = '11111111-1111-4111-8111-111111111111'
const S = '22222222-2222-4222-8222-222222222222'
const requete = (corps: unknown) => new Request('http://x/api/demandes-abandonnees', { method: 'POST', body: JSON.stringify(corps), headers: { 'x-forwarded-for': `10.0.0.${Math.floor(Math.random() * 250)}` } })

describe('POST /api/demandes-abandonnees', () => {
  beforeEach(() => { upsert.mockReset(); washer = { id: W, plan: 'pro', slug: 'autonettoyage', phone: '0600000000' }; ignores = [] })

  it('enregistre un brouillon avec un contact valide (offre Pro)', async () => {
    const r = await POST(requete({ washer_id: W, session_id: S, client_name: 'Marie', client_phone: '06 12 34 56 78', service_id: '33333333-3333-4333-8333-333333333333' }))
    expect(r.status).toBe(204)
    expect(upsert).toHaveBeenCalledTimes(1)
    expect(upsert.mock.calls[0][0]).toMatchObject({ washer_id: W, session_id: S, client_phone: '0612345678', client_name: 'Marie', service_id: 's1' })
  })

  it('ne stocke rien sans offre Pro', async () => {
    washer = { id: W, plan: 'starter', slug: 'autonettoyage', phone: '0600000000' }
    await POST(requete({ washer_id: W, session_id: S, client_phone: '0612345678' }))
    expect(upsert).not.toHaveBeenCalled()
  })

  it('ne stocke rien sans numéro ni e-mail valide', async () => {
    await POST(requete({ washer_id: W, session_id: S, client_name: 'Marie' }))
    expect(upsert).not.toHaveBeenCalled()
  })

  it('ne recrée pas un contact marqué « ne plus relancer »', async () => {
    ignores = [{ id: 'x' }]
    await POST(requete({ washer_id: W, session_id: S, client_phone: '0612345678' }))
    expect(upsert).not.toHaveBeenCalled()
  })

  it('répond 204 à un corps invalide, sans rien stocker', async () => {
    const r = await POST(requete({ washer_id: 'pas-un-uuid' }))
    expect(r.status).toBe(204)
    expect(upsert).not.toHaveBeenCalled()
  })
})

describe('ouverte à tout le Pro (depuis le 2026-12-09)', () => {
  it('stocke la demande chez n’importe quel laveur Pro, quel que soit son slug', async () => {
    upsert.mockReset()
    washer = { id: W, plan: 'pro', slug: 'autre-laveur', phone: '0600000000' }
    await POST(requete({ washer_id: W, session_id: S, client_phone: '0612345678' }))
    expect(upsert).toHaveBeenCalledTimes(1)
  })
})
