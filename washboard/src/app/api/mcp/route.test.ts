import { beforeEach, describe, expect, it, vi } from 'vitest'

// La « prise » MCP : un assistant relié AVANT l'ouverture des gestes « terrain » (2027-01-02) l'a été sur la
// promesse « sans l'adresse » et garde exactement ce qu'il avait ; un branchement fait après les reçoit.

const porteur = vi.hoisted(() => ({ courant: null as Record<string, unknown> | null }))
vi.mock('@/lib/ia/connexions', () => ({ porteurDuJeton: vi.fn(async () => porteur.courant) }))
vi.mock('@/lib/ia/equipeServeur', () => ({ lireEquipe: vi.fn(async () => []) }))
vi.mock('@/lib/telephoneAVerifier', () => ({ telephoneAVerifier: () => false }))
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: () => {
      const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: { id: 'w1', user_id: 'u1', slug: 'un-laveur', name: 'Test', plan: 'pro', subscription_status: 'active', account_status: 'active' }, error: null }) }
      return q
    },
  }),
}))

import { POST } from './route'

async function outils(creeLe: string): Promise<string[]> {
  porteur.courant = { id: `c-${creeLe}`, washer_id: 'w1', user_id: 'u1', service: 'claude', peut_modifier: true, cree_le: creeLe }
  const res = await POST(new Request('https://washboard.fr/api/mcp', {
    method: 'POST',
    headers: { authorization: 'Bearer wba_test', 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
  }))
  expect(res.status).toBe(200)
  return ((await res.json()).result.tools as { name: string }[]).map(o => o.name)
}

describe('/api/mcp : gestes « terrain » selon la date du branchement', () => {
  beforeEach(() => { porteur.courant = null })

  it('relié avant l’ouverture : ni terminer un rendez-vous, ni les contrats', async () => {
    const noms = await outils('2026-12-31T10:00:00.000Z')
    expect(noms).toContain('voir_planning')
    expect(noms).not.toContain('terminer_rendez_vous')
  })

  it('relié après l’ouverture : les gestes de la journée sont là', async () => {
    const noms = await outils('2027-01-03T10:00:00.000Z')
    expect(noms).toContain('terminer_rendez_vous')
  })

  it('sans jeton valable : refusé', async () => {
    const res = await POST(new Request('https://washboard.fr/api/mcp', { method: 'POST', body: '{}' }))
    expect(res.status).toBe(401)
  })
})
