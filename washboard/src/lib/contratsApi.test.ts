import { afterEach, describe, expect, it, vi } from 'vitest'
import { appelContrats } from '@/lib/contratsApi'

const reponse = (corps: unknown, status = 200) => vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(typeof corps === 'string' ? corps : JSON.stringify(corps), { status })))
afterEach(() => vi.unstubAllGlobals())

describe('appelContrats', () => {
  it('lit sans corps, écrit avec un corps JSON', async () => {
    reponse({ ok: 1 })
    expect(await appelContrats('')).toEqual({ ok: 1 })
    expect(fetch).toHaveBeenCalledWith('/api/contrats', { method: 'GET' })
    reponse({ ok: 1 })
    await appelContrats('/c1', 'PUT', { a: 2 })
    expect(fetch).toHaveBeenCalledWith('/api/contrats/c1', expect.objectContaining({ method: 'PUT', body: '{"a":2}' }))
  })
  it('rend la phrase du serveur quand il refuse', async () => {
    reponse({ error: 'Contrat déjà signé.' }, 409)
    await expect(appelContrats('/c1', 'DELETE')).rejects.toThrow('Contrat déjà signé.')
  })
  it('reste lisible sur une page d’erreur ou une panne réseau', async () => {
    reponse('<html>', 500)
    await expect(appelContrats('')).rejects.toThrow('Enregistrement impossible')
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('réseau')))
    await expect(appelContrats('')).rejects.toThrow('Enregistrement impossible')
  })
})
