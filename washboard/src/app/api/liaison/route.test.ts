import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fauxAdmin } from '@/lib/ia/fauxAdmin.test-aide'

const m = vi.hoisted(() => ({ admin: null as unknown, support: false, valide: vi.fn(), essai: vi.fn() }))
const L = '11111111-1111-4111-8111-111111111111'
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => (m.support ? { value: 'x' } : undefined) }) }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => m.admin }))
vi.mock('@/lib/requireWasher', () => ({ requireWasher: async () => ({ ok: true, ctx: { washerId: '11111111-1111-4111-8111-111111111111' } }) }))
vi.mock('@/lib/liaisonServeur', async vrai => ({ ...(await vrai<typeof import('@/lib/liaisonServeur')>()), adresseAlerteValide: m.valide, envoyerEssai: m.essai }))
import { GET, POST } from './route'

let tables: Record<string, Record<string, unknown>[]>
const agir = (corps: unknown, origin = 'https://www.washboard.fr') => POST(new NextRequest('https://www.washboard.fr/api/liaison', { method: 'POST', headers: { origin }, body: JSON.stringify(corps) }))

beforeEach(() => {
  vi.stubEnv('BOOKING_LINK_SECRET', 'secret-de-test')
  vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://www.washboard.fr')
  m.support = false
  m.valide.mockReset().mockResolvedValue('https://outil.exemple.fr/x')
  m.essai.mockReset().mockResolvedValue(true)
  tables = { washers: [{ id: L, slug: 'autonettoyage', plan: 'pro', grandfathered: true }], liaisons_externes: [] }
  m.admin = fauxAdmin(tables)
})

describe('POST /api/liaison', () => {
  it('allumer donne une adresse, renouveler la change, couper la retire', async () => {
    tables.liaisons_externes = [{ washer_id: L, version: 1, reception: false }]
    const a = (await (await agir({ action: 'reception', active: true })).json()).etat.adresseDepot
    const b = (await (await agir({ action: 'renouveler' })).json()).etat.adresseDepot
    expect(a).toContain('/api/demandes-recues/')
    expect(b).not.toBe(a)
    expect((await (await agir({ action: 'reception', active: false })).json()).etat.adresseDepot).toBeNull()
  })

  it('relire l’état ; jamais par l’équipe en dépannage', async () => {
    tables.liaisons_externes = [{ washer_id: L, version: 1, reception: true, derniere_demande: '2027-01-10T09:00:00Z' }]
    const lire = () => GET()
    expect((await (await lire()).json()).etat.derniereDemande).toBe('2027-01-10T09:00:00Z')
    m.support = true
    expect((await lire()).status).toBe(403)
  })

  it('adresse à prévenir : enregistrée, essayée, retirée, ou refusée si elle n’est pas joignable', async () => {
    expect((await agir({ action: 'essayer' })).status).toBe(400)
    expect((await (await agir({ action: 'alerte', adresse: 'https://outil.exemple.fr/x' })).json()).etat.adresseAlerte).toBe('https://outil.exemple.fr/x')
    expect((await agir({ action: 'essayer' })).status).toBe(200)
    expect(m.essai).toHaveBeenCalledOnce()
    m.valide.mockResolvedValue(null)
    expect((await agir({ action: 'alerte', adresse: 'http://10.0.0.1' })).status).toBe(400)
    expect((await (await agir({ action: 'alerte', adresse: '' })).json()).etat.adresseAlerte).toBeNull()
  })

  it('refus : autre site, équipe en dépannage, offre Découverte, action inconnue, panne', async () => {
    expect((await agir({ action: 'renouveler' }, 'https://ailleurs.exemple')).status).toBe(403)
    expect((await agir({ action: 'autre' })).status).toBe(400)
    m.support = true
    expect((await agir({ action: 'renouveler' })).status).toBe(403)
    m.support = false
    Object.assign(tables.washers[0], { slug: 'un-autre', plan: 'decouverte', grandfathered: false })
    expect((await agir({ action: 'renouveler' })).status).toBe(403)
    m.admin = fauxAdmin(tables, ['washers'])
    expect((await agir({ action: 'renouveler' })).status).toBe(500)
  })
})
