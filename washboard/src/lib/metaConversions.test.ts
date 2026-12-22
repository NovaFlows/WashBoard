import { createHash } from 'crypto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AccordMetaSchema, cleConversionsValide, emailBrouille, evenementsReservation, telephoneBrouille, verifierCle } from './metaConversions'
import { accordCoordonnees, doitDemander, relireRegistre } from './consentement'

const h = (v: string) => createHash('sha256').update(v).digest('hex')
afterEach(() => vi.unstubAllGlobals())

describe('coordonnées brouillées', () => {
  it('suit les règles de Meta', () => {
    expect(emailBrouille(' John_Smith@Gmail.com ')).toBe('62a14e44f765419d10fea99367361a727c12365e2520f32218d505ed9aa0f62f')
    expect(telephoneBrouille('+33 6 12 34 56 78')).toBe(h('33612345678'))
  })
  it('remet l’indicatif du pays ou de l’outre-mer', () => {
    expect(telephoneBrouille('0612345678')).toBe(h('33612345678'))
    expect(telephoneBrouille('0692123456')).toBe(h('262692123456'))
    expect(telephoneBrouille('+32470123456')).toBe(h('32470123456'))
  })
  it('n’envoie ni un numéro illisible, ni un champ vide', () => {
    expect(telephoneBrouille('abc')).toBeNull()
    expect(telephoneBrouille(null)).toBeNull()
    expect(emailBrouille('')).toBeNull()
  })
})

describe('evenementsReservation', () => {
  const base = { accord: { evenement: 'n1' }, email: 'a@b.fr', telephone: '+33612345678', montant: 60, page: 'https://www.washboard.fr/book/x', ip: '1.2.3.4', navigateur: 'UA' }
  it('même numéro pour les deux événements, aucune coordonnée en clair', () => {
    const e = evenementsReservation(base)
    expect(e.map(x => x.event_id)).toEqual(['n1', 'n1'])
    expect(JSON.stringify(e)).not.toMatch(/a@b\.fr|612345678/)
    expect(e[0].user_data).toMatchObject({ client_ip_address: '1.2.3.4', client_user_agent: 'UA' })
  })
  it('sans IP connue, ne l’invente pas', () => {
    expect(evenementsReservation({ ...base, ip: 'unknown', navigateur: null })[0].user_data).not.toHaveProperty('client_ip_address')
  })
})

describe('accord reçu du navigateur', () => {
  const evenement = '33333333-3333-4333-8333-333333333333'
  it('garde le numéro et jette un identifiant publicitaire mal formé', () => {
    expect(AccordMetaSchema.parse({ evenement, fbp: '<script>', fbc: 'fb.1.123.abc-_D' })).toEqual({ evenement, fbp: undefined, fbc: 'fb.1.123.abc-_D' })
  })
  it('jette tout le reste', () => expect(AccordMetaSchema.parse({ evenement: 'x' })).toBeUndefined())
})

describe('consentement : un ancien accord ne couvre pas les coordonnées', () => {
  const t = 1_700_000_000_000
  const ancien = relireRegistre(JSON.stringify({ x: { choix: 'accepte', le: t } }), t)
  const nouveau = relireRegistre(JSON.stringify({ x: { choix: 'accepte', le: t, coordonnees: true } }), t)
  const refus = relireRegistre(JSON.stringify({ x: { choix: 'refuse', le: t, coordonnees: true } }), t)
  it('repose la question seulement si l’API Conversions est branchée', () => {
    expect(doitDemander('1', ancien, 'x')).toBe(false)
    expect(doitDemander('1', ancien, 'x', true)).toBe(true)
    expect(doitDemander('1', nouveau, 'x', true)).toBe(false)
  })
  it('un refus reste un refus', () => {
    expect(doitDemander('1', refus, 'x', true)).toBe(false)
    expect(accordCoordonnees(refus, 'x')).toBe(false)
    expect(accordCoordonnees(nouveau, 'autre')).toBe(false)
  })
})

describe('verifierCle', () => {
  const meta = (error: object | null, statut = 400) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(error ? { error } : {}), { status: error ? statut : 200 })))
  it('distingue clé refusée, clé bonne et Meta en panne', async () => {
    meta({ code: 190 }); expect(await verifierCle('1', 'c')).toBe('refusee')
    meta({ code: 100, error_subcode: 33 }); expect(await verifierCle('1', 'c')).toBe('refusee')
    meta({ code: 100 }); expect(await verifierCle('1', 'c')).toBe('ok')
    meta({ code: 2 }, 500); expect(await verifierCle('1', 'c')).toBe('indisponible')
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error() })); expect(await verifierCle('1', 'c')).toBe('indisponible')
  })
  it('refuse une clé tronquée ou avec des caractères étrangers', () => {
    expect(cleConversionsValide('EAA' + 'a'.repeat(100))).toBe(true)
    expect(cleConversionsValide('EAA')).toBe(false)
    expect(cleConversionsValide('EAA' + 'a'.repeat(100) + '"')).toBe(false)
  })
})
