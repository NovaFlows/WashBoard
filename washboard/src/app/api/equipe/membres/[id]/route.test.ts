import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

// Cloisonnement entre entreprises : un manager ne peut ni modifier ni supprimer l'employé d'une autre
// entreprise. Le membre est relu filtré sur le washer_id du manager ; introuvable → 404, aucune écriture.

const supprimerCompte = vi.fn(async () => ({ error: null }))
const majMotDePasse = vi.fn(async () => ({ error: null }))
const filtres: Array<[string, unknown]> = []
let membreTrouve: { id: string; user_id: string } | null = null

const admin = {
  auth: { admin: { deleteUser: supprimerCompte, updateUserById: majMotDePasse } },
  from: () => {
    const chaine: Record<string, unknown> = {
      select: () => chaine,
      update: () => chaine,
      delete: () => chaine,
      eq: (champ: string, valeur: unknown) => { filtres.push([champ, valeur]); return chaine },
      maybeSingle: async () => ({ data: membreTrouve }),
      then: (ok: (v: unknown) => unknown) => ok({ error: null }),
    }
    return chaine
  },
}

vi.mock('@/lib/requireManager', () => ({
  requireManager: async () => ({ ok: true, ctx: { admin, washerId: 'entreprise-A' } }),
}))

import { PATCH, DELETE } from './route'

const ctx = { params: Promise.resolve({ id: 'membre-1' }) }
const requete = (corps?: unknown) => new NextRequest('http://localhost/api/equipe/membres/membre-1', {
  method: 'PATCH', body: corps ? JSON.stringify(corps) : undefined,
})

beforeEach(() => { supprimerCompte.mockClear(); majMotDePasse.mockClear(); filtres.length = 0; membreTrouve = null })

describe('/api/equipe/membres/[id]', () => {
  it('cherche le membre filtré sur l’entreprise du manager', async () => {
    await DELETE(requete(), ctx)
    expect(filtres).toContainEqual(['washer_id', 'entreprise-A'])
    expect(filtres).toContainEqual(['id', 'membre-1'])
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

  it('PATCH : refuse un mot de passe trop court (400)', async () => {
    membreTrouve = { id: 'membre-1', user_id: 'u9' }
    const r = await PATCH(requete({ motDePasse: 'court' }), ctx)
    expect(r.status).toBe(400)
    expect(majMotDePasse).not.toHaveBeenCalled()
  })

  it('DELETE : supprime le compte de connexion du bon employé', async () => {
    membreTrouve = { id: 'membre-1', user_id: 'u9' }
    const r = await DELETE(requete(), ctx)
    expect(r.status).toBe(200)
    expect(supprimerCompte).toHaveBeenCalledWith('u9')
  })
})
