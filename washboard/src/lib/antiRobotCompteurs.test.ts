import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { compteursActifs, refusCompteurs, messageCompteur, demandesEnAttente } from './antiRobotCompteurs'

vi.mock('@/lib/logger', () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }))

const ENV = { ANTIROBOT_COMPTEURS: 'actif', SUPABASE_SERVICE_ROLE_KEY: 'secret-de-test' }
const DEMANDE = { washerId: 'w1', email: 'Jean@Test.fr ', telephone: '06 12 34 56 78', professionnel: false, ip: '1.2.3.4' }

let tables: Record<string, { data: unknown; error: unknown }>
let lus: string[]
let ecrits: string[]

function faux(): SupabaseClient {
  const builder = (table: string) => {
    const b: Record<string, unknown> = {}
    const self = () => b
    Object.assign(b, {
      select: () => { lus.push(table); return b }, eq: self, gte: self, ilike: self, limit: self,
      insert: () => { ecrits.push(table); return Promise.resolve({ error: null }) },
      then: (ok: (v: unknown) => unknown) => Promise.resolve(tables[table] ?? { data: [], error: null }).then(ok),
    })
    return b
  }
  return { from: builder } as unknown as SupabaseClient
}

beforeEach(() => { tables = {}; lus = []; ecrits = [] })

describe('interrupteur', () => {
  it('actif seulement avec la valeur exacte « actif »', () => {
    expect(compteursActifs({ ANTIROBOT_COMPTEURS: 'actif' })).toBe(true)
    for (const v of [undefined, '', '1', 'true', 'ACTIF', 'inactif']) expect(compteursActifs({ ANTIROBOT_COMPTEURS: v })).toBe(false)
  })

  it('éteint : aucune lecture ni écriture en base', async () => {
    expect(await refusCompteurs(faux(), DEMANDE, {})).toBeNull()
    expect(lus).toEqual([])
    expect(ecrits).toEqual([])
  })
})

describe('compteur par client', () => {
  it('email comparé sans tenir compte des majuscules ni des espaces', async () => {
    tables.bookings = { data: [{ id: 'a', client_email: 'jean@test.fr', client_phone: null }], error: null }
    expect(await demandesEnAttente(faux(), 'w1', 'Jean@Test.fr ', '')).toBe(1)
  })

  it('une même réservation trouvée par email ET par téléphone ne compte qu’une fois', async () => {
    tables.bookings = { data: [{ id: 'a', client_email: 'jean@test.fr', client_phone: '+33612345678' }], error: null }
    expect(await demandesEnAttente(faux(), 'w1', 'jean@test.fr', '0612345678')).toBe(1)
  })

  it('un client sans email ni téléphone exploitable ne lit rien', async () => {
    expect(await demandesEnAttente(faux(), 'w1', '', '12')).toBe(0)
    expect(lus).toEqual([])
  })
})

describe('compteur par connexion', () => {
  const six = { data: ['a', 'b', 'c', 'd', 'e', 'f'].map(c => ({ client_empreinte: c })), error: null }

  it('adresse IP inconnue : règle ignorée, rien n’est noté', async () => {
    tables.antirobot_passages = six
    expect(await refusCompteurs(faux(), { ...DEMANDE, ip: 'unknown' }, ENV)).toBeNull()
    expect(ecrits).toEqual([])
  })

  it('sans clé serveur pour les empreintes : règle ignorée plutôt que de stocker en clair', async () => {
    tables.antirobot_passages = six
    expect(await refusCompteurs(faux(), DEMANDE, { ANTIROBOT_COMPTEURS: 'actif' })).toBeNull()
    expect(ecrits).toEqual([])
  })

  it('7e client différent refusé', async () => {
    tables.antirobot_passages = six
    expect(await refusCompteurs(faux(), DEMANDE, ENV)).toEqual({ regle: 'ip' })
  })
})

it('erreur imprévue : on laisse passer', async () => {
  const casse = { from: () => { throw new Error('panne') } } as unknown as SupabaseClient
  expect(await refusCompteurs(casse, DEMANDE, ENV)).toBeNull()
})

it('message sans numéro quand le laveur n’en a pas', () => {
  expect(messageCompteur({ regle: 'client', enAttente: 10 }, null).phrase).not.toContain('{telephone}')
  expect(messageCompteur({ regle: 'ip' }, '  ').phrase).not.toContain('{telephone}')
  expect(messageCompteur({ regle: 'ip' }, '0600000000').variables.telephone).toBe('0600000000')
})
