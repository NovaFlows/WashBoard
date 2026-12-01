import { describe, it, expect } from 'vitest'
import { telephoneAVerifier } from './telephoneAVerifier'

describe('telephoneAVerifier', () => {
  it('compte récent sans numéro vérifié : à vérifier', () => {
    expect(telephoneAVerifier({ created_at: '2026-11-20T10:00:00Z', telephone_verifie_le: null })).toBe(true)
  })
  it('numéro vérifié : rien à faire', () => {
    expect(telephoneAVerifier({ created_at: '2026-11-20T10:00:00Z', telephone_verifie_le: '2026-11-20T10:05:00Z' })).toBe(false)
  })
  it('compte créé avant le code SMS : jamais bloqué', () => {
    expect(telephoneAVerifier({ created_at: '2026-10-21T18:00:00Z', telephone_verifie_le: null })).toBe(false)
    expect(telephoneAVerifier({ created_at: '2026-09-01T10:00:00Z', telephone_verifie_le: null })).toBe(false)
  })
  it('fiche absente ou illisible : rien à faire (pas de blocage à l’aveugle)', () => {
    expect(telephoneAVerifier(null)).toBe(false)
    expect(telephoneAVerifier({ telephone_verifie_le: null })).toBe(false)
  })
})
