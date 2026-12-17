import { describe, it, expect, vi, beforeEach } from 'vitest'

// Créneaux optimisés : route publique, et chaque appel à `analyserJournee`
// coûte de l'argent chez Google. Ce qui est figé ici : l'ordre des contrôles
// (plafond, entrée, passé/horizon) AVANT tout appel Google, et ce que la
// lecture groupée de la fiche laveur donne au fuseau et à la capacité d'équipe.

const ordre: string[] = []
let refusQuota: Response | null
let fiche: { data: unknown; error: unknown }
let ficheLevee: boolean

vi.mock('@/lib/publicApiGuard', () => ({
  refusSiQuotaMapsDepasse: () => { ordre.push('quota'); return refusQuota },
}))

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      const b: Record<string, unknown> = {}
      Object.assign(b, {
        select: (colonnes: string) => { ordre.push(`lecture:${table}:${colonnes}`); return b },
        eq: () => b,
        maybeSingle: () => {
          if (ficheLevee) return Promise.reject(new Error('réseau'))
          return Promise.resolve(fiche)
        },
      })
      return b
    },
  }),
}))

const capaciteEquipe = vi.fn()
vi.mock('@/lib/capaciteEquipe', () => ({
  capaciteEquipe: (...args: unknown[]) => { ordre.push('capacite'); return capaciteEquipe(...args) },
}))

const analyserJournee = vi.fn()
const verdictsCreneaux = vi.fn()
vi.mock('@/lib/trajetsJournee', () => ({
  analyserJournee: (...args: unknown[]) => { ordre.push('analyse'); return analyserJournee(...args) },
  dateDuJour: (d: string) => new Date(`${d}T00:00:00`),
  verdictsCreneaux: (...args: unknown[]) => verdictsCreneaux(...args),
}))

const { GET } = await import('./route')
const { dateStrParis } = await import('@/lib/dateUtils')

const ID = '11111111-2222-3333-4444-555555555555'
const VIDE = { infaisables: [], avantageux: [], discountType: 'fixed', discountValue: 0 }

function appel(params: Record<string, string>) {
  const q = new URLSearchParams(params).toString()
  return GET(new Request(`https://www.washboard.fr/api/slots/smart?${q}`) as never)
}

function jourPlusTard(n: number) {
  const d = new Date(`${dateStrParis(new Date())}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

const valide = () => ({ washer_id: ID, address: '12 rue de la Paix, Paris', date: jourPlusTard(2), duree: '60', heures: '09:00,10:00' })

beforeEach(() => {
  ordre.length = 0
  refusQuota = null
  ficheLevee = false
  fiche = { data: { id: ID, plan: 'business', team_size: 3 }, error: null }
  capaciteEquipe.mockReset().mockResolvedValue(3)
  analyserJournee.mockReset().mockResolvedValue({ remise: { type: 'percent', value: 10 } })
  verdictsCreneaux.mockReset().mockReturnValue({ infaisables: ['09:00'], avantageux: ['10:00'] })
})

describe('GET /api/slots/smart : avant tout appel Google', () => {
  it('le plafond Google passe en premier et son refus coupe tout', async () => {
    refusQuota = new Response('trop', { status: 429 })
    const res = await appel(valide())
    expect(res.status).toBe(429)
    expect(ordre).toEqual(['quota'])
  })

  it.each([
    ['laveur absent', { washer_id: '' }],
    ['laveur mal formé', { washer_id: 'kookii-clean' }],
    ['adresse trop courte', { address: 'Pari' }],
    ['adresse trop longue', { address: 'x'.repeat(301) }],
    ['date mal formée', { date: '12/10/2026' }],
    ['durée non entière', { duree: '60.5' }],
    ['durée nulle', { duree: '0' }],
    ['durée de plus de 24 h', { duree: String(24 * 60 + 1) }],
    ['aucune heure valide', { heures: '25:00,abc' }],
  ])('entrée refusée (%s) : réponse vide, aucune lecture, aucun appel Google', async (_nom, modif) => {
    const res = await appel({ ...valide(), ...modif })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual(VIDE)
    expect(ordre).toEqual(['quota'])
    expect(analyserJournee).not.toHaveBeenCalled()
  })

  it.each([
    ['un jour passé', -1],
    ['au-delà de l’horizon', 400],
  ])('%s : réponse vide, aucune analyse Google', async (_nom, decalage) => {
    const res = await appel({ ...valide(), date: jourPlusTard(decalage) })
    expect(await res.json()).toEqual(VIDE)
    expect(analyserJournee).not.toHaveBeenCalled()
    expect(capaciteEquipe).not.toHaveBeenCalled()
  })
})

describe('GET /api/slots/smart : lecture de la fiche laveur', () => {
  it('lit la fiche laveur une seule fois, avant la capacité et l’analyse', async () => {
    await appel(valide())
    const lectures = ordre.filter(o => o.startsWith('lecture:'))
    expect(lectures).toEqual(['lecture:washers:*'])
    expect(ordre.indexOf('lecture:washers:*')).toBeLessThan(ordre.indexOf('capacite'))
    expect(ordre.indexOf('lecture:washers:*')).toBeLessThan(ordre.indexOf('analyse'))
    expect(ordre.filter(o => o === 'capacite' || o === 'analyse')).toHaveLength(2)
  })

  it('passe la fiche (avec son id) à la capacité d’équipe et rend les verdicts', async () => {
    const res = await appel(valide())
    expect(capaciteEquipe).toHaveBeenCalledWith(expect.anything(), { id: ID, plan: 'business', team_size: 3 })
    expect(verdictsCreneaux).toHaveBeenCalledWith(expect.anything(), expect.any(Date), ['09:00', '10:00'], 60, 'Europe/Paris', 3)
    expect(res.headers.get('Cache-Control')).toBe('no-store')
    expect(await res.json()).toEqual({ infaisables: ['09:00'], avantageux: ['10:00'], discountType: 'percent', discountValue: 10 })
  })

  it('une fiche illisible est ignorée comme avant : Paris, capacité 1, l’analyse continue', async () => {
    fiche = { data: null, error: { message: 'RLS' } }
    capaciteEquipe.mockResolvedValue(1)
    const res = await appel(valide())
    expect(res.status).toBe(200)
    expect(capaciteEquipe).toHaveBeenCalledWith(expect.anything(), null)
    expect(analyserJournee).toHaveBeenCalledWith(expect.anything(), ID, '12 rue de la Paix, Paris', valide().date, 'Europe/Paris')
    expect(verdictsCreneaux).toHaveBeenCalledWith(expect.anything(), expect.any(Date), ['09:00', '10:00'], 60, 'Europe/Paris', 1)
  })

  it('déduit le fuseau de la fiche (Guyane) et le donne à l’analyse et aux verdicts', async () => {
    fiche = { data: { id: ID, base_address: '12 rue de la Paix, 97300 Cayenne' }, error: null }
    await appel(valide())
    expect(analyserJournee.mock.calls[0][4]).toBe('America/Cayenne')
    expect(verdictsCreneaux.mock.calls[0][4]).toBe('America/Cayenne')
  })
})
