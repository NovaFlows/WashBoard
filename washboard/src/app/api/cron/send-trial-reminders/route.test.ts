import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'

// Garde du cron : sans le bon secret, 401 AVANT toute création du client admin (service_role).
const creerAdmin = vi.hoisted(() => vi.fn())
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: creerAdmin }))
vi.mock('@/lib/email', () => ({
  sendTrialReminder: vi.fn(), sendTrialExpired: vi.fn(), sendSubReminder: vi.fn(), sendSubExpired: vi.fn(), sendGraceEndingWarning: vi.fn(),
}))
vi.mock('@/lib/push', () => ({ notifierLaveur: vi.fn() }))
vi.mock('@/lib/parrainageServeur', () => ({ rattraperRecompenses: vi.fn() }))

const { GET } = await import('./route')

function requete(autorisation?: string) {
  return new NextRequest('http://localhost/api/cron/send-trial-reminders', {
    headers: autorisation === undefined ? {} : { authorization: autorisation },
  })
}

describe('GET /api/cron/send-trial-reminders : autorisation', () => {
  const secretInitial = process.env.CRON_SECRET

  beforeEach(() => {
    creerAdmin.mockReset()
    process.env.CRON_SECRET = 's3cret'
  })
  afterEach(() => {
    if (secretInitial === undefined) delete process.env.CRON_SECRET
    else process.env.CRON_SECRET = secretInitial
  })

  async function refuse(res: Response) {
    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ error: 'Non autorisé' })
    expect(creerAdmin).not.toHaveBeenCalled()
  }

  it('sans secret configuré : 401, même avec un en-tête', async () => {
    delete process.env.CRON_SECRET
    await refuse(await GET(requete('Bearer undefined')))
  })

  it('secret configuré vide : 401', async () => {
    process.env.CRON_SECRET = ''
    await refuse(await GET(requete('Bearer ')))
  })

  it('sans en-tête : 401', async () => {
    await refuse(await GET(requete()))
  })

  it('mauvais secret : 401', async () => {
    await refuse(await GET(requete('Bearer autre')))
  })

  it('bon secret : le client admin est créé APRÈS la vérification', async () => {
    creerAdmin.mockImplementation(() => { throw new Error('admin-cree') })
    await expect(GET(requete('Bearer s3cret'))).rejects.toThrow('admin-cree')
    expect(creerAdmin).toHaveBeenCalledTimes(1)
  })
})
