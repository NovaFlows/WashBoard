import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// Le logger est mocké : ce qu'on veut vérifier, c'est précisément QU'IL EST
// APPELÉ. C'est l'absence de cet appel qui a laissé une panne de facturation
// Google passer pour « pas de suggestions » pendant neuf jours.
const errors: { event: string; ctx: unknown }[] = []
vi.mock('@/lib/logger', () => ({
  logger: {
    error: (event: string, ctx: unknown) => { errors.push({ event, ctx }) },
    warn: () => {},
    info: () => {},
  },
}))

const { fetchGoogleMaps, fetchPlaces, getMapsApiKey } = await import('./googleMaps')

function repond(body: unknown) {
  vi.stubGlobal('fetch', vi.fn(async () => ({ json: async () => body })))
}

beforeEach(() => {
  errors.length = 0
  vi.unstubAllEnvs()
  vi.stubEnv('GOOGLE_MAPS_API_KEY', 'cle-test')
})
afterEach(() => vi.unstubAllGlobals())

describe('getMapsApiKey', () => {
  it('lit GOOGLE_MAPS_API_KEY', () => {
    expect(getMapsApiKey()).toBe('cle-test')
  })
  it('n’utilise plus l’ancien nom : le repli a été retiré le 2026-09-11', () => {
    vi.stubEnv('GOOGLE_MAPS_API_KEY', '')
    vi.stubEnv('NEXT_PUBLIC_GOOGLE_MAPS_API_KEY', 'ancienne')
    expect(getMapsApiKey()).toBeUndefined()
  })
})

const { etatCleMaps } = await import('./googleMaps')

describe('etatCleMaps', () => {
  it('« presente » dès que le nouveau nom est posé, même si l’ancien subsiste', () => {
    vi.stubEnv('NEXT_PUBLIC_GOOGLE_MAPS_API_KEY', 'ancienne')
    expect(etatCleMaps()).toBe('presente')
  })
  it('« ancien-nom-seulement » : le repli ne peut pas encore être retiré', () => {
    vi.stubEnv('GOOGLE_MAPS_API_KEY', '')
    vi.stubEnv('NEXT_PUBLIC_GOOGLE_MAPS_API_KEY', 'ancienne')
    expect(etatCleMaps()).toBe('ancien-nom-seulement')
  })
  it('« absente » quand aucun des deux noms n’est posé', () => {
    vi.stubEnv('GOOGLE_MAPS_API_KEY', '')
    vi.stubEnv('NEXT_PUBLIC_GOOGLE_MAPS_API_KEY', '')
    expect(etatCleMaps()).toBe('absente')
  })
})

describe('fetchGoogleMaps', () => {
  it('renvoie les données quand Google répond OK', async () => {
    repond({ status: 'OK', predictions: [1, 2] })
    const d = await fetchGoogleMaps<{ status: string; predictions: number[] }>('https://x?a=1', 'test')
    expect(d?.predictions).toEqual([1, 2])
    expect(errors).toHaveLength(0)
  })

  it('ne signale pas ZERO_RESULTS : c’est une absence de résultat, pas une panne', async () => {
    repond({ status: 'ZERO_RESULTS' })
    const d = await fetchGoogleMaps('https://x?a=1', 'test')
    expect(d).not.toBeNull()
    expect(errors).toHaveLength(0)
  })

  it('signale REQUEST_DENIED — le cas exact de la facturation désactivée', async () => {
    repond({ status: 'REQUEST_DENIED', error_message: 'You must enable Billing' })
    const d = await fetchGoogleMaps('https://x?a=1', 'places.autocomplete')
    expect(d).toBeNull()
    expect(errors).toHaveLength(1)
    expect(errors[0].event).toBe('places.autocomplete.google_error')
    expect(errors[0].ctx).toMatchObject({ status: 'REQUEST_DENIED' })
  })

  it('signale aussi OVER_QUERY_LIMIT', async () => {
    repond({ status: 'OVER_QUERY_LIMIT' })
    expect(await fetchGoogleMaps('https://x?a=1', 'test')).toBeNull()
    expect(errors[0].event).toBe('test.google_error')
  })

  it('signale une clé absente', async () => {
    vi.stubEnv('GOOGLE_MAPS_API_KEY', '')
    vi.stubEnv('NEXT_PUBLIC_GOOGLE_MAPS_API_KEY', '')
    expect(await fetchGoogleMaps('https://x?a=1', 'test')).toBeNull()
    expect(errors[0].event).toBe('test.no_api_key')
  })

  it('signale une panne réseau', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('réseau') }))
    expect(await fetchGoogleMaps('https://x?a=1', 'test')).toBeNull()
    expect(errors[0].event).toBe('test.fetch_failed')
  })

  it('ajoute la clé à l’URL', async () => {
    // Le paramètre est nécessaire au typage de `spy.mock.calls[0][0]`, même
    // s'il n'est pas lu ici : sans lui, TypeScript voit un tuple vide.
    const spy = vi.fn(async (url: string) => ({ json: async () => ({ status: 'OK', url }) }))
    vi.stubGlobal('fetch', spy)
    await fetchGoogleMaps('https://x?a=1', 'test')
    expect(String(spy.mock.calls[0][0])).toContain('key=cle-test')
  })

  it('transmet les options fetch données (ex. la mise en cache) sans rien changer par défaut', async () => {
    // Les deux paramètres sont nécessaires au typage de `spy.mock.calls[0][1]`
    // (même remarque que pour « ajoute la clé à l’URL » ci-dessus).
    const spy = vi.fn(async (url: string, init?: RequestInit) => ({ json: async () => ({ status: 'OK', url, init }) }))
    vi.stubGlobal('fetch', spy)
    await fetchGoogleMaps('https://x?a=1', 'test', { next: { revalidate: 86400 } })
    expect(spy.mock.calls[0][1]).toEqual({ next: { revalidate: 86400 } })

    spy.mockClear()
    await fetchGoogleMaps('https://x?a=1', 'test')
    expect(spy.mock.calls[0][1]).toBeUndefined()
  })
})

describe('fetchPlaces (nouvelle API)', () => {
  const reponse = (status: number, corps: unknown) => {
    const f = vi.fn(async (..._: unknown[]) => new Response(JSON.stringify(corps), { status }))
    vi.stubGlobal('fetch', f)
    return f
  }

  it('envoie la clé et les champs en en-têtes, jamais dans l’adresse', async () => {
    vi.stubEnv('GOOGLE_MAPS_API_KEY', 'cle-test')
    const f = reponse(200, { rating: 5 })
    expect(await fetchPlaces('places/abc', 'rating', 'test', { next: { revalidate: 60 } })).toEqual({ data: { rating: 5 } })
    const [url, init] = f.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('https://places.googleapis.com/v1/places/abc')
    expect(init.headers).toMatchObject({ 'X-Goog-Api-Key': 'cle-test', 'X-Goog-FieldMask': 'rating' })
    expect(errors).toHaveLength(0)
  })

  it('identifiant inconnu ou mal formé : introuvable, et tracé', async () => {
    vi.stubEnv('GOOGLE_MAPS_API_KEY', 'cle-test')
    reponse(404, { error: { status: 'NOT_FOUND', message: 'x' } })
    expect(await fetchPlaces('places/abc', 'id', 'test')).toEqual({ introuvable: true })
    reponse(400, { error: { status: 'INVALID_ARGUMENT', message: 'Not a valid Place ID' } })
    expect(await fetchPlaces('places/abc', 'id', 'test')).toEqual({ introuvable: true })
    expect(errors.map(e => e.event)).toEqual(['test.google_error', 'test.google_error'])
  })

  it('panne, clé refusée ou absente : null, jamais « introuvable »', async () => {
    vi.stubEnv('GOOGLE_MAPS_API_KEY', 'cle-test')
    for (const [status, message] of [[403, 'denied'], [400, 'API key not valid'], [500, 'x']] as const) {
      reponse(status, { error: { status: 'E', message } })
      expect(await fetchPlaces('places/abc', 'id', 'test')).toBeNull()
    }
    vi.stubEnv('GOOGLE_MAPS_API_KEY', '')
    expect(await fetchPlaces('places/abc', 'id', 'test')).toBeNull()
  })
})
