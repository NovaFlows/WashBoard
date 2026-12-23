import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

// Présentation de Wash-E : vue ou non sur ce type d'écran, retenue sur le compte.
let utilisateur: unknown
let lecture: { data: unknown; error: unknown }
const { marquer } = vi.hoisted(() => ({ marquer: vi.fn() }))

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: utilisateur } }) },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => lecture }) }) }),
  }),
}))
vi.mock('@/lib/marquerUneFois', () => ({ marquerUneFois: marquer }))
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }))

const { GET, POST } = await import('./route')

const requete = (appareil: string | null = 'mobile') =>
  new NextRequest(`https://www.washboard.fr/api/washer/wash-e-intro${appareil ? `?appareil=${appareil}` : ''}`)

beforeEach(() => {
  vi.clearAllMocks()
  utilisateur = { id: 'u-1' }
  lecture = { data: { wash_e_intro_mobile_vu_le: null }, error: null }
  marquer.mockResolvedValue({ ok: true })
})

describe('/api/washer/wash-e-intro', () => {
  it('refuse sans session et sans appareil connu', async () => {
    utilisateur = null
    expect((await GET(requete())).status).toBe(401)
    expect((await POST(requete())).status).toBe(401)
    utilisateur = { id: 'u-1' }
    expect((await GET(requete('tablette'))).status).toBe(400)
    expect((await POST(requete(null))).status).toBe(400)
    expect(marquer).not.toHaveBeenCalled()
  })

  it('GET : pas vue tant que la date est vide, vue dès qu’elle est posée', async () => {
    expect(await (await GET(requete())).json()).toEqual({ vue: false })
    lecture = { data: { wash_e_intro_mobile_vu_le: '2026-12-23T10:00:00Z' }, error: null }
    expect(await (await GET(requete())).json()).toEqual({ vue: true })
  })

  it('GET : colonne absente (SQL pas passé) → vue: null, pour que l’écran retombe sur le navigateur', async () => {
    lecture = { data: null, error: { message: 'column does not exist' } }
    expect(await (await GET(requete())).json()).toEqual({ vue: null })
  })

  it('POST : pose la date de CE type d’écran seulement', async () => {
    await POST(requete('ordinateur'))
    expect(marquer).toHaveBeenCalledWith(expect.anything(), 'u-1', 'wash_e_intro_ordinateur_vu_le')
    await POST(requete('mobile'))
    expect(marquer).toHaveBeenLastCalledWith(expect.anything(), 'u-1', 'wash_e_intro_mobile_vu_le')
  })
})
