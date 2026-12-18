import { describe, it, expect, vi, beforeEach } from 'vitest'

const etat = vi.hoisted(() => ({
  user: null as { id: string } | null,
  resultat: { data: null as { id: string } | null, error: null as unknown },
  erreurLog: vi.fn(),
  table: '',
  colonnes: '',
  filtre: null as [string, string] | null,
  appelSingle: false,
}))

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: etat.user } }) },
    from: (table: string) => {
      etat.table = table
      return {
        select: (colonnes: string) => {
          etat.colonnes = colonnes
          return {
            eq: (col: string, val: string) => {
              etat.filtre = [col, val]
              return { single: async () => { etat.appelSingle = true; return etat.resultat } }
            },
          }
        },
      }
    },
  }),
}))
vi.mock('@/lib/logger', () => ({ logger: { error: etat.erreurLog, warn: vi.fn(), info: vi.fn() } }))

import { washerConnecte } from './washerConnecte'

beforeEach(() => {
  etat.user = null
  etat.resultat = { data: null, error: null }
  etat.erreurLog.mockClear()
  etat.appelSingle = false
  etat.filtre = null
})

describe('washerConnecte', () => {
  it('sans session : 401 « Non autorisé », la fiche n\'est pas lue', async () => {
    const ctx = await washerConnecte('clients.washer_read_failed')
    expect(ctx.erreur?.status).toBe(401)
    expect(await ctx.erreur?.json()).toEqual({ error: 'Non autorisé' })
    expect(etat.appelSingle).toBe(false)
    expect(etat.erreurLog).not.toHaveBeenCalled()
  })

  it('fiche illisible : 404 « Profil introuvable » et journal sous le nom demandé', async () => {
    etat.user = { id: 'u1' }
    const panne = new Error('panne')
    etat.resultat = { data: null, error: panne }
    const ctx = await washerConnecte('entreprises.washer_read_failed')
    expect(ctx.erreur?.status).toBe(404)
    expect(await ctx.erreur?.json()).toEqual({ error: 'Profil introuvable' })
    expect(etat.erreurLog).toHaveBeenCalledWith('entreprises.washer_read_failed', {}, panne)
  })

  it('aucune fiche sans erreur : même 404', async () => {
    etat.user = { id: 'u1' }
    const ctx = await washerConnecte('taches.washer_read_failed')
    expect(ctx.erreur?.status).toBe(404)
    expect(etat.erreurLog).toHaveBeenCalledWith('taches.washer_read_failed', {}, null)
  })

  it('laveur trouvé par son user_id, client de session, lecture en .single()', async () => {
    etat.user = { id: 'u1' }
    etat.resultat = { data: { id: 'w1' }, error: null }
    const ctx = await washerConnecte('clients.washer_read_failed')
    expect(ctx.erreur).toBeNull()
    expect(ctx.washerId).toBe('w1')
    expect(ctx.supabase).toBeDefined()
    expect(etat.table).toBe('washers')
    expect(etat.colonnes).toBe('id')
    expect(etat.filtre).toEqual(['user_id', 'u1'])
    expect(etat.appelSingle).toBe(true)
  })
})
