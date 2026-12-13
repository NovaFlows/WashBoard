import { describe, it, expect, vi, beforeEach } from 'vitest'

let washer: Record<string, unknown> | null
let code: Record<string, unknown> | null
let dejaUtilise: number

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      if (table === 'washers') return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: washer }) }) }) }
      if (table === 'codes_promo') return { select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: code, error: null }) }) }) }) }
      // bookings : usage du code avec ce numéro
      return { select: () => ({ eq: () => ({ eq: () => ({ eq: () => ({ neq: async () => ({ count: dejaUtilise, error: null }) }) }) }) }) }
    },
  }),
}))

import { POST } from './route'

const W = '11111111-1111-4111-8111-111111111111'
const S = '22222222-2222-4222-8222-222222222222'
let n = 0
const requete = (corps: unknown) => new Request('http://x/api/codes-promo/verifier', { method: 'POST', body: JSON.stringify(corps), headers: { 'x-forwarded-for': `10.1.0.${++n}` } })
const CORPS = { washer_id: W, code: 'kookii10', telephone: '06 12 34 56 78', service_id: S, prix: 60 }

describe('POST /api/codes-promo/verifier', () => {
  beforeEach(() => {
    washer = { id: W, slug: 'autonettoyage', phone: '0600000000', plan: 'pro', grandfathered: false, subscription_status: 'active' }
    code = { id: 'c1', code: 'KOOKII10', type_remise: 'pourcentage', valeur: 10, fin: '2099-01-01T00:00:00Z', service_ids: null, actif: true }
    dejaUtilise = 0
  })

  it('accepte un code valable et donne la remise', async () => {
    const r = await POST(requete(CORPS))
    expect(await r.json()).toMatchObject({ valide: true, code: 'KOOKII10', type_remise: 'pourcentage', valeur: 10, remise: 6 })
  })

  it('refuse un code inconnu', async () => {
    code = null
    expect(await (await POST(requete(CORPS))).json()).toMatchObject({ valide: false, raison: 'Ce code n’existe pas.' })
  })

  it('refuse un code déjà utilisé avec ce numéro', async () => {
    dejaUtilise = 1
    expect(await (await POST(requete(CORPS))).json()).toMatchObject({ valide: false })
  })

  it('n’applique aucun code chez un laveur sans l’offre Pro', async () => {
    washer = { ...washer, plan: 'starter' }
    expect(await (await POST(requete(CORPS))).json()).toMatchObject({ valide: false, raison: 'Ce code n’existe pas.' })
  })

  it('demande le téléphone d’abord', async () => {
    const r = await POST(requete({ ...CORPS, telephone: 'abc123' }))
    expect(await r.json()).toMatchObject({ valide: false, raison: 'Indiquez d’abord votre numéro de téléphone.' })
  })

  it('limite les essais par adresse IP', async () => {
    const ip = { 'x-forwarded-for': '10.9.9.9' }
    let derniere = 200
    for (let i = 0; i < 17; i++) derniere = (await POST(new Request('http://x/api/codes-promo/verifier', { method: 'POST', body: JSON.stringify(CORPS), headers: ip }))).status
    expect(derniere).toBe(429)
  })
})
