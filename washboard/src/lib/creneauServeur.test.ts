import { describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'

const { blocages } = vi.hoisted(() => ({ blocages: { data: [] as unknown[], error: null } }))
vi.mock('@/lib/capaciteEquipe', () => ({ capaciteEquipe: async () => 1 }))
vi.mock('@/lib/blocagesServeur', () => ({ lireBlocages: async () => blocages }))

import { verifierCreneau } from './creneauServeur'

// Ouvert de 9 h à 18 h tous les jours ; demain, 6 h à Paris.
const admin = { from: () => ({ select: () => ({ eq: async () => ({ data: [0, 1, 2, 3, 4, 5, 6].map(day_of_week => ({ day_of_week, start_time: '09:00', end_time: '18:00', is_active: true })), error: null }) }) }) } as unknown as SupabaseClient
const jour = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10)
const demande = { washer: { id: 'l1', plan: 'pro' } as never, debut: `${jour}T03:00:00.000Z`, dureeMinutes: 60, fuseau: 'Europe/Paris' }

describe('créneau hors des horaires d’ouverture', () => {
  it('refusé pour une réservation en ligne, accepté quand le laveur a fixé l’heure', async () => {
    blocages.data = []
    expect(await verifierCreneau(admin, demande)).toMatchObject({ ok: false, statut: 409 })
    expect(await verifierCreneau(admin, { ...demande, choisiParLaveur: true })).toMatchObject({ ok: true })
  })
  it('un congé du laveur bloque dans les deux cas', async () => {
    blocages.data = [{ start_date: jour, end_date: jour, member_id: null, start_time: null, end_time: null }]
    expect(await verifierCreneau(admin, { ...demande, choisiParLaveur: true })).toMatchObject({ ok: false, statut: 409 })
  })
})
