import { describe, it, expect, vi, beforeEach } from 'vitest'

// L'IA de Wash-E : la route ne fait confiance à rien de ce qui vient du modèle (décision et lien vérifiés) et se tait proprement quand elle ne peut pas répondre.

let auth: { ok: true; ctx: { supabase: unknown; washerId: string } } | { ok: false; response: Response }
let slug: string | null
let appel: ((args: Record<string, unknown>) => unknown) | null

vi.mock('@/lib/requireWasher', () => ({ requireWasher: async () => auth }))
vi.mock('@anthropic-ai/sdk', () => ({
  default: class { messages = { create: async (a: Record<string, unknown>) => appel!(a) } },
}))

const { POST } = await import('./route')

const supabase = { from: () => ({ select: () => ({ eq: () => ({ single: async () => ({ data: slug ? { slug } : null }) }) }) }) }
let compteur = 0
const requete = (corps: unknown) =>
  new Request('https://www.washboard.fr/api/wash-e/repondre', { method: 'POST', body: JSON.stringify(corps) }) as unknown as Parameters<typeof POST>[0]
const modele = (decision: string, reponse: string, extra: Record<string, unknown> = {}) => ({
  stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify({ decision, reponse }) }],
  usage: { input_tokens: 20, output_tokens: 30, cache_read_input_tokens: 9000, cache_creation_input_tokens: 0 }, ...extra,
})

beforeEach(() => {
  compteur += 1
  auth = { ok: true, ctx: { supabase, washerId: `w-${compteur}` } }
  slug = 'autonettoyage'
  appel = () => modele('repondre', 'Voici [vos horaires](/dashboard/parametres/horaires).')
  process.env.ANTHROPIC_API_KEY = 'cle-de-test'
})

describe('POST /api/wash-e/repondre', () => {
  it('répond avec la décision et le texte du modèle', async () => {
    const res = await POST(requete({ question: 'comment changer mes horaires ?', page: '/dashboard', offre: 'Pro' }))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ decision: 'repondre', reponse: 'Voici [vos horaires](/dashboard/parametres/horaires).' })
  })
  it('appelle Haiku, guide en cache, réflexion adaptative, sortie structurée', async () => {
    let args: Record<string, unknown> = {}
    appel = a => { args = a; return modele('repondre', 'ok') }
    await POST(requete({ question: 'bonjour' }))
    expect(args.model).toBe('claude-haiku-5-5')
    expect(args.thinking).toBeUndefined()
    expect(JSON.stringify(args.output_config)).toContain('medium')
    expect(JSON.stringify(args.system)).toContain('"cache_control":{"type":"ephemeral"}')
    expect(JSON.stringify(args.output_config)).toContain('json_schema')
  })
  it('un lien inventé par le modèle devient du texte simple', async () => {
    appel = () => modele('repondre', 'Allez [ici](https://pirate.example).')
    expect((await (await POST(requete({ question: 'q' }))).json()).reponse).toBe('Allez ici.')
  })
  it('refuse un compte qui n’est pas dans la liste ouverte', async () => {
    slug = 'un-autre-laveur'
    expect((await POST(requete({ question: 'q' }))).status).toBe(403)
  })
  it('503 sans clé : l’écran retombe sur la recherche dans le guide', async () => {
    delete process.env.ANTHROPIC_API_KEY
    expect((await POST(requete({ question: 'q' }))).status).toBe(503)
  })
  it('exige la connexion', async () => {
    auth = { ok: false, response: new Response(null, { status: 401 }) }
    expect((await POST(requete({ question: 'q' }))).status).toBe(401)
  })
  it('refuse une question vide ou trop longue', async () => {
    expect((await POST(requete({ question: '  ' }))).status).toBe(400)
    expect((await POST(requete({ question: 'x'.repeat(501) }))).status).toBe(400)
  })
  it('502 quand le modèle refuse, s’arrête en route, répond de travers ou plante', async () => {
    appel = () => modele('repondre', 'x', { stop_reason: 'refusal' })
    expect((await POST(requete({ question: 'q' }))).status).toBe(502)
    appel = () => modele('inventee', 'x')
    expect((await POST(requete({ question: 'q' }))).status).toBe(502)
    appel = () => { throw new Error('réseau') }
    expect((await POST(requete({ question: 'q' }))).status).toBe(502)
  })
  it('limite à 15 questions par 10 minutes et par laveur', async () => {
    const statuts: number[] = []
    for (let i = 0; i < 16; i++) statuts.push((await POST(requete({ question: `q${i}` }))).status)
    expect(statuts.slice(0, 15).every(s => s === 200)).toBe(true)
    expect(statuts[15]).toBe(429)
  })
})
