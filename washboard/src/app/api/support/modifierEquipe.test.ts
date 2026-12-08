import { describe, it, expect, vi, beforeEach } from 'vitest'

// PATCH des tâches et idées de l'espace équipe : réservé aux membres, saisie validée,
// seuls le texte (et la personne pour une tâche) sont écrits, 404 si l'élément a disparu.

const MEMBRE = '11111111-1111-4111-8111-111111111111'
const ID = '22222222-2222-4222-8222-222222222222'

let utilisateur: { id: string } | null
let reponse: { data: unknown; error: unknown }
const ecritures: { table: string; valeurs: Record<string, unknown>; id: unknown }[] = []

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: utilisateur } }) } }),
}))
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: (table: string) => ({
      update: (valeurs: Record<string, unknown>) => ({
        eq: (_col: string, id: unknown) => {
          ecritures.push({ table, valeurs, id })
          return { select: () => ({ maybeSingle: async () => reponse }) }
        },
      }),
    }),
  }),
}))

const taches = await import('./taches/[id]/route')
const idees = await import('./idees/[id]/route')

function appeler(route: typeof taches | typeof idees, corps: unknown, id = ID) {
  const req = new Request('https://www.washboard.fr/x', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corps) })
  return route.PATCH(req, { params: Promise.resolve({ id }) })
}

beforeEach(() => {
  process.env.SUPPORT_ADMIN_USER_IDS = MEMBRE
  utilisateur = { id: MEMBRE }
  reponse = { data: null, error: null }
  ecritures.length = 0
})

describe('PATCH /api/support/taches/[id]', () => {
  it('modifie le texte et la personne, et rend la tâche à jour', async () => {
    const tache = { id: ID, titre: 'Nouveau texte', assigne_a: 'Yanis', created_at: '2026-12-07' }
    reponse = { data: tache, error: null }
    const res = await appeler(taches, { titre: '  Nouveau texte ', assigne_a: 'Yanis', created_at: '2000-01-01', id: 'autre' })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ tache })
    expect(ecritures).toEqual([{ table: 'taches_equipe', valeurs: { titre: 'Nouveau texte', assigne_a: 'Yanis' }, id: ID }])
  })

  it('refuse une personne hors de l’équipe et un texte vide', async () => {
    expect((await appeler(taches, { titre: 'A', assigne_a: 'Inconnu' })).status).toBe(400)
    expect((await appeler(taches, { titre: '   ', assigne_a: 'Ryan' })).status).toBe(400)
    expect(ecritures).toHaveLength(0)
  })

  it('refuse un non-membre et un visiteur déconnecté', async () => {
    utilisateur = { id: '33333333-3333-4333-8333-333333333333' }
    expect((await appeler(taches, { titre: 'A', assigne_a: 'Ryan' })).status).toBe(401)
    utilisateur = null
    expect((await appeler(taches, { titre: 'A', assigne_a: 'Ryan' })).status).toBe(401)
    expect(ecritures).toHaveLength(0)
  })

  it('404 si la tâche n’existe plus ou si l’identifiant est invalide', async () => {
    expect((await appeler(taches, { titre: 'A', assigne_a: 'Ryan' })).status).toBe(404)
    expect((await appeler(taches, { titre: 'A', assigne_a: 'Ryan' }, 'pas-un-uuid')).status).toBe(404)
  })

  it('500 sur une erreur d’écriture, 503 si la table manque', async () => {
    reponse = { data: null, error: { code: 'XX000' } }
    expect((await appeler(taches, { titre: 'A', assigne_a: 'Ryan' })).status).toBe(500)
    reponse = { data: null, error: { code: '42P01' } }
    expect((await appeler(taches, { titre: 'A', assigne_a: 'Ryan' })).status).toBe(503)
  })
})

describe('PATCH /api/support/taches/[id] — « En cours »', () => {
  it('marque en cours avec l’heure, sans toucher au texte ni à la personne', async () => {
    reponse = { data: { id: ID, en_cours_depuis: '2026-12-08T10:00:00Z' }, error: null }
    const res = await appeler(taches, { en_cours: true })
    expect(res.status).toBe(200)
    expect(ecritures).toHaveLength(1)
    expect(Object.keys(ecritures[0].valeurs)).toEqual(['en_cours_depuis'])
    expect(typeof ecritures[0].valeurs.en_cours_depuis).toBe('string')
  })

  it('remet à « pas commencée »', async () => {
    reponse = { data: { id: ID, en_cours_depuis: null }, error: null }
    expect((await appeler(taches, { en_cours: false })).status).toBe(200)
    expect(ecritures[0].valeurs).toEqual({ en_cours_depuis: null })
  })

  it('refuse autre chose qu’un booléen', async () => {
    expect((await appeler(taches, { en_cours: 'oui' })).status).toBe(400)
    expect(ecritures).toHaveLength(0)
  })

  it('503 tant que la colonne n’existe pas en base', async () => {
    reponse = { data: null, error: { code: '42703' } }
    const res = await appeler(taches, { en_cours: true })
    expect(res.status).toBe(503)
    expect((await res.json()).error).toMatch(/pas encore activé/)
  })

  it('refuse un non-membre', async () => {
    utilisateur = null
    expect((await appeler(taches, { en_cours: true })).status).toBe(401)
    expect(ecritures).toHaveLength(0)
  })
})

describe('PATCH /api/support/idees/[id]', () => {
  it('modifie le texte seul et rend l’idée à jour', async () => {
    const idee = { id: ID, titre: 'Idée revue', created_at: '2026-11-15' }
    reponse = { data: idee, error: null }
    const res = await appeler(idees, { titre: ' Idée revue ', assigne_a: 'Ryan' })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ idee })
    expect(ecritures).toEqual([{ table: 'idees_equipe', valeurs: { titre: 'Idée revue' }, id: ID }])
  })

  it('refuse un texte vide ou trop long', async () => {
    expect((await appeler(idees, { titre: '' })).status).toBe(400)
    expect((await appeler(idees, { titre: 'x'.repeat(201) })).status).toBe(400)
    expect(ecritures).toHaveLength(0)
  })

  it('refuse un non-membre, 404 si l’idée a disparu', async () => {
    utilisateur = { id: '33333333-3333-4333-8333-333333333333' }
    expect((await appeler(idees, { titre: 'A' })).status).toBe(401)
    utilisateur = { id: MEMBRE }
    expect((await appeler(idees, { titre: 'A' })).status).toBe(404)
  })
})
