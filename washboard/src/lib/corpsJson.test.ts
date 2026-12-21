import { describe, expect, it } from 'vitest'
import { corpsJson, introuvable, requeteInvalide } from './corpsJson'

const requete = (corps?: string) => new Request('https://www.washboard.fr/api/x', { method: 'POST', body: corps })

describe('corpsJson', () => {
  it('rend l’objet envoyé', async () => {
    expect(await corpsJson(requete('{"a":1}'))).toEqual({ a: 1 })
  })

  it('rend null pour un corps absent, invalide, un tableau ou une valeur simple', async () => {
    for (const corps of [undefined, '', '{"a":', 'nope', '[]', '[1]', 'null', '12', '"x"', 'true']) {
      expect(await corpsJson(requete(corps))).toBeNull()
    }
  })
})

describe('réponses', () => {
  it('requeteInvalide répond 400, introuvable 404', async () => {
    expect(requeteInvalide().status).toBe(400)
    expect(introuvable().status).toBe(404)
    expect(await requeteInvalide().json()).toEqual({ error: 'Requête invalide' })
  })
})
