import { describe, expect, it } from 'vitest'
import { AGENTS_IA } from './agents'

describe('Le travail de chaque collègue', () => {
  it('huit collègues, chacun avec ses étapes numérotées', () => {
    expect(AGENTS_IA).toHaveLength(8)
    expect(new Set(AGENTS_IA.map(a => a.id)).size).toBe(8)
    for (const a of AGENTS_IA) expect(a.etapes.map(e => e.slice(0, 3)), a.id).toEqual(a.etapes.map((_, i) => `${i + 1}. `))
  })
})
