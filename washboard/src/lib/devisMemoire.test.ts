import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { demandeEnvoyee, ongletDevisOuvert, retenirDemande, retenirOnglet } from './devisMemoire'

const D = { resume: 'Voiture · 2 photos', adresse: '12 rue des Lilas, Cergy', email: 'julie@exemple.fr', le: '2026-12-24T09:00:00.000Z' }

describe('devisMemoire', () => {
  let coffre: Map<string, string>
  beforeEach(() => {
    coffre = new Map()
    vi.stubGlobal('window', { sessionStorage: {
      getItem: (c: string) => coffre.get(c) ?? null,
      setItem: (c: string, v: string) => { coffre.set(c, v) },
      removeItem: (c: string) => { coffre.delete(c) },
    } })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('retrouve l’onglet et la demande après un rechargement, laveur par laveur', () => {
    retenirOnglet('a', true); retenirDemande('a', D)
    expect(ongletDevisOuvert('a')).toBe(true)
    expect(demandeEnvoyee('a')).toEqual(D)
    expect(ongletDevisOuvert('b')).toBe(false)
    expect(demandeEnvoyee('b')).toBeNull()
  })
  it('oublie quand on revient à la réservation ou qu’on refait une demande', () => {
    retenirOnglet('a', true); retenirDemande('a', D)
    retenirOnglet('a', false); retenirDemande('a', null)
    expect(coffre.size).toBe(0)
  })
  it('ignore un contenu abîmé', () => {
    for (const v of ['{', 'null', '{"resume":"x"}', JSON.stringify({ ...D, le: 'hier' })]) {
      coffre.set('wb-devis-envoyee-a', v)
      expect(demandeEnvoyee('a')).toBeNull()
    }
  })
  it('ne casse pas la page si le stockage est interdit', () => {
    vi.stubGlobal('window', { get sessionStorage() { throw new Error('interdit') } })
    expect(() => retenirDemande('a', D)).not.toThrow()
    expect(demandeEnvoyee('a')).toBeNull()
  })
})
