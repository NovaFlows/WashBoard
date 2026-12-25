import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

// L'équipe joint une photo à sa réponse : elle va dans le dossier du LAVEUR du fil, sinon il ne pourrait pas l'ouvrir.
const insert = vi.fn(), deposerPhotos = vi.fn(), retirerPhotos = vi.fn()
const fil = { id: 'q1', washer_id: 'w1', subject: 'Agenda', status: 'open', is_read_by_washer: false, is_read_by_team: true, washers: { id: 'w1', name: 'Kooki', slug: 'k' }, support_messages: [] }
const table = { select: () => table, eq: () => table, order: () => table, maybeSingle: async () => ({ data: fil, error: null }), single: async () => ({ data: fil, error: null }), insert }
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ from: () => table }) }))
vi.mock('@/lib/equipeApi', () => ({ exigerEquipeApi: async () => ({ ok: true, user: { id: 'u1' } }) }))
vi.mock('@/lib/push', () => ({ notifierLaveur: vi.fn() }))
vi.mock('@/lib/email', () => ({ sendSupportReply: vi.fn() }))
vi.mock('@/lib/logger', () => ({ logger: { warn: vi.fn(), info: vi.fn(), error: vi.fn() } }))
vi.mock('@/lib/photosSupportServeur', async original => ({ ...(await original<typeof import('@/lib/photosSupportServeur')>()), deposerPhotos, retirerPhotos }))
const { POST } = await import('./route')

const repondre = () => {
  const f = new FormData()
  f.append('text', 'Touchez ici'); f.append('photos', new File(['x'], 'a.png', { type: 'image/png' }))
  return POST(new NextRequest('https://x.test', { method: 'POST', body: f }), { params: Promise.resolve({ id: 'q1' }) })
}

beforeEach(() => {
  insert.mockReset().mockResolvedValue({ error: null }); retirerPhotos.mockReset()
  deposerPhotos.mockReset().mockResolvedValue({ ok: true, chemins: ['w1/a/1.webp'] })
})

describe('POST /api/support/team-questions/[id] avec photo', () => {
  it('la range chez le laveur du fil et l’attache à la réponse', async () => {
    expect((await repondre()).status).toBe(200)
    expect(deposerPhotos.mock.calls[0][0]).toBe('w1')
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ author_type: 'team', body: 'Touchez ici', photos: ['w1/a/1.webp'] }))
  })
  it('photo refusée : aucune réponse enregistrée', async () => {
    deposerPhotos.mockResolvedValue({ ok: false, statut: 400, erreur: 'non' })
    expect((await repondre()).status).toBe(400)
    expect(insert).not.toHaveBeenCalled()
  })
  it('réponse non enregistrée : la photo est retirée', async () => {
    insert.mockResolvedValue({ error: { message: 'panne' } })
    expect((await repondre()).status).toBe(503)
    expect(retirerPhotos).toHaveBeenCalledWith(['w1/a/1.webp'])
  })
})
