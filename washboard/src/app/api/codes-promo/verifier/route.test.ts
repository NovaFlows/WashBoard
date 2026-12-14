import { describe, it, expect, vi, beforeEach } from 'vitest'

let washer: Record<string, unknown> | null
let code: Record<string, unknown> | null
let dejaUtilise: number
/** Le numéro avec lequel la route a cherché les usages du code (`client_phone`). */
let telephoneCherche: string | null

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      if (table === 'washers') return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: washer }) }) }) }
      if (table === 'codes_promo') return { select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: code, error: null }) }) }) }) }
      // bookings : usage du code avec ce numéro
      return { select: () => ({ eq: () => ({ eq: () => ({ eq: (_col: string, valeur: string) => { telephoneCherche = valeur; return { neq: async () => ({ count: dejaUtilise, error: null }) } } }) }) }) }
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
    telephoneCherche = null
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

  // Le client envoie un numéro déjà sans ambiguïté (champ indicatif + numéro) : la route le lit sans indice
  // de pays. Avant, un 06… français chez un laveur belge, suisse ou allemand devenait +32612…, +41612…, +49612….
  describe('lecture du numéro du client, quel que soit le pays du laveur', () => {
    const laveurs: [string, string][] = [['France', '0612345678'], ['Belgique', '+32470123456'], ['Suisse', '+41791234567'], ['Allemagne', '+4917612345678'], ['Polynésie', '+68987123456']]
    const clients: [string, string, string][] = [
      ['français', '06 12 34 56 78', '0612345678'],
      ['français en +33', '+33 6 12 34 56 78', '0612345678'],
      ['guyanais', '0694 12 34 56', '0694123456'],
      ['belge', '+32 470 12 34 56', '+32470123456'],
      ['suisse', '+41 79 123 45 67', '+41791234567'],
      ['allemand', '+49 176 12345678', '+4917612345678'],
      ['polynésien', '+689 87 12 34 56', '+68987123456'],
    ]
    for (const [pays, telLaveur] of laveurs) {
      for (const [client, saisie, canonique] of clients) {
        it(`laveur ${pays}, client ${client} : ${canonique}`, async () => {
          washer = { ...washer, phone: telLaveur }
          const r = await POST(requete({ ...CORPS, telephone: saisie }))
          expect(await r.json()).toMatchObject({ valide: true })
          expect(telephoneCherche).toBe(canonique)
        })
      }
    }
  })
})
