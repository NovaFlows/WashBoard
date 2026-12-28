import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

// Relances par SMS : plafond mensuel, même valeur que les avis, compteur à part.

type Fiche = Record<string, unknown>

let plan: {
  washer: Fiche; candidats: Fiche[]; dejaEnvoyes: number; comptageEnErreur: boolean
  // Laveurs et candidats supplémentaires, par identifiant de laveur ; rendez-vous dont le marquage échoue.
  autres: { washer: Fiche; candidats: Fiche[] }[]; marquageEnErreur: string[]
}
let ecritures: Record<string, unknown>[] = []
let sms: { to: string }[] = []
let emails: { to: string }[] = []
let debutMoisLu: string | null = null

function builder(table: string) {
  const etat: { valeurs?: Record<string, unknown>; comptage?: boolean; recents?: boolean; washerId?: string; id?: string } = {}
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const b: any = {}
  const suite = () => b
  function reponse() {
    if (etat.valeurs) {
      if (etat.id && plan.marquageEnErreur.includes(etat.id)) return { data: null, error: new Error('écriture refusée') }
      ecritures.push(etat.valeurs)
      return { data: null, error: null }
    }
    if (etat.comptage) {
      return plan.comptageEnErreur ? { count: null, error: new Error('colonne absente') } : { count: plan.dejaEnvoyes, error: null }
    }
    if (table === 'washers') return { data: [plan.washer, ...plan.autres.map(a => a.washer)], error: null }
    if (table === 'clients') return { data: [], error: null }
    if (etat.recents) return { data: [], error: null }
    const autre = plan.autres.find(a => a.washer.id === etat.washerId)
    return { data: autre ? autre.candidats : plan.candidats, error: null }
  }
  b.select = (colonnes?: string, options?: { head?: boolean }) => {
    if (options?.head) etat.comptage = true
    if (colonnes === 'status, scheduled_at') etat.recents = true
    return b
  }
  b.update = (valeurs: Record<string, unknown>) => { etat.valeurs = valeurs; return b }
  b.gte = (colonne: string, valeur: string) => { if (colonne === 'followup_sms_sent_at') debutMoisLu = valeur; return b }
  b.eq = (colonne: string, valeur: string) => {
    if (colonne === 'washer_id') etat.washerId = valeur
    if (colonne === 'id') etat.id = valeur
    return b
  }
  b.in = suite; b.is = suite; b.not = suite; b.lte = suite; b.gt = suite; b.limit = suite; b.order = suite
  b.then = (ok: (v: unknown) => unknown, ko?: (e: unknown) => unknown) => Promise.resolve(reponse()).then(ok, ko)
  return b
}

vi.mock('@/lib/cronRequest', () => ({
  isAuthorizedCron: () => true,
  parseTestMode: () => ({ enabled: false }),
  createAdminClient: () => ({ from: (table: string) => builder(table) }),
}))
vi.mock('@/lib/email', () => ({
  sendFollowupEmail: async (p: { to: string }) => { emails.push(p) },
}))
vi.mock('@/lib/sms', () => ({
  expediteurPour: () => 'WashBoard',
  sendSms: async (p: { to: string }) => { sms.push(p) },
}))
vi.mock('@/lib/push', () => ({ notifierEquipe: async () => {} }))

import { GET } from './route'

const laveur = (extra: Fiche = {}): Fiche => ({
  id: 'w1', name: 'Kooki Clean', followup_delay_days: 90, followup_message: 'Bonjour {{nom}}',
  review_channel: 'sms', sms_sender: null, sms_sender_statut: null,
  plan: 'starter', grandfathered: false, slug: 'k', created_at: '2026-01-01T00:00:00Z',
  subscription_status: 'active', trial_ends_at: null, subscription_ends_at: null, pro_offert_jusqu_au: null,
  ...extra,
})

const rdv = (n: number, extra: Fiche = {}): Fiche => ({
  id: `b${n}`, client_name: `Client ${n}`, client_email: null, client_phone: `06000000${String(n).padStart(2, '0')}`,
  scheduled_at: `2026-01-${String(n).padStart(2, '0')}T10:00:00Z`, relance_reportee_au: null, ...extra,
})

const lancer = () => GET(new NextRequest('http://localhost/api/cron/send-followups'))

beforeEach(() => {
  plan = { washer: laveur(), candidats: [rdv(1), rdv(2), rdv(3)], dejaEnvoyes: 0, comptageEnErreur: false, autres: [], marquageEnErreur: [] }
  ecritures = []; sms = []; emails = []; debutMoisLu = null
})

describe('relances par SMS : plafond mensuel', () => {
  it('sous le plafond : tout part et le compteur de relances est posé', async () => {
    plan.dejaEnvoyes = 10
    const res = await (await lancer()).json()
    expect(sms).toHaveLength(3)
    expect(res.smsSent).toBe(3)
    expect(res.sautesPlafond).toBe(0)
    expect(ecritures.filter(e => 'followup_sms_sent_at' in e && 'followup_sent_at' in e)).toHaveLength(3)
  })

  it('plafond atteint : aucun SMS, aucun marquage, la relance reste en attente', async () => {
    plan.dejaEnvoyes = 45
    const res = await (await lancer()).json()
    expect(sms).toHaveLength(0)
    expect(emails).toHaveLength(0)
    expect(res.sautesPlafond).toBe(3)
    expect(ecritures).toHaveLength(0)
  })

  it("s'arrête pile au plafond au milieu du lot", async () => {
    plan.dejaEnvoyes = 43
    const res = await (await lancer()).json()
    expect(sms).toHaveLength(2)
    expect(res.sautesPlafond).toBe(1)
  })

  it('Découverte (quota 0) : pas de SMS', async () => {
    plan.washer = laveur({ plan: 'decouverte', subscription_status: 'active', pro_offert_jusqu_au: '2999-01-01T00:00:00Z' })
    await lancer()
    expect(sms).toHaveLength(0)
  })

  it('Business : pas de plafond, pas de comptage', async () => {
    plan.washer = laveur({ plan: 'business' })
    plan.dejaEnvoyes = 99999
    const res = await (await lancer()).json()
    expect(sms).toHaveLength(3)
    expect(res.sautesPlafond).toBe(0)
    expect(debutMoisLu).toBeNull()
  })

  it('compte historique : pas de plafond', async () => {
    plan.washer = laveur({ plan: 'decouverte', grandfathered: true })
    plan.dejaEnvoyes = 99999
    await lancer()
    expect(sms).toHaveLength(3)
  })

  it("compte illisible : aucun SMS (le plafond ne saute pas en silence)", async () => {
    plan.comptageEnErreur = true
    const res = await (await lancer()).json()
    expect(sms).toHaveLength(0)
    expect(res.sautesPlafond).toBe(3)
  })

  it('le mois compté commence à minuit, heure de Paris', async () => {
    await lancer()
    expect(debutMoisLu).toMatch(/^\d{4}-\d{2}-(?:01|\d{2})T(?:22|23):00:00\.000Z$/)
  })
})

describe('relances : marquage en échec', () => {
  it("écriture du marqueur refusée : ce laveur s'arrête, les autres continuent", async () => {
    plan.washer = laveur({ plan: 'business' })
    plan.autres = [{ washer: laveur({ id: 'w2', plan: 'business' }), candidats: [rdv(4), rdv(5)] }]
    plan.marquageEnErreur = ['b1']
    await lancer()
    // b1 est envoyé puis son marquage échoue : b2 et b3 ne partent pas ; w2 envoie ses 2.
    expect(sms).toHaveLength(3)
    expect(ecritures).toHaveLength(2)
  })
})

describe('relances : pas de régression hors SMS', () => {
  it('canal email : envoi par email, sans plafond ni comptage', async () => {
    plan.washer = laveur({ review_channel: 'email' })
    plan.candidats = [rdv(1, { client_email: 'a@b.fr' }), rdv(2, { client_email: 'c@d.fr' })]
    plan.dejaEnvoyes = 99999
    const res = await (await lancer()).json()
    expect(emails).toHaveLength(2)
    expect(res.emailSent).toBe(2)
    expect(debutMoisLu).toBeNull()
    expect(ecritures.every(e => !('followup_sms_sent_at' in e))).toBe(true)
  })
})

describe('relances : canal « les deux »', () => {
  it('email ET SMS pour un client qui a les deux', async () => {
    plan.washer = laveur({ review_channel: 'both', plan: 'business' })
    plan.candidats = [rdv(1, { client_email: 'a@b.fr' })]
    const res = await (await lancer()).json()
    expect(emails).toHaveLength(1)
    expect(sms).toHaveLength(1)
    expect(res.emailSent).toBe(1)
    expect(res.smsSent).toBe(1)
    expect(ecritures.some(e => 'followup_sms_sent_at' in e)).toBe(true)
  })

  it('client sans email : seul le SMS part', async () => {
    plan.washer = laveur({ review_channel: 'both', plan: 'business' })
    plan.candidats = [rdv(1)]
    await (await lancer()).json()
    expect(emails).toHaveLength(0)
    expect(sms).toHaveLength(1)
  })
})

describe('relances : verrou SMS par pays', () => {
  const PF = '+68987123456'
  const warns = () => vi.spyOn(console, 'warn').mockImplementation(() => {})

  it('client PF chez un laveur FR : pas de SMS, repli email, hors plafond', async () => {
    warns()
    plan.washer = laveur({ plan: 'business', phone: '0612345678' })
    plan.candidats = [rdv(1, { client_phone: PF, client_email: 'a@b.fr' })]
    const res = await (await lancer()).json()
    expect(sms).toHaveLength(0)
    expect(emails).toHaveLength(1)
    expect(res.smsSent).toBe(0)
    expect(ecritures.every(e => !('followup_sms_sent_at' in e))).toBe(true)
  })

  it('client PF sans email chez un laveur FR : relance close, jamais retentée', async () => {
    warns()
    plan.washer = laveur({ plan: 'business', phone: '0612345678' })
    plan.candidats = [rdv(1, { client_phone: PF })]
    const res = await (await lancer()).json()
    expect(sms).toHaveLength(0)
    expect(emails).toHaveLength(0)
    expect(res.clos).toBe(1)
  })

  it('le plafond SMS ne compte pas un client verrouillé', async () => {
    warns()
    plan.washer = laveur({ plan: 'pro', phone: '0612345678' })
    plan.dejaEnvoyes = 0
    plan.candidats = [rdv(1, { client_phone: PF, client_email: 'a@b.fr' }), rdv(2)]
    const res = await (await lancer()).json()
    expect(sms).toHaveLength(1)
    expect(res.smsSent).toBe(1)
    expect(emails).toHaveLength(1)
  })

  it('client PF chez un laveur PF : SMS envoyé', async () => {
    plan.washer = laveur({ plan: 'business', phone: '+68987654321' })
    plan.candidats = [rdv(1, { client_phone: PF })]
    const res = await (await lancer()).json()
    expect(sms).toEqual([{ to: PF, sender: 'WashBoard', content: 'Bonjour Client' }])
    expect(res.smsSent).toBe(1)
  })

  it('non-régression : client FR chez laveur FR ou BE, SMS envoyé', async () => {
    for (const phone of ['0612345678', '+32470123456']) {
      sms = []
      plan.washer = laveur({ plan: 'business', phone })
      plan.candidats = [rdv(1)]
      await lancer()
      expect(sms).toHaveLength(1)
    }
  })
})
