import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ERREUR_PRESTATION_RESERVEE } from '@/lib/prestation'

// Pendant de `services/route.test.ts` (POST) pour la modification d'une
// prestation existante : même plafond (`DUREE_MAX_MINUTES`), même case
// précise à 800 minutes — c'est en modifiant une prestation existante que la
// durée à 800 min a été constatée sur le compte de test Kooki Clean.

type Reponse = { error?: unknown }

let plan: { updateError: unknown }

const updates: Record<string, unknown>[] = []

const fauxSupabase = {
  from: () => {
    const b: Record<string, unknown> = {}
    const self = () => b
    Object.assign(b, {
      update: (valeurs: Record<string, unknown>) => { updates.push(valeurs); return b },
      delete: self,
      eq: self,
      then: (ok: (v: Reponse) => unknown, ko?: (e: unknown) => unknown) =>
        Promise.resolve({ error: plan.updateError }).then(ok, ko),
    })
    return b
  },
}

vi.mock('@/lib/requireWasher', () => ({
  requireWasher: async () => ({ ok: true, ctx: { supabase: fauxSupabase, washerId: 'washer-1' } }),
}))

const { PATCH, DELETE } = await import('./route')

function requete(body: Record<string, unknown>) {
  return new Request('https://www.washboard.fr/api/services/11111111-1111-4111-8111-111111111111', {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  }) as unknown as Parameters<typeof PATCH>[0]
}

const params = Promise.resolve({ id: '11111111-1111-4111-8111-111111111111' })

beforeEach(() => {
  updates.length = 0
  plan = { updateError: null }
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.spyOn(console, 'log').mockImplementation(() => {})
})

describe('PATCH /api/services/[id] — plafond de durée', () => {
  it('refuse 800 minutes précisément, le cas constaté sur Kooki Clean', async () => {
    const res = await PATCH(requete({ duration_minutes: 800 }), { params })
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toMatch(/480/)
    expect(updates).toHaveLength(0)
  })

  it('refuse 800 minutes envoyées en chaîne, comme le fait le formulaire', async () => {
    const res = await PATCH(requete({ duration_minutes: '800' }), { params })
    expect(res.status).toBe(400)
    expect(updates).toHaveLength(0)
  })

  it('accepte le plafond exact de 480 minutes', async () => {
    const res = await PATCH(requete({ duration_minutes: 480 }), { params })
    expect(res.status).toBe(200)
    expect(updates[0].duration_minutes).toBe(480)
  })

  it('laisse passer une mise à jour qui ne touche pas la durée', async () => {
    const res = await PATCH(requete({ name: 'ez' }), { params })
    expect(res.status).toBe(200)
    expect(updates[0]).not.toHaveProperty('duration_minutes')
  })
})

// Suppression : `bookings.service_id` référence `services(id)` sans `ON DELETE`,
// donc une prestation déjà réservée ne peut pas être supprimée (violation de clé
// étrangère, code Postgres 23503). Avant ces tests la route répondait « Une erreur
// interne est survenue » (500) : le laveur ne savait pas que la prestation était
// simplement utilisée. (`plan.updateError` sert ici de réponse à la suppression.)
const appelSuppression = () =>
  DELETE(
    new Request('https://www.washboard.fr/api/services/11111111-1111-4111-8111-111111111111', { method: 'DELETE' }) as unknown as Parameters<typeof DELETE>[0],
    { params },
  )

describe('DELETE /api/services/[id]', () => {
  it('supprime une prestation sans réservation', async () => {
    const res = await appelSuppression()
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ success: true })
  })

  it('une prestation réservée : 409 avec une phrase claire et un errorId, pas un 500 opaque', async () => {
    plan.updateError = { code: '23503', message: 'violates foreign key constraint "bookings_service_id_fkey"' }
    const res = await appelSuppression()
    expect(res.status).toBe(409)
    const corps = await res.json()
    expect(corps.error).toBe(ERREUR_PRESTATION_RESERVEE)
    expect(typeof corps.errorId).toBe('string')
  })

  it('le détail technique de la base ne fuit pas dans la réponse', async () => {
    plan.updateError = { code: '23503', message: 'violates foreign key constraint "bookings_service_id_fkey"' }
    const corps = JSON.stringify(await (await appelSuppression()).json())
    expect(corps).not.toContain('bookings_service_id_fkey')
  })

  it('toute autre erreur de base reste une erreur interne (500) : seule la clé étrangère est un cas attendu', async () => {
    plan.updateError = { code: '57014', message: 'canceling statement due to statement timeout' }
    const res = await appelSuppression()
    expect(res.status).toBe(500)
    expect((await res.json()).error).toBe('Une erreur interne est survenue.')
  })
})

describe('PATCH /api/services/[id] — durée par type (vehicle_duration_overrides)', () => {
  it('enregistre les durées par type', async () => {
    const res = await PATCH(requete({ vehicle_duration_overrides: { SUV: 90 } }), { params })
    expect(res.status).toBe(200)
    expect(updates[0].vehicle_duration_overrides).toEqual({ SUV: 90 })
  })

  it('enregistre un objet vide (toutes les durées remises à la base)', async () => {
    await PATCH(requete({ vehicle_duration_overrides: {} }), { params })
    expect(updates[0].vehicle_duration_overrides).toEqual({})
  })

  it('ne touche pas la colonne quand le corps ne la contient pas', async () => {
    await PATCH(requete({ name: 'ez' }), { params })
    expect(updates[0]).not.toHaveProperty('vehicle_duration_overrides')
  })

  it('refuse une durée au-delà de 8 h', async () => {
    const res = await PATCH(requete({ vehicle_duration_overrides: { SUV: 800 } }), { params })
    expect(res.status).toBe(400)
    expect(updates).toHaveLength(0)
  })
})

describe('PATCH /api/services/[id] — « Prévenir le client » (lieu_adapte)', () => {
  it.each([true, false])('enregistre le booléen %s', async (valeur) => {
    const res = await PATCH(requete({ lieu_adapte: valeur }), { params })
    expect(res.status).toBe(200)
    expect(updates[0].lieu_adapte).toBe(valeur)
  })

  it('ne touche pas la colonne quand le corps ne la contient pas', async () => {
    await PATCH(requete({ name: 'ez' }), { params })
    expect(updates[0]).not.toHaveProperty('lieu_adapte')
  })

  it.each(['true', 0, null])('refuse une valeur non booléenne : %j', async (valeur) => {
    const res = await PATCH(requete({ lieu_adapte: valeur }), { params })
    expect(res.status).toBe(400)
    expect(updates).toHaveLength(0)
  })
})

describe('PATCH /api/services/[id] — lieu de la prestation (lieu_restreint)', () => {
  it.each(['domicile', 'centre', null])('enregistre %j', async (valeur) => {
    const res = await PATCH(requete({ lieu_restreint: valeur }), { params })
    expect(res.status).toBe(200)
    expect(updates[0].lieu_restreint).toBe(valeur)
  })
  it('ne touche pas la colonne quand le corps ne la contient pas', async () => {
    await PATCH(requete({ name: 'ez' }), { params })
    expect(updates[0]).not.toHaveProperty('lieu_restreint')
  })
  it.each(['ailleurs', 0, true])('refuse %j', async (valeur) => {
    const res = await PATCH(requete({ lieu_restreint: valeur }), { params })
    expect(res.status).toBe(400)
    expect(updates).toHaveLength(0)
  })
})

describe('PATCH /api/services/[id] — heures de début (heures_debut)', () => {
  it('enregistre les heures, triées', async () => {
    const res = await PATCH(requete({ heures_debut: ['16:00', '08:30'] }), { params })
    expect(res.status).toBe(200)
    expect(updates[0].heures_debut).toEqual(['08:30', '16:00'])
  })
  it.each([null, []])('%j : retire la restriction (colonne à null)', async (valeur) => {
    await PATCH(requete({ heures_debut: valeur }), { params })
    expect(updates[0].heures_debut).toBeNull()
  })
  it('ne touche pas la colonne quand le corps ne la contient pas', async () => {
    await PATCH(requete({ name: 'ez' }), { params })
    expect(updates[0]).not.toHaveProperty('heures_debut')
  })
  it.each([['8h30'], '08:30', [true]])('refuse %j', async (valeur) => {
    const res = await PATCH(requete({ heures_debut: valeur }), { params })
    expect(res.status).toBe(400)
    expect(updates).toHaveLength(0)
  })
})

describe('PATCH /api/services/[id] — centres de la prestation (centres_ids)', () => {
  it('enregistre les identifiants', async () => {
    const res = await PATCH(requete({ centres_ids: ['a1'] }), { params })
    expect(res.status).toBe(200)
    expect(updates[0].centres_ids).toEqual(['a1'])
  })
  it.each([null, []])('%j : tous les centres (colonne à null)', async (valeur) => {
    await PATCH(requete({ centres_ids: valeur }), { params })
    expect(updates[0].centres_ids).toBeNull()
  })
  it('ne touche pas la colonne quand le corps ne la contient pas', async () => {
    await PATCH(requete({ name: 'ez' }), { params })
    expect(updates[0]).not.toHaveProperty('centres_ids')
  })
  it.each(['a1', [true]])('refuse %j', async (valeur) => {
    const res = await PATCH(requete({ centres_ids: valeur }), { params })
    expect(res.status).toBe(400)
    expect(updates).toHaveLength(0)
  })
})

describe('PATCH et DELETE /api/services/[id] — entrées mal formées', () => {
  it('identifiant qui n’est pas un UUID : 404, base non interrogée', async () => {
    const mauvais = { params: Promise.resolve({ id: 'pas-un-uuid' }) }
    expect((await PATCH(requete({ name: 'X' }), mauvais)).status).toBe(404)
    expect((await DELETE(new Request('https://www.washboard.fr/api/services/pas-un-uuid', { method: 'DELETE' }) as unknown as Parameters<typeof DELETE>[0], mauvais)).status).toBe(404)
    expect(updates).toHaveLength(0)
  })

  it('JSON invalide ou mauvais types : 400, rien n’est écrit', async () => {
    const brut = new Request('https://www.washboard.fr/api/services/11111111-1111-4111-8111-111111111111', {
      method: 'PATCH', headers: { 'content-type': 'application/json' }, body: 'nope',
    }) as unknown as Parameters<typeof PATCH>[0]
    expect((await PATCH(brut, { params })).status).toBe(400)
    for (const corps of [{ name: { x: 1 } }, { description: 5 }, { price: 'x' }]) {
      expect((await PATCH(requete(corps), { params })).status).toBe(400)
    }
    expect(updates).toHaveLength(0)
  })

  it('un prix envoyé en texte numérique reste accepté', async () => {
    expect((await PATCH(requete({ price: '45' }), { params })).status).toBe(200)
  })
})
