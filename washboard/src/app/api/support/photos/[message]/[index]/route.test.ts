import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest, NextResponse } from 'next/server'

const etat = { user: null as { id: string } | null, washerId: 'w1', message: null as unknown }
const requete = { select: () => requete, eq: () => requete, maybeSingle: async () => ({ data: etat.message, error: null }) }
const createSignedUrl = vi.fn(async () => ({ data: { signedUrl: 'https://prive.test/photo' }, error: null }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth: { getUser: async () => ({ data: { user: etat.user } }) } }) }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ from: () => requete, storage: { from: () => ({ createSignedUrl }) } }) }))
vi.mock('@/lib/requireWasher', () => ({ requireWasher: async () => etat.washerId ? { ok: true, ctx: { washerId: etat.washerId } } : { ok: false, response: NextResponse.json({}, { status: 404 }) } }))
vi.mock('@/lib/logger', () => ({ logger: { warn: vi.fn(), info: vi.fn(), error: vi.fn() } }))
const { GET } = await import('./route')

const ID = '6f1c2a4e-1b2c-4d5e-8f90-123456789abc'
const ouvrir = (message = ID, index = '0') => GET(new NextRequest('https://x.test'), { params: Promise.resolve({ message, index }) })

beforeEach(() => {
  process.env.SUPPORT_ADMIN_USER_IDS = 'equipe-1'
  Object.assign(etat, { user: { id: 'laveur-1' }, washerId: 'w1', message: { photos: ['w1/a/1.webp'], support_questions: { washer_id: 'w1' } } })
  createSignedUrl.mockClear()
})

describe('GET /api/support/photos/[message]/[index]', () => {
  it('le laveur du fil voit sa photo, par un lien privé jamais mis en cache', async () => {
    const r = await ouvrir()
    expect(r.status).toBe(302)
    expect(r.headers.get('location')).toBe('https://prive.test/photo')
    expect(r.headers.get('cache-control')).toContain('no-store')
  })
  it('l’équipe la voit aussi', async () => {
    etat.user = { id: 'equipe-1' }; etat.washerId = ''
    expect((await ouvrir()).status).toBe(302)
  })
  it('un autre laveur : 404, aucun lien créé', async () => {
    etat.washerId = 'w2'
    expect((await ouvrir()).status).toBe(404)
    expect(createSignedUrl).not.toHaveBeenCalled()
  })
  it('sans connexion : 401', async () => {
    etat.user = null
    expect((await ouvrir()).status).toBe(401)
  })
  it('un chemin qui vise le dossier d’un autre laveur n’ouvre rien', async () => {
    etat.message = { photos: ['w2/secret/1.webp'], support_questions: { washer_id: 'w1' } }
    expect((await ouvrir()).status).toBe(404)
    expect(createSignedUrl).not.toHaveBeenCalled()
  })
  it('message inconnu, numéro absent ou adresse mal formée : 404', async () => {
    expect((await ouvrir(ID, '3')).status).toBe(404)
    expect((await ouvrir('pas-un-id')).status).toBe(404)
    expect((await ouvrir(ID, '1e9')).status).toBe(404)
    etat.message = null
    expect((await ouvrir()).status).toBe(404)
  })
})
