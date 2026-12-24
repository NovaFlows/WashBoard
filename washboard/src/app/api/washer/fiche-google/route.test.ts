import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest, NextResponse } from 'next/server'

const chercherFiches = vi.fn()
const proposerFiches = vi.fn()
vi.mock('@/lib/ficheGoogle', () => ({ chercherFiches, proposerFiches, RECHERCHE_MIN: 3, RECHERCHE_MAX: 100 }))
let connecte = true
let laveur = 'w0'
const table = { select: () => table, eq: () => table, single: async () => ({ data: { name: 'Kooki', phone: '0612345678' }, error: null }) }
vi.mock('@/lib/requireWasher', () => ({
  requireWasher: async () => connecte
    ? { ok: true, ctx: { supabase: { from: () => table }, washerId: laveur } }
    : { ok: false, response: NextResponse.json({ error: 'Non autorisé' }, { status: 401 }) },
}))
const { GET } = await import('./route')
const appeler = (q = '') => GET(new NextRequest(`https://x.test/api/washer/fiche-google${q}`))

beforeEach(() => { connecte = true; laveur = `w${Math.random()}`; chercherFiches.mockReset().mockResolvedValue([]); proposerFiches.mockReset().mockResolvedValue([]) })

describe('GET /api/washer/fiche-google', () => {
  it('refuse sans connexion, sans appeler Google', async () => {
    connecte = false
    expect((await appeler('?q=kooki')).status).toBe(401)
    expect(chercherFiches).not.toHaveBeenCalled()
  })

  it('sans texte : propose d’après la fiche du laveur connecté', async () => {
    await appeler()
    expect(proposerFiches).toHaveBeenCalledWith('Kooki', '0612345678')
  })

  it('avec un texte : cherche ce texte ; trop court ou trop long, Google n’est pas appelé', async () => {
    await appeler('?q=ab')
    await appeler(`?q=${'a'.repeat(101)}`)
    expect(chercherFiches).not.toHaveBeenCalled()
    await appeler('?q=og%20clean')
    expect(chercherFiches).toHaveBeenCalledWith('og clean', '0612345678')
  })

  it('panne de Google : 502 avec une phrase', async () => {
    chercherFiches.mockResolvedValue(null)
    const r = await appeler('?q=kooki')
    expect(r.status).toBe(502)
    expect((await r.json()).error).toMatch(/Google/)
  })

  it('plafonne les recherches d’un même laveur', async () => {
    let dernier = 200
    for (let i = 0; i < 21; i++) dernier = (await appeler('?q=kooki')).status
    expect(dernier).toBe(429)
    expect(chercherFiches).toHaveBeenCalledTimes(20)
  })
})
