import { describe, it, expect, vi, beforeEach } from 'vitest'

const etat = vi.hoisted(() => ({ equipe: true, appareils: 2, filtres: [] as unknown[][], notifier: vi.fn() }))

vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: 'u' } } }) } }) }))
vi.mock('@/lib/supportAccess', () => ({ isSupportMember: () => etat.equipe }))
vi.mock('@/lib/push', () => ({ notifierLaveur: etat.notifier }))
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: (table: string) => ({
      select: () => ({
        eq: (c: string, v: unknown) => {
          etat.filtres.push([table, c, v])
          return table === 'push_subscriptions'
            ? Promise.resolve({ count: etat.appareils, error: null })
            : { maybeSingle: async () => ({ data: { id: 'autonett' }, error: null }) }
        },
      }),
    }),
  }),
}))

const { POST } = await import('./route')
const appeler = (corps: unknown) => POST(new Request('https://x/api', { method: 'POST', body: JSON.stringify(corps) }) as never)
const ok = { titre: 'Découvrez Wash-E', texte: 'Il vous répond.' }

beforeEach(() => {
  etat.equipe = true
  etat.appareils = 2
  etat.filtres = []
  etat.notifier.mockReset()
  for (const m of ['error', 'warn', 'info', 'log'] as const) vi.spyOn(console, m).mockImplementation(() => {})
})

describe('POST /api/support/wash-e/notification', () => {
  it('refuse hors équipe', async () => {
    etat.equipe = false
    expect((await appeler(ok)).status).toBe(401)
    expect(etat.notifier).not.toHaveBeenCalled()
  })
  it('n’écrit qu’à AutoNett, même si la requête désigne un autre laveur', async () => {
    const res = await appeler({ ...ok, slug: 'un-autre', washerId: 'autre', washer_id: 'autre' })
    expect(await res.json()).toEqual({ appareils: 2 })
    expect(etat.filtres[0]).toEqual(['washers', 'slug', 'autonettoyage'])
    expect(etat.notifier).toHaveBeenCalledTimes(1)
    expect(etat.notifier).toHaveBeenCalledWith('autonett', expect.objectContaining({ title: ok.titre, body: ok.texte, url: '/dashboard?decouvrir-wash-e=1' }))
  })
  it('dit qu’aucun appareil n’est abonné au lieu d’annoncer un envoi', async () => {
    etat.appareils = 0
    expect((await appeler(ok)).status).toBe(409)
    expect(etat.notifier).not.toHaveBeenCalled()
  })
  it('refuse un texte vide ou trop long', async () => {
    expect((await appeler({ titre: ' ', texte: 'a' })).status).toBe(400)
    expect((await appeler({ titre: 'a', texte: 'a'.repeat(151) })).status).toBe(400)
  })
})
