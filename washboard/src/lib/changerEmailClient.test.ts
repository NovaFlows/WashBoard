import { afterEach, describe, expect, it, vi } from 'vitest'
import { demanderChangementEmail } from './changerEmailClient'

afterEach(() => vi.unstubAllGlobals())

describe('demanderChangementEmail', () => {
  it('envoie l’adresse et le mot de passe à la route', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ success: true }) })
    vi.stubGlobal('fetch', fetchMock)
    expect(await demanderChangementEmail('a@b.fr', 'secret')).toEqual({ ok: true })
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/washer/email')
    expect(init.method).toBe('POST')
    expect(JSON.parse(init.body)).toEqual({ email: 'a@b.fr', motDePasse: 'secret' })
  })

  it('rend la phrase du serveur quand la demande est refusée', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, json: async () => ({ error: 'Mot de passe actuel incorrect.' }) }))
    expect(await demanderChangementEmail('a@b.fr', 'faux')).toEqual({ ok: false, message: 'Mot de passe actuel incorrect.' })
  })

  it('rend une phrase générique quand la réponse n’est pas lisible', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, json: async () => { throw new Error('html') } }))
    expect(await demanderChangementEmail('a@b.fr', 'x')).toEqual({ ok: false, message: 'Changement impossible. Réessayez.' })
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, json: async () => ({ error: 42 }) }))
    expect(await demanderChangementEmail('a@b.fr', 'x')).toEqual({ ok: false, message: 'Changement impossible. Réessayez.' })
  })

  it('signale une coupure réseau', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('réseau')))
    expect(await demanderChangementEmail('a@b.fr', 'x')).toEqual({ ok: false, message: 'Changement impossible. Vérifiez votre connexion.' })
  })
})
