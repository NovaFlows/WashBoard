import type { SupabaseClient } from '@supabase/supabase-js'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { chargerDevisClient } from './devisClient'
import { demandeDuDocument, devisPropose, liensPhotos, purgerDemandesDevis } from './demandesDevisServeur'

type Reponse = { data?: unknown; error?: unknown }
let tables: Record<string, Reponse>
let lots: Reponse[]
let fichiers: { liens: Reponse; retrait: Reponse }
let journal: string[]
let filtres: string[]

function faux() {
  const from = (table: string) => {
    let efface = false
    const b: Record<string, unknown> = {}
    Object.assign(b, {
      select: () => b,
      eq: (c: string) => { filtres.push(`eq ${c}`); return b },
      lt: (c: string) => { filtres.push(`lt ${c}`); return b },
      in: (_c: string, ids: string[]) => { journal.push(`lignes ${ids.length}`); return b },
      delete: () => { efface = true; return b },
      limit: async () => lots.shift() ?? { data: [], error: null },
      maybeSingle: async () => tables[table] ?? { data: null, error: null },
      then: (ok: (v: Reponse) => unknown) => Promise.resolve(efface ? tables.effacement ?? { error: null } : { data: [], error: null }).then(ok),
    })
    return b
  }
  const storage = { from: () => ({
    createSignedUrls: async () => fichiers.liens,
    remove: async (chemins: string[]) => { journal.push(`photos ${chemins.length}`); return fichiers.retrait },
  }) }
  return { from, storage } as unknown as SupabaseClient
}
const admin = faux()
const panne = { data: null, error: { code: '500', message: 'panne' } }

beforeEach(() => {
  tables = {}
  lots = []
  journal = []
  filtres = []
  fichiers = { liens: { data: [], error: null }, retrait: { error: null } }
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('devisPropose', () => {
  const laveur = { id: 'w', slug: 'autonettoyage', plan: 'pro', subscription_status: 'active', trial_ends_at: null } as Parameters<typeof devisPropose>[1]
  it('suit le réglage, et reste fermé en cas de panne ou sur la démo', async () => {
    tables.washers = { data: { demandes_devis: true }, error: null }
    expect(await devisPropose(admin, laveur)).toBe(true)
    expect(await devisPropose(admin, { ...laveur, slug: 'autre' })).toBe(true)
    expect(await devisPropose(admin, { ...laveur, slug: 'demo-eclat-mobile' })).toBe(false)
    tables.washers = { data: { demandes_devis: false }, error: null }
    expect(await devisPropose(admin, laveur)).toBe(false)
    tables.washers = panne
    expect(await devisPropose(admin, laveur)).toBe(false)
  })
})

describe('photos et effacement', () => {
  it('rend un lien par photo trouvée, aucun en cas de panne', async () => {
    fichiers.liens = { data: [{ path: 'a.jpg', signedUrl: 'https://x/a' }, { path: 'b.jpg', signedUrl: null }], error: null }
    expect([...await liensPhotos(admin, ['a.jpg', 'b.jpg'])]).toEqual([['a.jpg', 'https://x/a']])
    expect((await liensPhotos(admin, [])).size).toBe(0)
    fichiers.liens = panne
    expect((await liensPhotos(admin, ['a.jpg'])).size).toBe(0)
  })

  it('efface les photos avant les demandes, lot après lot', async () => {
    lots = [{ data: Array.from({ length: 100 }, (_, i) => ({ id: String(i), photos: ['p'] })), error: null }, { data: [{ id: 'z', photos: null }], error: null }]
    expect(await purgerDemandesDevis(admin, 'w')).toBe(true)
    expect(journal).toEqual(['photos 100', 'lignes 100', 'lignes 1'])
    expect(filtres).toContain('eq washer_id')
  })

  it('photos non effacées : la demande reste, pour réessayer', async () => {
    lots = [{ data: [{ id: 'a', photos: ['p'] }], error: null }]
    fichiers.retrait = panne
    expect(await purgerDemandesDevis(admin)).toBe(false)
    expect(journal).toEqual(['photos 1'])
    expect(filtres).toEqual(['lt updated_at'])
  })

  it('signale une lecture ou un effacement en panne', async () => {
    lots = [panne]
    expect(await purgerDemandesDevis(admin)).toBe(false)
    lots = [{ data: [{ id: 'a', photos: [] }], error: null }]
    tables.effacement = panne
    expect(await purgerDemandesDevis(admin)).toBe(false)
  })
})

describe('lecture d’un devis', () => {
  it('retrouve la demande d’un document', async () => {
    tables.demandes_devis = { data: { id: 'd', booking_id: 'b', statut: 'acceptee' }, error: null }
    expect(await demandeDuDocument(admin, 'doc')).toMatchObject({ booking_id: 'b' })
    tables.demandes_devis = panne
    expect(await demandeDuDocument(admin, 'doc')).toBeNull()
  })

  it('charge la demande, le laveur et le document ; rien si le compte est fermé', async () => {
    const charger = () => chargerDevisClient(admin as Parameters<typeof chargerDevisClient>[0], 'd')
    expect(await charger()).toBeNull()
    tables.demandes_devis = { data: { id: 'd', washer_id: 'w', statut: 'devis_envoye', photos: null, document_id: 'doc', booking_id: null, duree_minutes: 90 }, error: null }
    expect(await charger()).toBeNull()
    tables.washers = { data: { id: 'w', account_status: 'active' }, error: null }
    tables.documents = { data: { id: 'doc', statut: 'emis', numero: 'D-1', contenu: {}, valable_jusquau: '2999-01-01' }, error: null }
    expect(await charger()).toMatchObject({ dureeMinutes: 90, fuseau: 'Europe/Paris', etat: 'ouvert', demande: { photos: [] }, document: { numero: 'D-1' } })
    tables.washers = { data: { id: 'w', account_status: 'suspended' }, error: null }
    expect(await charger()).toBeNull()
    tables.demandes_devis = panne
    expect(await charger()).toBeNull()
  })
})
