import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DonneesAgenda } from './agendaDonnees'

const donnees = (washerId: string) => ({ washerId, bookings: [], unavailabilities: [], services: [], categories: [], teamSize: 1, facturationPrete: true, googleAgendaConnecte: false }) as unknown as DonneesAgenda

describe('agendaMemoire', () => {
  beforeEach(() => { vi.resetModules() })
  afterEach(() => { vi.unstubAllGlobals() })

  it('ne rend la mémoire qu’au laveur qui l’a lue', async () => {
    const m = await import('./agendaMemoire')
    expect(m.agendaEnMemoire('a')).toBeNull()
    m.retenirAgenda(donnees('a'))
    expect(m.agendaEnMemoire('a')?.washerId).toBe('a')
    expect(m.agendaEnMemoire('b')).toBeNull()
  })

  it('deux lectures simultanées ne font qu’une requête', async () => {
    const fetchSimule = vi.fn(async () => ({ ok: true, json: async () => donnees('a') }))
    vi.stubGlobal('fetch', fetchSimule)
    const m = await import('./agendaMemoire')
    const [x, y] = await Promise.all([m.lireAgenda(), m.lireAgenda()])
    expect(fetchSimule).toHaveBeenCalledTimes(1)
    expect(x?.washerId).toBe('a')
    expect(y).toBe(x)
  })

  it('une panne rend null sans lever', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('réseau') }))
    const m = await import('./agendaMemoire')
    expect(await m.lireAgenda()).toBeNull()
  })

  it('la lecture en avance ne s’essaie qu’une fois, même en cas de panne', async () => {
    const fetchSimule = vi.fn(async () => ({ ok: false, json: async () => ({}) }))
    vi.stubGlobal('fetch', fetchSimule)
    const m = await import('./agendaMemoire')
    m.prechargerAgenda()
    await new Promise(r => setTimeout(r, 0))
    m.prechargerAgenda()
    await new Promise(r => setTimeout(r, 0))
    expect(fetchSimule).toHaveBeenCalledTimes(1)
  })
})
