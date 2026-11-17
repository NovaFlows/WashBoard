import { describe, it, expect, vi, beforeEach } from 'vitest'

// Ce que verrouille ce test : seul un compte entreprise AVEC le multi-laveurs (Business) passe ; un employé
// (aucune fiche `washers`), un compte d'une autre offre ou une session absente sont refusés.

let utilisateur: { id: string } | null = { id: 'u1' }
let fiche: { data: unknown; error: unknown } = { data: { id: 'w1', plan: 'business', grandfathered: false }, error: null }

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: utilisateur } }) },
    from: () => ({ select: () => ({ eq: () => ({ single: async () => fiche }) }) }),
  }),
}))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ marqueur: 'admin' }) }))

import { requireManager } from './requireManager'

beforeEach(() => {
  utilisateur = { id: 'u1' }
  fiche = { data: { id: 'w1', plan: 'business', grandfathered: false }, error: null }
})

describe('requireManager', () => {
  it('laisse passer une entreprise Business, avec son washer_id', async () => {
    const r = await requireManager()
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.ctx.washerId).toBe('w1')
  })

  it('refuse une session absente (401)', async () => {
    utilisateur = null
    const r = await requireManager()
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.response.status).toBe(401)
  })

  it('refuse un employé : pas de fiche laveur (404)', async () => {
    fiche = { data: null, error: { code: 'PGRST116' } }
    const r = await requireManager()
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.response.status).toBe(404)
  })

  it('exigerOffre:false : une entreprise repassée en Pro peut encore désactiver ses employés', async () => {
    fiche = { data: { id: 'w1', plan: 'pro', grandfathered: false }, error: null }
    const r = await requireManager({ exigerOffre: false })
    expect(r.ok).toBe(true)
  })

  it('exigerOffre:false n’ouvre rien à un employé (pas de fiche) ni à une session absente', async () => {
    fiche = { data: null, error: { code: 'PGRST116' } }
    const r = await requireManager({ exigerOffre: false })
    expect(r.ok).toBe(false)
    utilisateur = null
    expect((await requireManager({ exigerOffre: false })).ok).toBe(false)
  })

  it('refuse un compte historique (grandfathered) resté en Pro : le statut n’ouvre pas les comptes employés (403)', async () => {
    fiche = { data: { id: 'w1', plan: 'pro', grandfathered: true }, error: null }
    const r = await requireManager()
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.response.status).toBe(403)
  })

  it('laisse passer un compte historique réellement en Business', async () => {
    fiche = { data: { id: 'w1', plan: 'business', grandfathered: true }, error: null }
    expect((await requireManager()).ok).toBe(true)
  })

  it.each(['decouverte', 'starter', 'pro'])('refuse l’offre %s (403)', async plan => {
    fiche = { data: { id: 'w1', plan, grandfathered: false }, error: null }
    const r = await requireManager()
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.response.status).toBe(403)
  })
})
