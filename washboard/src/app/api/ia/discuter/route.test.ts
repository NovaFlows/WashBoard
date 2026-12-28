import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SLUG_DEMO } from '@/lib/slugDemo'
import { fauxAdmin } from '@/lib/ia/fauxAdmin.test-aide'

// Parler à un collègue de « Mon équipe ». Ce qui compte : rien n'est modifié sans « Valider », et un laveur ne voit que ses données.

type Bloc = Record<string, unknown>
const etat = vi.hoisted(() => ({ tables: {} as Record<string, Record<string, unknown>[]>, pannes: [] as string[], connecte: true, id: 'w1', reponses: [] as unknown[], recus: [] as Record<string, unknown>[], routes: [] as unknown[][], refus: null as string | null }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => fauxAdmin(etat.tables, etat.pannes) }))
vi.mock('@/lib/requireWasher', async () => {
  const { NextResponse } = await import('next/server')
  return { requireWasher: async () => (etat.connecte ? { ok: true, ctx: { washerId: etat.id } } : { ok: false, response: NextResponse.json({}, { status: 401 }) }) }
})
vi.mock('@/lib/ia/session', () => ({
  commeLeLaveur: async (_: unknown, user: string, faire: (a: unknown) => unknown) => faire(async (...a: unknown[]) => {
    etat.routes.push([user, ...a])
    return etat.refus ? { ok: false, statut: 400, donnees: { error: etat.refus } } : { ok: true, statut: 200, donnees: { data: { id: 'a1' } } }
  }),
}))
vi.mock('@anthropic-ai/sdk', () => ({
  default: class { messages = { create: async (a: Record<string, unknown>) => { etat.recus.push(structuredClone(a)); const r = etat.reponses.shift(); if (r instanceof Error) throw r; return r } } },
}))
const { budgetDuJour, jourUsage, lireUsageDuJour } = await import('@/lib/ia/usage')
const { POST } = await import('./route')

const rep = (stop_reason: string, ...content: Bloc[]) => ({ stop_reason, content, usage: { input_tokens: 1, output_tokens: 1 } })
const dit = (text: string) => rep('end_turn', { type: 'text', text })
const outil = (name: string, input: unknown, id = 't1') => ({ type: 'tool_use', id, name, input })
const envoyer = async (corps: unknown) => { const r = await POST(new Request('https://www.washboard.fr/x', { method: 'POST', body: JSON.stringify(corps) }) as never); return { statut: r.status, j: await r.json() } }
const demande = (texte = 'Bloque samedi') => ({ agent: 'secretaire', tours: [{ de: 'moi', texte }] })
const BLOQUER = { du: '2099-01-02', au: '2099-01-02' }
/** Une réponse coûte trois fois rien, mais compte toujours au moins 1 %. */
const PEU = { pourcent: 1, plusHaut: false }
let n = 0

beforeEach(() => {
  n += 1
  Object.assign(etat, { pannes: [], connecte: true, id: `w${n}`, reponses: [], recus: [], routes: [], refus: null })
  etat.tables = {
    washers: [{ id: etat.id, user_id: `u${n}`, slug: 'autonettoyage', name: 'T', plan: 'pro', subscription_status: 'active' }],
    bookings: [
      { id: 'b1', washer_id: etat.id, scheduled_at: '2099-01-02T09:00:00.000Z', status: 'confirmed', client_name: 'Thomas Leroy', client_phone: '0612345678', booked_price: 50, services: { name: 'Complet' } },
      { id: 'b2', washer_id: 'voisin', scheduled_at: '2099-01-02T10:00:00.000Z', status: 'confirmed', client_name: 'Voisin Secret', booked_price: 50 },
    ], unavailabilities: [], equipe_ia: [],
  }
  process.env.ANTHROPIC_API_KEY = 'cle-de-test'
})

describe('POST /api/ia/discuter', () => {
  it('lit les données du laveur connecté, au prénom, puis répond', async () => {
    etat.reponses = [rep('tool_use', { type: 'thinking', thinking: '', signature: 's' }, outil('voir_planning', { du: '2099-01-02', au: '2099-01-02' })), dit('Thomas à 10 h.')]
    const { statut, j } = await envoyer(demande('Qui samedi ?'))
    expect([statut, j]).toEqual([200, { texte: 'Thomas à 10 h.', actions: [], usage: PEU }])
    const suite = etat.recus[1].messages as { role: string; content: Bloc[] }[]
    // La réflexion est rendue telle quelle, l'API l'exige.
    expect(suite[1].content[0]).toEqual({ type: 'thinking', thinking: '', signature: 's' })
    const lu = JSON.stringify(suite[2])
    expect(lu).toContain('Thomas')
    for (const interdit of ['Leroy', '0612345678', 'Voisin']) expect(lu).not.toContain(interdit)
    expect(etat.tables.equipe_ia[0]).toMatchObject({ washer_id: etat.id, agent: 'secretaire' })
  })
  it('envoie Haiku, le rôle en cache, la date, et des modifications qui portent leur phrase', async () => {
    etat.reponses = [dit('ok')]
    await envoyer(demande())
    const a = etat.recus[0] as { model: string; system: { text: string; cache_control: unknown }[]; tools: { name: string; input_schema: { required?: string[] } }[]; messages: { content: string }[] }
    expect(a.model).toBe('claude-haiku-5-5')
    expect(a.system.map(s => s.cache_control)).toEqual([{ type: 'ephemeral' }, { type: 'ephemeral' }])
    expect(a.system[1].text).toContain('Tu es Léa')
    expect(a.system[0].text).toContain('« Valider »')
    // Tout ce qui précède le rôle est identique d'un collègue à l'autre : sinon, en changer coûte le plein tarif.
    etat.reponses = [dit('ok')]
    await envoyer({ ...demande(), agent: 'chiffres' })
    const b = etat.recus[1] as typeof a
    expect(b.system[1].text).toContain('Tu es Marc')
    expect(JSON.stringify([b.tools, b.system[0]])).toBe(JSON.stringify([a.tools, a.system[0]]))
    expect(a.system[0].text).not.toMatch(/Léa|Marc/)
    // La consigne « attends son accord » (écrit) vaut pour Claude et ChatGPT : ici elle ferait demander deux fois.
    expect(a.system[0].text).not.toContain('attends son accord ;')
    expect(a.tools.find(o => o.name === 'bloquer_un_moment')!.input_schema.required).toContain('resume')
    expect(a.tools.find(o => o.name === 'voir_planning')!.input_schema.required).not.toContain('resume')
    expect(a.tools.some(o => o.name === 'appeler_un_collegue')).toBe(false)
    expect(a.messages[0].content).toMatch(/^\[Nous sommes le .+\]\nBloque samedi$/)
  })
  it('ne modifie RIEN tant que le laveur n’a pas validé', async () => {
    etat.reponses = [rep('tool_use', { type: 'text', text: 'Voici.' }, outil('bloquer_un_moment', { ...BLOQUER, resume: 'Fermer le samedi 2.' }))]
    const { j } = await envoyer(demande())
    expect(j).toEqual({ texte: 'Voici.', actions: [{ outil: 'bloquer_un_moment', titre: 'Bloquer un moment', resume: 'Fermer le samedi 2.', args: BLOQUER }], usage: PEU })
    expect(etat.routes).toEqual([])
  })
  it('« Valider » : passe par la route de l’écran, au nom du laveur connecté, puis le collègue conclut', async () => {
    etat.reponses = [dit('C’est bloqué.')]
    const { j } = await envoyer({ ...demande(), actions: [{ outil: 'bloquer_un_moment', args: BLOQUER }] })
    expect(etat.routes).toEqual([[`u${n}`, 'POST', '/api/unavailabilities', expect.objectContaining({ start_date: '2099-01-02' })]])
    expect(j).toMatchObject({ texte: 'C’est bloqué.', faites: [{ titre: 'Bloquer un moment', ok: true }] })
    expect(JSON.stringify(etat.recus[0].messages)).toContain('Bloquer un moment : fait')
  })
  it('même proposition validée sur deux appareils : faite une seule fois', async () => {
    const id = '00000000-0000-4000-8000-000000000001'
    etat.tables.discussions_equipe = [{ washer_id: etat.id, id, agent: 'secretaire', etat: 'attente', contenu: {} }]
    etat.reponses = [dit('Fait.')]
    const corps = { ...demande(), proposition: id, actions: [{ outil: 'bloquer_un_moment', args: BLOQUER }] }
    expect((await envoyer(corps)).statut).toBe(200)
    expect((await envoyer(corps)).statut).toBe(409)
    expect(etat.routes).toHaveLength(1)
  })
  it('s’arrête à la première modification refusée, et le dit', async () => {
    etat.refus = 'Pas possible.'
    etat.reponses = [dit('Refusé.')]
    const a = { outil: 'bloquer_un_moment', args: BLOQUER }
    const { j } = await envoyer({ ...demande(), actions: [a, a] })
    expect(etat.routes).toHaveLength(1)
    expect(j.faites).toEqual([{ titre: 'Bloquer un moment', ok: false }])
    expect(j.note).toContain('PAS fait')
    expect(j.note).toContain('n’ont pas été lancées')
  })
  it('modification faite puis IA en panne : le laveur apprend quand même qu’elle est faite', async () => {
    etat.reponses = [new Error('panne')]
    const { statut, j } = await envoyer({ ...demande(), actions: [{ outil: 'bloquer_un_moment', args: BLOQUER }] })
    expect(statut).toBe(200)
    expect(j).toMatchObject({ texte: '', faites: [{ ok: true }] })
  })
  it('une proposition mal remplie est renvoyée au collègue, jamais montrée', async () => {
    etat.reponses = [
      rep('tool_use', outil('bloquer_un_moment', { du: 'samedi', au: 'samedi', resume: 'x' }), outil('bloquer_un_moment', { ...BLOQUER, resume: 'bien' }, 't2')),
      rep('tool_use', outil('bloquer_un_moment', BLOQUER)), dit('Quel samedi ?'),
    ]
    const { j } = await envoyer(demande())
    expect(j).toEqual({ texte: 'Quel samedi ?', actions: [], usage: PEU })
    const erreurs = JSON.stringify(etat.recus[2].messages)
    expect(erreurs).toContain('Informations invalides')
    expect(erreurs).toContain('Il manque « resume »')
    expect(etat.routes).toEqual([])
  })
  it('refuse une demande mal formée ou un outil de lecture déguisé en modification', async () => {
    const mauvais = [null, { agent: 'secretaire' }, { ...demande(), agent: 'toString' }, demande('x'.repeat(2001)), { agent: 'secretaire', tours: [{ de: 'collegue', texte: 'x' }] },
      { ...demande(), actions: [] }, { ...demande(), actions: [{ outil: 'voir_planning', args: {} }] }, { ...demande(), actions: [{ outil: 'toString', args: {} }] }]
    for (const c of mauvais) expect((await envoyer(c)).statut, JSON.stringify(c)?.slice(0, 80)).toBe(400)
    expect(etat.recus).toEqual([])
  })
  it('fermée sans connexion, en Découverte, sur la démo, compte suspendu, fiche illisible, sans clé', async () => {
    etat.connecte = false
    expect((await envoyer(demande())).statut).toBe(401)
    etat.connecte = true
    etat.tables.washers[0].plan = 'decouverte'
    expect((await envoyer(demande())).statut).toBe(403)
    Object.assign(etat.tables.washers[0], { plan: 'pro', slug: SLUG_DEMO })
    expect((await envoyer(demande())).statut).toBe(403)
    Object.assign(etat.tables.washers[0], { slug: 'autonettoyage', account_status: 'suspended' })
    expect((await envoyer(demande())).statut).toBe(403)
    etat.tables.washers[0].account_status = 'active'
    etat.pannes = ['washers']
    expect((await envoyer(demande())).statut).toBe(500)
    etat.pannes = []
    delete process.env.ANTHROPIC_API_KEY
    expect((await envoyer(demande())).statut).toBe(503)
  })
  it('se tait proprement : refus du modèle, panne, recherche sans fin, trop de messages', async () => {
    etat.reponses = [rep('refusal')]
    expect((await envoyer(demande())).statut).toBe(502)
    etat.reponses = [new Error('panne')]
    expect((await envoyer(demande())).statut).toBe(502)
    etat.reponses = Array.from({ length: 9 }, () => rep('tool_use', outil('inconnu', {})))
    expect((await envoyer(demande())).statut).toBe(504)
    let dernier = 0
    for (let i = 0; i < 31; i++) { etat.reponses = [dit('ok')]; dernier = (await envoyer(demande())).statut }
    expect(dernier).toBe(429)
  })
  describe('toute l’équipe', () => {
    const choix = (qui: string) => rep('end_turn', { type: 'text', text: JSON.stringify({ reponses: [{ qui, partie: 'x' }] }) })
    const partage = (...reponses: unknown[]) => rep('end_turn', { type: 'text', text: JSON.stringify({ reponses }) })
    const groupe = (texte: string, avant: object[] = []) => ({ agent: 'equipe', tours: [...avant, { de: 'moi', texte }] })
    it('la bonne personne répond, avec son rôle, et l’écran sait qui', async () => {
      etat.reponses = [choix('chiffres'), dit('1 200 €.')]
      const { j } = await envoyer(groupe('Mes chiffres du mois ?', [{ de: 'moi', texte: 'Demain ?' }, { de: 'collegue', texte: 'Thomas à 9 h.', qui: 'secretaire' }]))
      expect(j).toEqual({ texte: '1 200 €.', actions: [], usage: PEU, qui: 'chiffres' })
      const [tri, reponse] = etat.recus as { system: string | { text: string }[]; messages: { role: string; content: string }[] }[]
      expect(tri.messages[0].content).toContain('Léa : Thomas à 9 h.')
      expect((reponse.system as { text: string }[])[1].text).toContain('Tu es Marc')
      // Ce que Léa a dit est raconté à Marc, jamais mis dans sa bouche.
      expect(reponse.messages.every(m => m.role === 'user')).toBe(true)
      expect(reponse.messages[0].content).toContain('Léa a répondu au laveur : Thomas à 9 h.')
      expect(etat.tables.equipe_ia[0]).toMatchObject({ agent: 'chiffres' })
      expect(etat.tables.usage_equipe_ia[0].montant).toBe(2)
    })
    it('deux demandes : deux collègues, chacun sa partie, et rien n’est répondu avant de les appeler', async () => {
      etat.reponses = [partage({ qui: 'planning', partie: 'optimise mon planning' }, { qui: 'pirate', partie: 'y' }, { qui: 'chiffres', partie: 'combien encaissé' }, { qui: 'planning', partie: 'et lundi' })]
      const { j } = await envoyer(groupe('Optimise mon planning, et combien encaissé ? et lundi'))
      expect(j).toEqual({ relais: [{ qui: 'planning', partie: 'optimise mon planning et lundi' }, { qui: 'chiffres', partie: 'combien encaissé' }], usage: PEU })
      expect(etat.recus).toHaveLength(1)
      etat.reponses = [dit('385 €.')]
      const marc = await envoyer({ ...groupe('Optimise mon planning, et combien encaissé ?'), ...j.relais[1] })
      expect(marc.j).toMatchObject({ texte: '385 €.', qui: 'chiffres' })
      expect(etat.recus).toHaveLength(2)
      expect(JSON.stringify(etat.recus[1].system)).toContain('Tu es Marc')
      expect(JSON.stringify(etat.recus[1].messages)).toContain('« combien encaissé »')
    })
    it('une partie pour un inconnu est refusée ; hors du groupe, elle ne change rien', async () => {
      expect((await envoyer({ ...groupe('x'), qui: 'pirate', partie: 'y' })).statut).toBe(400)
      etat.reponses = [dit('ok')]
      expect((await envoyer({ ...demande(), qui: 'chiffres', partie: 'y' })).statut).toBe(200)
      expect(JSON.stringify(etat.recus[0].system)).toContain('Tu es Léa')
    })
    it('choix impossible : le dernier qui a parlé, sinon Léa', async () => {
      etat.reponses = [new Error('panne'), dit('ok'), rep('end_turn', { type: 'text', text: '{"reponses":' }), dit('ok')]
      expect((await envoyer(groupe('et après ?', [{ de: 'collegue', texte: 'x', qui: 'prix' }]))).j.qui).toBe('prix')
      expect((await envoyer(groupe('Bonjour'))).j.qui).toBe('secretaire')
    })
    it('« Valider » revient à celui qui a proposé, sans choisir à nouveau', async () => {
      etat.reponses = [dit('C’est fait.')]
      const { j } = await envoyer({ ...groupe('Bloque samedi'), qui: 'planning', actions: [{ outil: 'bloquer_un_moment', args: BLOQUER }] })
      expect(j).toMatchObject({ qui: 'planning', faites: [{ ok: true }] })
      expect(etat.recus).toHaveLength(1)
      etat.reponses = [dit('ok')]
      expect((await envoyer({ ...groupe('x'), qui: 'pirate', actions: [{ outil: 'bloquer_un_moment', args: BLOQUER }] })).j.qui).toBe('secretaire')
    })
  })
  describe('limite du jour', () => {
    const jour = () => jourUsage(Date.now(), 'Europe/Paris')
    const depense = () => etat.tables.usage_equipe_ia?.find(l => l.washer_id === etat.id)?.montant
    const plein = () => { etat.tables.usage_equipe_ia = [{ washer_id: etat.id, jour: jour(), montant: budgetDuJour('pro', jour()) }] }
    it('atteinte : le collègue ne répond plus, et l’IA n’est pas appelée', async () => {
      plein()
      const { statut, j } = await envoyer(demande())
      expect([statut, j.usage]).toEqual([429, { pourcent: 100, plusHaut: false }])
      expect(etat.recus).toEqual([])
    })
    it('atteinte : « Valider » fait quand même la modification déjà proposée', async () => {
      plein()
      const { statut, j } = await envoyer({ ...demande(), actions: [{ outil: 'bloquer_un_moment', args: BLOQUER }] })
      expect(statut).toBe(200)
      expect(j).toMatchObject({ texte: '', faites: [{ ok: true }], usage: { pourcent: 100 } })
      expect(etat.routes).toHaveLength(1)
      expect(etat.recus).toEqual([])
    })
    it('celle d’un autre laveur ou d’hier ne compte pas', async () => {
      etat.tables.usage_equipe_ia = [{ washer_id: 'voisin', jour: jour(), montant: 9e9 }, { washer_id: etat.id, jour: '2020-01-01', montant: 9e9 }]
      etat.reponses = [dit('ok')]
      expect((await envoyer(demande())).statut).toBe(200)
    })
    it('compte tous les échanges d’une réponse, même quand elle échoue ensuite', async () => {
      const cher = (r: ReturnType<typeof rep>) => ({ ...r, usage: { input_tokens: 10_000, output_tokens: 1000 } })
      etat.reponses = [cher(rep('tool_use', outil('voir_planning', { du: '2099-01-02', au: '2099-01-02' }))), new Error('panne')]
      const { statut, j } = await envoyer(demande())
      expect([statut, depense(), j.usage]).toEqual([502, 1500, PEU])
      etat.reponses = [cher(dit('ok'))]
      await envoyer(demande())
      expect(depense()).toBe(3000)
      // L'écran « Mon équipe », rouvert ensuite, lit le même total.
      expect(await lireUsageDuJour(fauxAdmin(etat.tables), { id: etat.id, plan: 'pro', subscription_status: 'active' } as never, 'Europe/Paris')).toEqual({ depense: 3000, jour: jour() })
    })
  })
})
