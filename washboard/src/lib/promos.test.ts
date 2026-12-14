import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  choisirDestinataires, controlerTexte, debutDuMois, desinscriptionValide, jetonDesinscription, lienDesinscription,
  PROMO_MESSAGE_MAX, PROMO_SUJET_MAX, type ReservationPromo,
} from './promos'
import { cleClient } from './clientProfile'

const MAINTENANT = new Date('2026-12-09T12:00:00Z')
const rdv = (o: Partial<ReservationPromo> & { client_email: string | null }): ReservationPromo => ({
  client_name: 'Jean Dupont', client_phone: null, scheduled_at: '2026-09-01T10:00:00Z', status: 'done', ...o,
})
const base = { audience: 'tous' as const, maintenant: MAINTENANT, clesRefusees: new Set<string>(), desinscrits: new Set<string>() }

describe('choisirDestinataires', () => {
  it('garde les clients dont la réservation est confirmée ou terminée, une fois par adresse', () => {
    const r = choisirDestinataires([
      rdv({ client_email: 'a@x.fr', scheduled_at: '2026-01-01T10:00:00Z' }),
      rdv({ client_email: 'A@x.fr', scheduled_at: '2026-06-01T10:00:00Z', client_name: 'Alice' }),
      rdv({ client_email: 'b@x.fr', status: 'confirmed' }),
    ], base)
    expect(r).toEqual([{ email: 'a@x.fr', nom: 'Alice' }, { email: 'b@x.fr', nom: 'Jean Dupont' }])
  })

  it('écarte les réservations annulées, en attente, à venir, et les adresses absentes ou invalides', () => {
    const r = choisirDestinataires([
      rdv({ client_email: 'annule@x.fr', status: 'cancelled' }),
      rdv({ client_email: 'attente@x.fr', status: 'pending' }),
      rdv({ client_email: 'futur@x.fr', scheduled_at: '2027-01-01T10:00:00Z' }),
      rdv({ client_email: null }),
      rdv({ client_email: '   ' }),
      rdv({ client_email: 'pas-une-adresse' }),
    ], base)
    expect(r).toEqual([])
  })

  it('écarte la liste de désinscription et les clients « ne plus contacter »', () => {
    const refuse = rdv({ client_email: 'refus@x.fr', client_phone: '0612345678' })
    const r = choisirDestinataires([
      rdv({ client_email: 'stop@x.fr' }), refuse, rdv({ client_email: 'ok@x.fr' }),
    ], { ...base, desinscrits: new Set(['stop@x.fr']), clesRefusees: new Set([cleClient(refuse.client_email, refuse.client_phone)]) })
    expect(r.map(d => d.email)).toEqual(['ok@x.fr'])
  })

  it('ne contacte plus un client sans réservation depuis plus de 36 mois', () => {
    const r = choisirDestinataires([
      rdv({ client_email: 'vieux@x.fr', scheduled_at: '2023-11-01T10:00:00Z' }),
      rdv({ client_email: 'recent@x.fr', scheduled_at: '2023-12-20T10:00:00Z' }),
    ], base)
    expect(r.map(d => d.email)).toEqual(['recent@x.fr'])
  })

  it('« inactifs » garde ceux dont la dernière réservation est plus ancienne que le délai', () => {
    const r = choisirDestinataires([
      rdv({ client_email: 'ancien@x.fr', scheduled_at: '2026-03-01T10:00:00Z' }),
      rdv({ client_email: 'recent@x.fr', scheduled_at: '2026-10-15T10:00:00Z' }),
      // Une vieille réservation ne compte pas si une récente existe pour la même adresse.
      rdv({ client_email: 'recent@x.fr', scheduled_at: '2025-01-01T10:00:00Z' }),
    ], { ...base, audience: 'inactifs', moisInactifs: 6 })
    expect(r.map(d => d.email)).toEqual(['ancien@x.fr'])
  })
})

describe('désinscription signée', () => {
  beforeEach(() => { vi.stubEnv('BOOKING_LINK_SECRET', 'secret-de-test') })
  afterEach(() => { vi.unstubAllEnvs() })

  it('accepte la bonne signature, sans tenir compte de la casse de l’adresse', () => {
    const jeton = jetonDesinscription('Jean@X.fr')!
    expect(desinscriptionValide('jean@x.fr', jeton)).toBe(true)
  })
  it('refuse une autre adresse, un jeton absent ou un jeton de réservation', () => {
    const jeton = jetonDesinscription('jean@x.fr')!
    expect(desinscriptionValide('autre@x.fr', jeton)).toBe(false)
    expect(desinscriptionValide('jean@x.fr', null)).toBe(false)
    expect(desinscriptionValide('jean@x.fr', 'abc')).toBe(false)
  })
  it('sans clé de signature, aucun lien n’est produit', () => {
    vi.stubEnv('BOOKING_LINK_SECRET', '')
    expect(jetonDesinscription('jean@x.fr')).toBeNull()
    expect(lienDesinscription('https://www.washboard.fr', 'jean@x.fr')).toBeNull()
  })
  it('le lien contient l’adresse encodée et le jeton', () => {
    const lien = lienDesinscription('https://www.washboard.fr/', 'Jean+a@x.fr')!
    expect(lien.startsWith('https://www.washboard.fr/desinscription?e=jean%2Ba%40x.fr&t=')).toBe(true)
  })
})

describe('controlerTexte et debutDuMois', () => {
  it('nettoie et borne le texte', () => {
    expect(controlerTexte('  -20 %   ce mois ', 'Bonjour\r\n\r\n\r\n\r\nMerci')).toEqual({ ok: true, sujet: '-20 % ce mois', message: 'Bonjour\n\nMerci' })
  })
  it('refuse l’objet ou le message vide ou trop long', () => {
    expect(controlerTexte('', 'x').ok).toBe(false)
    expect(controlerTexte('x', '   ').ok).toBe(false)
    expect(controlerTexte('x'.repeat(PROMO_SUJET_MAX + 1), 'x').ok).toBe(false)
    expect(controlerTexte('x', 'x'.repeat(PROMO_MESSAGE_MAX + 1)).ok).toBe(false)
  })
  it('le mois civil commence le premier à minuit UTC', () => {
    expect(debutDuMois(new Date('2026-12-09T12:00:00Z'))).toBe('2026-12-01T00:00:00.000Z')
  })
})
