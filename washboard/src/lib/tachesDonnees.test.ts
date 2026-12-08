import { describe, it, expect, vi, beforeEach } from 'vitest'

// chargerTaches : la liste reste lisible tant que la colonne `en_cours_depuis` manque en base.

let reponses: { data: unknown; error: unknown }[]
const colonnesLues: string[] = []

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: () => ({
      select: (colonnes: string) => {
        colonnesLues.push(colonnes)
        return { order: () => ({ limit: async () => reponses.shift() }) }
      },
    }),
  }),
}))

const { chargerTaches } = await import('./tachesDonnees')

beforeEach(() => { colonnesLues.length = 0 })

describe('chargerTaches', () => {
  it('lit « en cours » quand la colonne existe', async () => {
    const t = { id: 't1', titre: 'A', assigne_a: 'Ryan', created_at: 'x', en_cours_depuis: null }
    reponses = [{ data: [t], error: null }]
    expect(await chargerTaches()).toEqual({ taches: [t], actif: true, enCoursActif: true })
    expect(colonnesLues).toHaveLength(1)
  })

  it('colonne absente : relit sans elle et masque « En cours »', async () => {
    const t = { id: 't1', titre: 'A', assigne_a: 'Ryan', created_at: 'x' }
    reponses = [{ data: null, error: { code: '42703' } }, { data: [t], error: null }]
    expect(await chargerTaches()).toEqual({ taches: [t], actif: true, enCoursActif: false })
    expect(colonnesLues[1]).not.toContain('en_cours_depuis')
  })

  it('table absente : tâches désactivées', async () => {
    reponses = [{ data: null, error: { code: 'PGRST205' } }]
    expect(await chargerTaches()).toEqual({ taches: [], actif: false, enCoursActif: false })
  })
})
