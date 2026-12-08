import { describe, it, expect, vi, beforeEach } from 'vitest'

// Bandeau « [laveur] est arrivé » du manager : les événements récents de SON entreprise, avec le nom du laveur.

let rdvs: Array<Record<string, unknown>> = []
let membres: Array<{ id: string; name: string }> = []
let erreurColonne = false
const filtres: Array<[string, unknown]> = []

const admin = {
  from: (table: string) => {
    const chaine: Record<string, unknown> = {
      select: () => chaine,
      not: () => chaine,
      or: () => chaine,
      limit: () => chaine,
      in: () => chaine,
      eq: (champ: string, valeur: unknown) => { filtres.push([champ, valeur]); return chaine },
      then: (ok: (v: unknown) => unknown) => ok(table === 'bookings'
        ? (erreurColonne ? { data: null, error: { code: '42703' } } : { data: rdvs, error: null })
        : { data: membres, error: null }),
    }
    return chaine
  },
}

vi.mock('@/lib/requireManager', () => ({
  requireManager: async () => ({ ok: true, ctx: { admin, washerId: 'entreprise-A' } }),
}))

import { GET } from './route'

const maintenant = () => new Date().toISOString()

beforeEach(() => {
  filtres.length = 0
  erreurColonne = false
  membres = [{ id: 'm1', name: 'Yanis' }]
  rdvs = []
})

describe('GET /api/equipe/avancements', () => {
  it('une arrivée et une fin de lavage donnent deux événements, le plus récent d’abord', async () => {
    const arrivee = new Date(Date.now() - 60 * 60_000 / 4).toISOString()
    rdvs = [{ id: 'r1', client_name: 'Dupont', assigned_member_id: 'm1', arrivee_at: arrivee, lavage_termine_at: maintenant(), duree_lavage_min: 15 }]
    const { evenements } = await (await GET()).json()
    expect(evenements.map((e: { etape: string }) => e.etape)).toEqual(['termine', 'arrive'])
    expect(evenements[0]).toMatchObject({ rdvId: 'r1', laveur: 'Yanis', client: 'Dupont', duree: 15 })
  })

  it('une arrivée trop ancienne n’est plus une nouvelle : pas de bandeau', async () => {
    rdvs = [{ id: 'r1', client_name: 'Dupont', assigned_member_id: 'm1', arrivee_at: new Date(Date.now() - 3 * 3600_000).toISOString(), lavage_termine_at: null, duree_lavage_min: null }]
    expect((await (await GET()).json()).evenements).toEqual([])
  })

  it('filtre sur l’entreprise du manager', async () => {
    await GET()
    expect(filtres).toContainEqual(['washer_id', 'entreprise-A'])
  })

  it('colonnes pas encore créées : liste vide, sans erreur', async () => {
    erreurColonne = true
    const r = await GET()
    expect(r.status).toBe(200)
    expect((await r.json()).evenements).toEqual([])
  })
})
