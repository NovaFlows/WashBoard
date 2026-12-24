import { beforeEach, describe, expect, it, vi } from 'vitest'

const { m, admin } = vi.hoisted(() => {
  const m = { demande: {} as Record<string, unknown>, ecrits: [] as Record<string, unknown>[], email: vi.fn() }
  const requete = (table: string) => {
    const q = {
      select: () => q, eq: () => q,
      update: (v: Record<string, unknown>) => { m.ecrits.push(v); return q },
      maybeSingle: async () => ({ data: table === 'washers' ? { name: 'Éclat Mobile' } : m.demande, error: null }),
      then: (ok: (r: unknown) => unknown) => Promise.resolve({ data: [{ id: 'x' }], error: null }).then(ok),
    }
    return q
  }
  return { m, admin: { from: requete } }
})
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => admin }))
vi.mock('@/lib/requireWasher', () => ({ requireWasher: async () => ({ ok: true, ctx: { washerId: 'w1' } }) }))
vi.mock('@/lib/email', () => ({ sendDevisDecline: m.email }))

import { PATCH } from './route'

const ID = '11111111-1111-4111-8111-111111111111'
const patch = (corps: unknown) => PATCH(new Request('http://localhost', { method: 'PATCH', body: JSON.stringify(corps) }), { params: Promise.resolve({ id: ID }) })
const refuser = (canal?: string) => patch({ action: 'refuser', canal })

beforeEach(() => {
  m.ecrits.length = 0
  m.email.mockReset().mockResolvedValue({ error: null })
  m.demande = { id: ID, statut: 'nouvelle', document_id: null, nom: 'Marie Martin', email: 'marie@exemple.fr' }
})

describe('PATCH /api/demandes-devis/[id] : refuser', () => {
  it('par e-mail : le client est prévenu', async () => {
    expect((await refuser('email')).status).toBe(200)
    expect(m.email).toHaveBeenCalledWith({ to: 'marie@exemple.fr', clientName: 'Marie Martin', washerName: 'Éclat Mobile' })
    expect(m.ecrits).toMatchObject([{ statut: 'refusee_laveur' }])
  })
  it('par WhatsApp : refusée, sans e-mail en double', async () => {
    expect((await refuser('whatsapp')).status).toBe(200)
    expect(m.email).not.toHaveBeenCalled()
    expect(m.ecrits).toMatchObject([{ statut: 'refusee_laveur' }])
  })
  it('e-mail non parti : la demande redevient à traiter', async () => {
    m.email.mockResolvedValue({ error: { message: 'panne' } })
    expect((await refuser('email')).status).toBe(422)
    expect(m.ecrits.map(e => e.statut)).toEqual(['refusee_laveur', 'nouvelle'])
  })
  it('déjà répondue : aucun second message', async () => {
    m.demande.statut = 'refusee_laveur'
    expect((await refuser('email')).status).toBe(409)
    expect(m.email).not.toHaveBeenCalled()
  })
})

describe('PATCH /api/demandes-devis/[id] : reprendre', () => {
  it('une demande refusée revient à traiter, sans message au client', async () => {
    m.demande.statut = 'refusee_laveur'
    expect((await patch({ action: 'reprendre' })).status).toBe(200)
    expect(m.ecrits).toMatchObject([{ statut: 'nouvelle' }])
    expect(m.email).not.toHaveBeenCalled()
  })
  it.each(['nouvelle', 'devis_envoye', 'acceptee'])('demande %s : rien à reprendre', async statut => {
    m.demande = { ...m.demande, statut, document_id: statut === 'nouvelle' ? null : ID }
    expect((await patch({ action: 'reprendre' })).status).toBe(409)
    expect(m.ecrits).toEqual([])
  })
})
