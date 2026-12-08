import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

// Cloisonnement entre entreprises : un manager ne peut ni modifier ni supprimer l'employé d'une autre
// entreprise. Le membre est relu filtré sur le washer_id du manager ; introuvable → 404, aucune écriture.

const supprimerCompte = vi.fn(async () => ({ error: null }))
const majMotDePasse = vi.fn(async () => ({ error: null }))
const filtres: Array<[string, unknown]> = []
const miseAJour: Array<{ table: string; valeurs: unknown }> = []
let membreTrouve: { id: string; user_id: string } | null = null
let rdvALiberer: Array<{ id: string }> = []

const admin = {
  auth: { admin: { deleteUser: supprimerCompte, updateUserById: majMotDePasse } },
  from: (table: string) => {
    let lecture = false
    const chaine: Record<string, unknown> = {
      select: () => { lecture = true; return chaine },
      update: (valeurs: unknown) => { miseAJour.push({ table, valeurs }); return chaine },
      delete: () => chaine,
      eq: (champ: string, valeur: unknown) => { filtres.push([champ, valeur]); return chaine },
      not: () => chaine,
      gte: () => chaine,
      in: () => chaine,
      limit: () => chaine,
      maybeSingle: async () => ({ data: membreTrouve }),
      // Lecture de `bookings` (rendez-vous à libérer) ou écriture : une promesse qui rend { data, error }.
      then: (ok: (v: unknown) => unknown) => ok({ data: table === 'bookings' && lecture ? rdvALiberer : null, error: null }),
    }
    return chaine
  },
}

vi.mock('@/lib/requireManager', () => ({
  requireManager: async () => ({ ok: true, ctx: { admin, washerId: 'entreprise-A' } }),
}))

import { PATCH, DELETE } from './route'

const ctx = { params: Promise.resolve({ id: '11111111-1111-4111-8111-111111111111' }) }
const requete = (corps?: unknown) => new NextRequest('http://localhost/api/equipe/membres/11111111-1111-4111-8111-111111111111', {
  method: 'PATCH', body: corps ? JSON.stringify(corps) : undefined,
})

beforeEach(() => { supprimerCompte.mockClear(); majMotDePasse.mockClear(); filtres.length = 0; miseAJour.length = 0; membreTrouve = null; rdvALiberer = [] })

describe('/api/equipe/membres/[id]', () => {
  it('cherche le membre filtré sur l’entreprise du manager', async () => {
    await DELETE(requete(), ctx)
    expect(filtres).toContainEqual(['washer_id', 'entreprise-A'])
    expect(filtres).toContainEqual(['id', '11111111-1111-4111-8111-111111111111'])
  })

  it('DELETE : membre d’une autre entreprise → 404, aucun compte supprimé', async () => {
    membreTrouve = null
    const r = await DELETE(requete(), ctx)
    expect(r.status).toBe(404)
    expect(supprimerCompte).not.toHaveBeenCalled()
  })

  it('PATCH : membre d’une autre entreprise → 404, mot de passe inchangé', async () => {
    membreTrouve = null
    const r = await PATCH(requete({ motDePasse: 'nouveaumdp1' }), ctx)
    expect(r.status).toBe(404)
    expect(majMotDePasse).not.toHaveBeenCalled()
  })

  it('identifiant qui n’est pas un UUID → 404 sans toucher la base', async () => {
    const mauvais = { params: Promise.resolve({ id: 'pas-un-uuid' }) }
    expect((await DELETE(requete(), mauvais)).status).toBe(404)
    expect((await PATCH(requete({ actif: false }), mauvais)).status).toBe(404)
    expect(filtres).toHaveLength(0)
    expect(supprimerCompte).not.toHaveBeenCalled()
  })

  it('PATCH : refuse un mot de passe trop court (400)', async () => {
    membreTrouve = { id: '11111111-1111-4111-8111-111111111111', user_id: 'u9' }
    const r = await PATCH(requete({ motDePasse: 'court' }), ctx)
    expect(r.status).toBe(400)
    expect(majMotDePasse).not.toHaveBeenCalled()
  })

  it('DELETE : supprime le compte de connexion du bon employé', async () => {
    membreTrouve = { id: '11111111-1111-4111-8111-111111111111', user_id: 'u9' }
    const r = await DELETE(requete(), ctx)
    expect(r.status).toBe(200)
    expect(supprimerCompte).toHaveBeenCalledWith('u9')
  })

  it('DELETE : les rendez-vous à venir du laveur repassent en « Non attribué » avant la suppression', async () => {
    membreTrouve = { id: '11111111-1111-4111-8111-111111111111', user_id: 'u9' }
    rdvALiberer = [{ id: 'r1' }, { id: 'r2' }]
    const r = await DELETE(requete(), ctx)
    expect(r.status).toBe(200)
    expect(miseAJour).toContainEqual({ table: 'bookings', valeurs: { assigned_member_id: null } })
    expect(supprimerCompte).toHaveBeenCalledWith('u9')
  })

  it('DELETE : un laveur sans rendez-vous à venir ne touche à aucune réservation', async () => {
    membreTrouve = { id: '11111111-1111-4111-8111-111111111111', user_id: 'u9' }
    await DELETE(requete(), ctx)
    expect(miseAJour.filter(m => m.table === 'bookings')).toHaveLength(0)
  })

  it('PATCH : enregistre une couleur de la palette', async () => {
    membreTrouve = { id: '11111111-1111-4111-8111-111111111111', user_id: 'u9' }
    const r = await PATCH(requete({ couleur: '#2563EB' }), ctx)
    expect(r.status).toBe(200)
    expect(miseAJour).toContainEqual({ table: 'washer_members', valeurs: { couleur: '#2563eb' } })
  })

  it('PATCH : null remet la couleur automatique', async () => {
    membreTrouve = { id: '11111111-1111-4111-8111-111111111111', user_id: 'u9' }
    const r = await PATCH(requete({ couleur: null }), ctx)
    expect(r.status).toBe(200)
    expect(miseAJour).toContainEqual({ table: 'washer_members', valeurs: { couleur: null } })
  })

  it('PATCH : refuse une couleur hors palette (400), rien n’est écrit', async () => {
    membreTrouve = { id: '11111111-1111-4111-8111-111111111111', user_id: 'u9' }
    const r = await PATCH(requete({ couleur: 'url(javascript:alert(1))' }), ctx)
    expect(r.status).toBe(400)
    expect(miseAJour).toHaveLength(0)
  })
})
