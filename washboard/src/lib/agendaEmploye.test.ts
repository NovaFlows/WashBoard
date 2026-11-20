import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'

// Google Agenda de l'employé : l'événement suit l'attribution, la confirmation, le déplacement et l'annulation ;
// rien ne bloque jamais l'appelant ; sans jeton (ou sans SQL), tout est inerte.

const creer = vi.fn(async (..._args: unknown[]) => 'evt-nouveau' as string | null)
const modifier = vi.fn(async (..._args: unknown[]) => undefined)
const supprimer = vi.fn(async (..._args: unknown[]) => undefined)
vi.mock('./google-calendar', () => ({
  createCalendarEvent: (...a: unknown[]) => creer(...a),
  patchCalendarEvent: (...a: unknown[]) => modifier(...a),
  deleteCalendarEvent: (...a: unknown[]) => supprimer(...a),
}))

import {
  synchroniserAttribution, evenementApresConfirmation, evenementApresAnnulation, evenementApresDeplacement, evenementPourMembre,
} from './agendaEmploye'

type Rdv = Record<string, unknown>
let rdv: Rdv | null = null
let jetons: Record<string, string | null> = {}
let erreurJeton: { code: string } | null = null
const ecritures: Array<{ table: string; valeurs: Record<string, unknown>; filtres: Array<[string, unknown]> }> = []

function admin(): SupabaseClient {
  return {
    from: (table: string) => {
      let membreId = ''
      let ecriture: Record<string, unknown> | null = null
      const filtres: Array<[string, unknown]> = []
      const chaine: Record<string, unknown> = {
        select: () => chaine,
        update: (valeurs: Record<string, unknown>) => { ecriture = valeurs; return chaine },
        eq: (champ: string, valeur: unknown) => { filtres.push([champ, valeur]); if (champ === 'id') membreId = String(valeur); return chaine },
        maybeSingle: async () => {
          if (table === 'bookings') return { data: rdv, error: null }
          return erreurJeton ? { data: null, error: erreurJeton } : { data: { google_refresh_token: jetons[membreId] ?? null }, error: null }
        },
        then: (ok: (v: unknown) => unknown) => {
          if (ecriture) ecritures.push({ table, valeurs: ecriture, filtres })
          return ok({ error: null })
        },
      }
      return chaine
    },
  } as unknown as SupabaseClient
}

const base: Rdv = {
  id: 'r1', status: 'confirmed', client_name: 'Julie Dupont', client_phone: '0600000000', address: '8 rue des Lilas',
  scheduled_at: '2026-11-21T11:00:00.000Z', ends_at: '2026-11-21T12:00:00.000Z', services: { name: 'Lavage entier', duration_minutes: 60 },
  assigned_member_id: null, member_google_event_id: null,
}

beforeEach(() => {
  creer.mockClear(); modifier.mockClear(); supprimer.mockClear()
  creer.mockResolvedValue('evt-nouveau')
  rdv = { ...base }
  jetons = { m1: 'jeton-m1', m2: 'jeton-m2' }
  erreurJeton = null
  ecritures.length = 0
})

describe('evenementPourMembre', () => {
  it('donne ce qu’il faut pour y aller, sans prix ni e-mail', () => {
    const e = evenementPourMembre(base as never)
    expect(e.summary).toContain('Lavage entier')
    expect(e.summary).toContain('Julie Dupont')
    expect(e.location).toBe('8 rue des Lilas')
    expect(e.description).toContain('0600000000')
    expect(JSON.stringify(e)).not.toMatch(/€|@/)
  })
})

describe('synchroniserAttribution', () => {
  it('crée l’événement dans l’agenda du nouveau laveur (rendez-vous confirmé) et en garde l’identifiant', async () => {
    await synchroniserAttribution(admin(), 'w1', 'r1', null, 'm1')
    expect(creer).toHaveBeenCalledTimes(1)
    expect(creer.mock.calls[0][0]).toBe('jeton-m1')
    expect(ecritures.find(e => e.valeurs.member_google_event_id === 'evt-nouveau')).toBeTruthy()
  })

  it('rendez-vous pas encore confirmé : aucun événement', async () => {
    rdv = { ...base, status: 'pending' }
    await synchroniserAttribution(admin(), 'w1', 'r1', null, 'm1')
    expect(creer).not.toHaveBeenCalled()
  })

  it('laveur sans Google Agenda relié : rien n’est créé', async () => {
    jetons = { m1: null }
    await synchroniserAttribution(admin(), 'w1', 'r1', null, 'm1')
    expect(creer).not.toHaveBeenCalled()
  })

  it('réattribution : l’événement de l’ancien laveur est supprimé, celui du nouveau créé', async () => {
    rdv = { ...base, assigned_member_id: 'm1', member_google_event_id: 'evt-ancien' }
    await synchroniserAttribution(admin(), 'w1', 'r1', 'm1', 'm2')
    expect(supprimer).toHaveBeenCalledWith('jeton-m1', 'evt-ancien')
    expect(creer.mock.calls[0][0]).toBe('jeton-m2')
  })

  it('retrait de l’attribution : l’événement disparaît, rien n’est recréé', async () => {
    rdv = { ...base, assigned_member_id: 'm1', member_google_event_id: 'evt-ancien' }
    await synchroniserAttribution(admin(), 'w1', 'r1', 'm1', null)
    expect(supprimer).toHaveBeenCalledWith('jeton-m1', 'evt-ancien')
    expect(creer).not.toHaveBeenCalled()
    expect(ecritures.find(e => e.valeurs.member_google_event_id === null)).toBeTruthy()
  })

  it('même laveur : aucun appel Google', async () => {
    await synchroniserAttribution(admin(), 'w1', 'r1', 'm1', 'm1')
    expect(creer).not.toHaveBeenCalled()
    expect(supprimer).not.toHaveBeenCalled()
  })

  it('colonne absente (SQL pas passé) : inerte, sans erreur', async () => {
    erreurJeton = { code: '42703' }
    await expect(synchroniserAttribution(admin(), 'w1', 'r1', null, 'm1')).resolves.toBeUndefined()
    expect(creer).not.toHaveBeenCalled()
  })

  it('panne Google : l’appelant n’est jamais bloqué', async () => {
    creer.mockRejectedValue(new Error('Google en panne'))
    await expect(synchroniserAttribution(admin(), 'w1', 'r1', null, 'm1')).resolves.toBeUndefined()
  })
})

describe('événement qui suit le rendez-vous', () => {
  it('confirmation : événement créé pour le laveur attribué', async () => {
    rdv = { ...base, assigned_member_id: 'm1' }
    await evenementApresConfirmation(admin(), 'w1', 'r1')
    expect(creer).toHaveBeenCalledTimes(1)
  })

  it('confirmation : pas de doublon si l’événement existe déjà, rien si non attribué', async () => {
    rdv = { ...base, assigned_member_id: 'm1', member_google_event_id: 'deja' }
    await evenementApresConfirmation(admin(), 'w1', 'r1')
    rdv = { ...base }
    await evenementApresConfirmation(admin(), 'w1', 'r1')
    expect(creer).not.toHaveBeenCalled()
  })

  it('annulation : l’événement du laveur est supprimé', async () => {
    rdv = { ...base, assigned_member_id: 'm1', member_google_event_id: 'evt-1' }
    await evenementApresAnnulation(admin(), 'w1', 'r1')
    expect(supprimer).toHaveBeenCalledWith('jeton-m1', 'evt-1')
  })

  it('déplacement : l’événement est déplacé avec le nouvel horaire', async () => {
    rdv = { ...base, assigned_member_id: 'm2', member_google_event_id: 'evt-2' }
    await evenementApresDeplacement(admin(), 'w1', 'r1', '2026-11-22T09:00:00.000Z', '2026-11-22T10:00:00.000Z')
    expect(modifier).toHaveBeenCalledWith('jeton-m2', 'evt-2', { startIso: '2026-11-22T09:00:00.000Z', endIso: '2026-11-22T10:00:00.000Z' })
  })

  it('déplacement sans événement : rien à faire', async () => {
    rdv = { ...base, assigned_member_id: 'm2' }
    await evenementApresDeplacement(admin(), 'w1', 'r1', 'a', 'b')
    expect(modifier).not.toHaveBeenCalled()
  })
})
