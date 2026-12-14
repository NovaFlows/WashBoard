import { describe, it, expect, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { capaciteAvecEmployes, capaciteEquipe } from './capaciteEquipe'

// Capacité des créneaux : réglage manuel, relevé par les employés actifs (Business seulement), jamais abaissé,
// et repli sur le réglage manuel au moindre doute (table absente, lecture en erreur).

function admin(reponse: { count?: number | null; error?: { code: string } | null }) {
  const lecture = vi.fn()
  const chaine: Record<string, unknown> = {
    select: () => chaine,
    eq: (champ: string, valeur: unknown) => { lecture(champ, valeur); return chaine },
    then: (ok: (v: unknown) => unknown) => ok({ count: reponse.count ?? null, error: reponse.error ?? null }),
  }
  const from = vi.fn(() => chaine)
  return { client: { from } as unknown as SupabaseClient, from, lecture }
}

const business = { id: 'w1', plan: 'business', grandfathered: false, team_size: 1 }

describe('capaciteAvecEmployes', () => {
  it('prend le plus grand du réglage manuel et du nombre d’employés actifs, jamais moins de 1', () => {
    expect(capaciteAvecEmployes(1, 3)).toBe(3)
    expect(capaciteAvecEmployes(5, 2)).toBe(5)
    expect(capaciteAvecEmployes(null, 0)).toBe(1)
    expect(capaciteAvecEmployes(undefined, 0)).toBe(1)
  })
})

describe('capaciteEquipe', () => {
  it('Business : les employés actifs font monter la capacité', async () => {
    const a = admin({ count: 3 })
    expect(await capaciteEquipe(a.client, business)).toBe(3)
    expect(a.lecture).toHaveBeenCalledWith('washer_id', 'w1')
    expect(a.lecture).toHaveBeenCalledWith('active', true)
  })

  it('Business : un réglage manuel plus haut n’est pas abaissé', async () => {
    expect(await capaciteEquipe(admin({ count: 2 }).client, { ...business, team_size: 4 })).toBe(4)
  })

  it.each(['decouverte', 'starter', 'pro'])('offre %s : un seul laveur, même si la base garde un ancien réglage à 2', async plan => {
    const a = admin({ count: 9 })
    expect(await capaciteEquipe(a.client, { id: 'w1', plan, grandfathered: false, team_size: 2 })).toBe(1)
    expect(a.from).not.toHaveBeenCalled()
  })

  it('un compte historique en Pro n’obtient rien des employés', async () => {
    const a = admin({ count: 9 })
    expect(await capaciteEquipe(a.client, { id: 'w1', plan: 'pro', grandfathered: true, team_size: 1 })).toBe(1)
    expect(a.from).not.toHaveBeenCalled()
  })

  it('table absente ou lecture en erreur : retombe sur le réglage manuel', async () => {
    expect(await capaciteEquipe(admin({ error: { code: '42P01' } }).client, { ...business, team_size: 2 })).toBe(2)
    expect(await capaciteEquipe(admin({ error: { code: 'XX000' } }).client, { ...business, team_size: 2 })).toBe(2)
  })

  it('fiche absente ou team_size vide : au moins 1', async () => {
    expect(await capaciteEquipe(admin({}).client, null)).toBe(1)
    expect(await capaciteEquipe(admin({ count: 0 }).client, { ...business, team_size: null })).toBe(1)
  })
})
