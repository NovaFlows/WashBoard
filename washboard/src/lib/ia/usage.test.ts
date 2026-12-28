import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fauxAdmin } from './fauxAdmin.test-aide'
import { BUDGET_JOUR, ajouterUsage, coutReponse, jourUsage, lireUsage, pourcentage, usagePourEcran } from './usage'

const w = (id: string, plan = 'starter') => ({ id, plan, subscription_status: 'active', grandfathered: false })
let tables: Record<string, Record<string, unknown>[]>
beforeEach(() => { tables = { usage_equipe_ia: [{ washer_id: 'a', jour: '2026-12-28', montant: 25_000 }] } })

describe('limite d’utilisation de « Mon équipe »', () => {
  it('compte ce que la réponse coûte vraiment', () => {
    expect(coutReponse({ input_tokens: 1000, output_tokens: 400, cache_creation_input_tokens: 16_000, cache_read_input_tokens: 0 })).toBe(100 + 200 + 2000)
    expect(coutReponse({ input_tokens: 1000, output_tokens: 400, cache_read_input_tokens: 16_000 })).toBe(100 + 200 + 160)
    expect(coutReponse({ input_tokens: 200_000, output_tokens: 0 })).toBe(100_000)
  })
  it('en pourcentage de l’offre', () => {
    expect([0, 1, 25_000, 49_999, 50_000, 90_000].map(x => pourcentage(x, 'starter'))).toEqual([0, 1, 50, 99, 100, 100])
    expect(pourcentage(0, 'decouverte')).toBe(100)
    expect(BUDGET_JOUR.starter < BUDGET_JOUR.pro && BUDGET_JOUR.pro < BUDGET_JOUR.business).toBe(true)
    expect(usagePourEcran(25_000, w('a'))).toEqual({ pourcent: 50, plusHaut: true })
    expect(usagePourEcran(75_000, w('a', 'pro'))).toEqual({ pourcent: 50, plusHaut: false })
  })
  it('le jour est celui du laveur', () => {
    const minuitPasseAParis = Date.parse('2026-12-28T23:30:00Z')
    expect([jourUsage(minuitPasseAParis, 'Europe/Paris'), jourUsage(minuitPasseAParis, 'America/Cayenne')]).toEqual(['2026-12-29', '2026-12-28'])
  })
  it('lit le total de CE laveur, CE jour', async () => {
    const admin = fauxAdmin(tables)
    expect(await lireUsage(admin, w('a'), '2026-12-28')).toBe(25_000)
    expect(await lireUsage(admin, w('a'), '2026-12-29')).toBe(0)
    expect(await lireUsage(admin, w('b'), '2026-12-28')).toBe(0)
  })
  it('l’addition est faite par la base', async () => {
    const rpc = vi.fn(async () => ({ data: 26_000, error: null }))
    expect(await ajouterUsage({ ...fauxAdmin(tables), rpc } as never, w('a'), '2026-12-28', 1000)).toBe(26_000)
    expect(rpc).toHaveBeenCalledWith('ajouter_usage_equipe', { p_washer_id: 'a', p_jour: '2026-12-28', p_montant: 1000 })
  })
  it.each([['pas encore créée', 'PGRST202'], ['en panne', 'XX000']])('table %s : la limite tient quand même', async (_, code) => {
    const id = `m-${code}`, admin = { ...fauxAdmin(tables, ['usage_equipe_ia']), rpc: async () => ({ data: null, error: { code, message: 'x' } }) } as never
    await ajouterUsage(admin, w(id), '2026-12-28', 30_000)
    expect(await ajouterUsage(admin, w(id), '2026-12-28', 30_000)).toBe(60_000)
    expect(await lireUsage(admin, w(id), '2026-12-28')).toBe(60_000)
    // Les vieux jours ne restent pas en mémoire.
    await ajouterUsage(admin, w(id), '2026-12-31', 1)
    expect(await lireUsage(admin, w(id), '2026-12-28')).toBe(0)
  })
})
