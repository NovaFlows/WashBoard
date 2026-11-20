import { describe, it, expect, vi, beforeEach } from 'vitest'

// Liste des laveurs : un laveur désactivé qui garde des rendez-vous à venir est signalé (nombre + prochain),
// pour que le manager les réattribue. Aucun compteur pour un laveur actif, aucune requête s'il n'y a pas de désactivé.

type Membre = { id: string; name: string; login: string; active: boolean }
let membres: Membre[] = []
let rdvs: Array<{ id: string; assigned_member_id: string }> = []
let erreurRdv: { code: string } | null = null
const tablesLues: string[] = []
const filtresRdv: Array<[string, unknown]> = []

const admin = {
  from: (table: string) => {
    tablesLues.push(table)
    const chaine: Record<string, unknown> = {
      select: () => chaine,
      eq: (champ: string, valeur: unknown) => { if (table === 'bookings') filtresRdv.push([champ, valeur]); return chaine },
      in: () => chaine,
      not: () => chaine,
      gte: () => chaine,
      limit: () => chaine,
      order: () => chaine,
      then: (ok: (v: unknown) => unknown) =>
        ok(table === 'washer_members' ? { data: membres, error: null } : { data: erreurRdv ? null : rdvs, error: erreurRdv }),
    }
    return chaine
  },
}

vi.mock('@/lib/requireManager', () => ({
  requireManager: async () => ({ ok: true, ctx: { admin, washerId: 'entreprise-A' } }),
}))

import { GET } from './route'

const alex1: Membre = { id: 'm1', name: 'Alex1', login: 'alex1@x', active: false }
const alex2: Membre = { id: 'm2', name: 'Alex2', login: 'alex2@x', active: true }

beforeEach(() => {
  membres = [alex1, alex2]
  rdvs = []
  erreurRdv = null
  tablesLues.length = 0
  filtresRdv.length = 0
})

describe('GET /api/equipe/membres', () => {
  it('signale le nombre de rendez-vous à venir et le prochain pour un laveur désactivé', async () => {
    rdvs = [{ id: 'r1', assigned_member_id: 'm1' }, { id: 'r2', assigned_member_id: 'm1' }]
    const j = await (await GET()).json()
    const a1 = j.membres.find((m: Membre) => m.id === 'm1')
    expect(a1.rdvAVenir).toBe(2)
    expect(a1.prochainRdvId).toBe('r1')
    expect(j.membres.find((m: Membre) => m.id === 'm2').rdvAVenir).toBe(0)
    expect(filtresRdv).toContainEqual(['washer_id', 'entreprise-A'])
  })

  it('compte aussi les rendez-vous à venir d’un laveur actif (pour prévenir avant de le désactiver)', async () => {
    rdvs = [{ id: 'r9', assigned_member_id: 'm2' }]
    const j = await (await GET()).json()
    const a2 = j.membres.find((m: Membre) => m.id === 'm2')
    expect(a2.rdvAVenir).toBe(1)
    expect(a2.prochainRdvId).toBe('r9')
  })

  it('aucun laveur : pas de lecture des rendez-vous', async () => {
    membres = []
    await GET()
    expect(tablesLues).not.toContain('bookings')
  })

  it('lecture des rendez-vous en échec : la liste reste servie, sans compteur', async () => {
    erreurRdv = { code: '42703' }
    const r = await GET()
    expect(r.status).toBe(200)
    const j = await r.json()
    expect(j.membres).toHaveLength(2)
    expect(j.membres[0].rdvAVenir).toBe(0)
  })
})
