import { beforeEach, describe, expect, it, vi } from 'vitest'

const { m, admin } = vi.hoisted(() => {
  const m = {
    propose: vi.fn(), robot: vi.fn(), limite: vi.fn(), zone: vi.fn(), upload: vi.fn(), remove: vi.fn(), insert: vi.fn(), filtre: vi.fn(),
    comptes: { jour: 0, client: 0 }, laveur: {} as Record<string, unknown> | null,
  }
  const requete = (table: string) => {
    let parClient = false
    const q = {
      select: () => q, gte: () => q, or: (f: string) => { m.filtre(f); return q },
      eq: (c: string) => { if (c === 'email' || c === 'telephone') parClient = true; return q },
      maybeSingle: async () => ({ data: m.laveur, error: null }),
      insert: m.insert,
      then: (ok: (r: unknown) => unknown) => Promise.resolve({ count: parClient ? m.comptes.client : m.comptes.jour, error: null }).then(ok),
    }
    void table
    return q
  }
  return { m, admin: { from: requete, storage: { from: () => ({ upload: m.upload, remove: m.remove }) }, auth: { admin: { getUserById: async () => ({ data: { user: null } }) } } } }
})
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => admin }))
vi.mock('@/lib/requireWasher', () => ({ requireWasher: async () => ({ ok: true, ctx: { washerId: LAVEUR } }) }))
vi.mock('@/lib/demandesDevisServeur', () => ({ devisPropose: m.propose, liensPhotos: vi.fn() }))
vi.mock('@/lib/zone', () => ({ verdictZone: m.zone }))
vi.mock('@/lib/antiRobot', () => ({ refusAntiRobot: m.robot, MESSAGE_REFUS_ROBOT: 'robot' }))
vi.mock('@/lib/rateLimit', () => ({ rateLimit: m.limite, cleanupRateLimit: vi.fn(), clientIp: () => '1.2.3.4' }))
vi.mock('@/lib/push', () => ({ notifierLaveur: vi.fn().mockResolvedValue(undefined) }))
vi.mock('@/lib/email', () => ({ sendLaveurDemandeDevis: vi.fn() }))
vi.mock('@/lib/apresReponse', () => ({ apresReponse: async (_: string, f: () => Promise<void>) => f() }))

import { GET, POST } from './route'

const LAVEUR = '11111111-1111-4111-8111-111111111111'
const jpeg = () => new File([new Uint8Array([0xff, 0xd8, 0xff, ...new Array(20).fill(1)])], 'a.jpg', { type: 'image/jpeg' })
const envoyer = (photos: File[] = [jpeg()], champs: Record<string, string> = {}) => {
  const f = new FormData()
  for (const [k, v] of Object.entries({ washer_id: LAVEUR, nom: 'Marie Martin', email: 'Marie@exemple.fr', telephone: '0611111111', adresse: '1 rue des Lilas, Cergy', objet: 'Voiture', besoin: 'Très sale', hp: '', ...champs })) f.append(k, v)
  for (const p of photos) f.append('photos', p)
  return POST(new Request('http://localhost/api/demandes-devis', { method: 'POST', body: f }))
}

beforeEach(() => {
  vi.clearAllMocks()
  m.comptes = { jour: 0, client: 0 }
  m.laveur = { id: LAVEUR, user_id: 'u1', name: 'Éclat Mobile', slug: 'autonettoyage', account_status: 'active', is_preview: false }
  m.propose.mockResolvedValue(true)
  m.robot.mockResolvedValue(null)
  m.limite.mockReturnValue({ ok: true })
  m.zone.mockResolvedValue({ allowed: true })
  m.upload.mockResolvedValue({ error: null })
  m.remove.mockResolvedValue({ error: null })
  m.insert.mockResolvedValue({ error: null })
})

describe('POST /api/demandes-devis', () => {
  it('enregistre la demande et range les photos dans le dossier du laveur', async () => {
    expect((await envoyer([jpeg(), jpeg()])).status).toBe(201)
    const ligne = m.insert.mock.calls[0][0]
    expect(ligne).toMatchObject({ washer_id: LAVEUR, email: 'marie@exemple.fr', telephone: '0611111111' })
    expect(ligne.photos).toEqual([`${LAVEUR}/${ligne.id}/1.jpg`, `${LAVEUR}/${ligne.id}/2.jpg`])
  })

  it('professionnel : entreprise et SIRET gardés, un faux numéro est refusé, et rien n’est perdu avant le SQL', async () => {
    const pro = { entreprise: 'Garage du Parc', siret: '732 829 320 00074' }
    expect((await envoyer([], { ...pro, siret: '12' })).status).toBe(400)
    expect((await envoyer([], pro)).status).toBe(201)
    expect(m.insert.mock.calls[0][0]).toMatchObject({ entreprise: 'Garage du Parc', siret: '73282932000074', besoin: 'Très sale' })
    m.insert.mockResolvedValueOnce({ error: { code: 'PGRST204', message: 'x' } })
    expect((await envoyer([], pro)).status).toBe(201)
    expect(m.insert.mock.lastCall![0]).not.toHaveProperty('entreprise')
    expect(m.insert.mock.lastCall![0].besoin).toBe('Professionnel : Garage du Parc, SIRET 73282932000074\nTrès sale')
  })

  it('un champ de trop envoyé par le navigateur n’est jamais écrit', async () => {
    await envoyer([], { statut: 'acceptee', booking_id: LAVEUR })
    expect(m.insert.mock.calls[0][0]).not.toHaveProperty('statut')
    expect(m.insert.mock.calls[0][0]).not.toHaveProperty('booking_id')
  })

  it.each([
    ['fichier déguisé en photo', () => envoyer([new File(['<script>alert(1)</script>'], 'a.jpg', { type: 'image/jpeg' })]), 400],
    ['photo trop lourde', () => envoyer([new File([new Uint8Array(800 * 1024)], 'a.jpg')]), 413],
    ['sept photos', () => envoyer(Array.from({ length: 7 }, jpeg)), 400],
    ['ni photo ni explication', () => envoyer([], { besoin: '' }), 400],
  ])('%s : refusé, rien n’est gardé', async (_, appel, statut) => {
    expect((await appel()).status).toBe(statut)
    expect(m.upload).not.toHaveBeenCalled()
    expect(m.insert).not.toHaveBeenCalled()
  })

  it('laveur qui ne propose pas le devis, robot, trop de demandes : refusé', async () => {
    m.propose.mockResolvedValueOnce(false)
    expect((await envoyer()).status).toBe(403)
    m.robot.mockResolvedValueOnce('jeton_absent')
    expect((await envoyer()).status).toBe(403)
    m.comptes = { jour: 0, client: 3 }
    expect((await envoyer()).status).toBe(429)
    m.comptes = { jour: 30, client: 0 }
    expect((await envoyer()).status).toBe(429)
    expect(m.insert).not.toHaveBeenCalled()
  })

  it('adresse hors de la zone du laveur : refusée, rien n’est gardé', async () => {
    const zone_config = { enabled: true, type: 'road', radius_km: 50 }
    m.laveur = { ...m.laveur, zone_config }
    m.zone.mockResolvedValueOnce({ allowed: false, distance_km: 160 })
    expect((await envoyer()).status).toBe(409)
    expect(m.zone.mock.calls[0].slice(0, 2)).toEqual([zone_config, '1 rue des Lilas, Cergy'])
    expect(m.upload).not.toHaveBeenCalled()
    expect(m.insert).not.toHaveBeenCalled()
  })

  it('champ piège rempli : réponse normale, rien d’enregistré', async () => {
    expect((await envoyer([jpeg()], { hp: 'x' })).status).toBe(201)
    expect(m.insert).not.toHaveBeenCalled()
  })

  it('enregistrement en échec : les photos déjà envoyées sont retirées', async () => {
    m.insert.mockResolvedValue({ error: { message: 'panne' } })
    expect((await envoyer()).status).toBe(500)
    expect(m.remove).toHaveBeenCalledOnce()
  })
})

describe('GET /api/demandes-devis?compte=1 (pastille du menu)', () => {
  const compter = async () => (await GET(new Request('http://localhost/api/demandes-devis?compte=1'))).json()

  it('compte les demandes qui attendent un prix', async () => {
    m.comptes = { jour: 3, client: 0 }
    expect(await compter()).toEqual({ aTraiter: 3 })
    expect(m.filtre).toHaveBeenCalledWith('statut.eq.nouvelle,and(statut.eq.devis_envoye,document_id.is.null)')
  })

  it('zéro, sans rien compter, pour la démo publique, à qui la fonction n’est pas ouverte', async () => {
    m.laveur = { ...m.laveur, slug: 'demo-eclat-mobile' }
    expect(await compter()).toEqual({ aTraiter: 0 })
    expect(m.filtre).not.toHaveBeenCalled()
  })
})
