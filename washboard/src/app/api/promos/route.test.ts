import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

let utilisateur: { id: string; email: string } | null
let washer: Record<string, unknown> | null
let recents: unknown[]
const inserer = vi.fn()
const envoyer = vi.fn()
const preparer = vi.fn()

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: utilisateur } }) },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: washer }) }) }) }),
  }),
}))
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: () => ({
      select: () => ({ eq: () => ({ gt: () => ({ gte: () => ({ limit: async () => ({ data: recents, error: null }) }) }), gte: () => ({ limit: async () => ({ data: recents, error: null }) }) }) }),
      insert: (...a: unknown[]) => { inserer(...a); return Promise.resolve({ error: null }) },
    }),
  }),
}))
vi.mock('@/lib/email', () => ({ sendPromos: (...a: unknown[]) => envoyer(...a) }))
vi.mock('@/lib/promosServeur', () => ({ preparerPromo: (...a: unknown[]) => preparer(...a) }))

import { POST } from './route'

const requete = (corps: unknown) => new Request('http://x/api/promos', { method: 'POST', body: JSON.stringify(corps) })
const TEXTE = { sujet: '-20 % ce mois', message: 'Bonjour {prenom}, une offre.' }

describe('POST /api/promos', () => {
  beforeEach(() => {
    vi.stubEnv('BOOKING_LINK_SECRET', 'secret-de-test')
    utilisateur = { id: 'u1', email: 'laveur@x.fr' }
    washer = { id: 'w1', name: 'Kooki', slug: 'kooki', phone: '0600000000', plan: 'pro', subscription_status: 'active' }
    recents = []
    inserer.mockReset(); envoyer.mockReset(); preparer.mockReset()
    preparer.mockResolvedValue({ destinataires: [{ email: 'a@x.fr', nom: 'Alice Martin' }, { email: 'b@x.fr', nom: 'Bob' }], envoyesCeMois: 0, possibles: 300 })
    envoyer.mockImplementation(async (p: { destinataires: { to: string }[] }) => ({ envoyes: p.destinataires.map(d => d.to), echecs: [] }))
  })
  afterEach(() => { vi.unstubAllEnvs() })

  it('refuse sans connexion', async () => {
    utilisateur = null
    expect((await POST(requete({ action: 'apercu' }))).status).toBe(401)
  })

  it('refuse hors offre Pro, sans rien lire ni envoyer', async () => {
    washer = { ...washer, plan: 'starter' }
    expect((await POST(requete({ action: 'envoyer', ...TEXTE }))).status).toBe(403)
    expect(preparer).not.toHaveBeenCalled()
    expect(envoyer).not.toHaveBeenCalled()
  })

  it('l’aperçu compte les destinataires sans envoyer', async () => {
    const r = await POST(requete({ action: 'apercu', audience: 'tous' }))
    expect(await r.json()).toMatchObject({ destinataires: 2, possibles: 300 })
    expect(envoyer).not.toHaveBeenCalled()
  })

  it('envoie à chaque client avec son propre lien de désinscription et enregistre l’envoi', async () => {
    const r = await POST(requete({ action: 'envoyer', ...TEXTE }))
    expect(await r.json()).toMatchObject({ ok: true, envoyes: 2, echecs: 0 })
    const appel = envoyer.mock.calls[0][0]
    expect(appel.destinataires).toHaveLength(2)
    expect(appel.destinataires[0].lienDesinscription).toContain('/desinscription?e=a%40x.fr&t=')
    expect(appel.destinataires[0].prenom).toBe('Alice')
    expect(inserer).toHaveBeenCalledWith(expect.objectContaining({ washer_id: 'w1', nb_destinataires: 2, nb_envoyes: 2 }))
  })

  it('n’envoie rien sans clé de signature (pas de lien de désinscription possible)', async () => {
    vi.stubEnv('BOOKING_LINK_SECRET', '')
    const r = await POST(requete({ action: 'envoyer', ...TEXTE }))
    expect(r.status).toBeGreaterThanOrEqual(500)
    expect(envoyer).not.toHaveBeenCalled()
  })

  it('refuse un envoi qui dépasse ce qui est permis', async () => {
    preparer.mockResolvedValue({ destinataires: [{ email: 'a@x.fr', nom: 'A' }, { email: 'b@x.fr', nom: 'B' }], envoyesCeMois: 999, possibles: 1 })
    const r = await POST(requete({ action: 'envoyer', ...TEXTE }))
    expect(r.status).toBe(409)
    expect(envoyer).not.toHaveBeenCalled()
  })

  it('refuse un second envoi à moins de 10 minutes du précédent', async () => {
    recents = [{ id: 'p1' }]
    const r = await POST(requete({ action: 'envoyer', ...TEXTE }))
    expect(r.status).toBe(429)
    expect(envoyer).not.toHaveBeenCalled()
  })

  it('n’envoie qu’aux clients demandés, jamais à une adresse hors de la liste', async () => {
    const r = await POST(requete({ action: 'envoyer', ...TEXTE, emails: ['B@x.fr', 'inconnu@x.fr'] }))
    expect(await r.json()).toMatchObject({ ok: true, envoyes: 1 })
    expect(envoyer.mock.calls[0][0].destinataires.map((d: { to: string }) => d.to)).toEqual(['b@x.fr'])
  })

  it('un envoi à un seul client n’est pas bloqué par le délai entre deux envois', async () => {
    recents = [{ id: 'p1' }]
    const r = await POST(requete({ action: 'envoyer', ...TEXTE, emails: ['a@x.fr'] }))
    expect(r.status).toBe(200)
    expect(envoyer).toHaveBeenCalledTimes(1)
  })

  it('refuse si aucune adresse demandée n’est dans la liste', async () => {
    const r = await POST(requete({ action: 'envoyer', ...TEXTE, emails: ['inconnu@x.fr'] }))
    expect(r.status).toBe(400)
    expect(envoyer).not.toHaveBeenCalled()
  })

  it('refuse un objet vide', async () => {
    const r = await POST(requete({ action: 'envoyer', sujet: '  ', message: 'x' }))
    expect(r.status).toBe(400)
    expect(envoyer).not.toHaveBeenCalled()
  })

  it('le test part vers l’adresse du laveur seulement et n’est pas enregistré', async () => {
    const r = await POST(requete({ action: 'test', ...TEXTE }))
    expect(await r.json()).toMatchObject({ ok: true, envoyeA: 'laveur@x.fr' })
    expect(envoyer.mock.calls[0][0].destinataires.map((d: { to: string }) => d.to)).toEqual(['laveur@x.fr'])
    expect(envoyer.mock.calls[0][0].sujet).toBe('[Test] -20 % ce mois')
    expect(inserer).not.toHaveBeenCalled()
  })
})
