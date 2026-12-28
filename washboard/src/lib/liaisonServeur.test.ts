import { createHmac } from 'crypto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fauxAdmin } from '@/lib/ia/fauxAdmin.test-aide'

const publique = vi.hoisted(() => vi.fn())
vi.mock('@/lib/googleReviews', () => ({ urlPubliqueResolue: publique }))
import { cleDepot, jetonDepotValide, secretAlerte } from './bookingToken'
import { adresseAlerteValide, envoyerEssai, etatPourEcran, lireLiaison, prevenirOutil, type Liaison } from './liaisonServeur'

const L = '11111111-1111-4111-8111-111111111111'
const URL_OUTIL = 'https://outil.exemple.fr/washboard'
const ligne = (o: Partial<Liaison> = {}): Liaison => ({ washer_id: L, version: 1, reception: true, derniere_demande: null, adresse_alerte: URL_OUTIL, derniere_alerte: null, derniere_alerte_ok: null, ...o })
const rdv = { id: 'b1', debut: '2027-01-05T09:00:00.000Z', prestation: 'Canapé', prix: 80, adresse: '1 rue X', nom: 'Camille', telephone: '0600000001', email: 'C@exemple.fr' }
const appel = vi.fn()

beforeEach(() => {
  vi.stubEnv('BOOKING_LINK_SECRET', 'secret-de-test')
  vi.stubGlobal('fetch', appel)
  vi.stubGlobal('setTimeout', (f: () => void) => { f(); return 0 })
  appel.mockReset().mockResolvedValue(new Response('ok'))
  publique.mockReset().mockResolvedValue(true)
})

describe('clés', () => {
  it('propres au laveur et à la version ; la clé de dépôt n’est pas celle de signature', () => {
    const [id, jeton] = cleDepot(L, 1)!.split('.')
    expect(id).toBe(L)
    expect([jetonDepotValide(L, 1, jeton), jetonDepotValide(L, 2, jeton), jetonDepotValide('autre', 1, jeton), jetonDepotValide(L, 1, secretAlerte(L, 1)), jetonDepotValide(L, 1, null)]).toEqual([true, false, false, false, false])
  })
  it('l’écran ne reçoit que les clés de ce qui est allumé', () => {
    expect(etatPourEcran(null)).toMatchObject({ reception: false, adresseDepot: null, secretAlerte: null })
    expect(etatPourEcran(ligne({ reception: false, adresse_alerte: null }))).toMatchObject({ adresseDepot: null, secretAlerte: null })
    expect(etatPourEcran(ligne()).adresseDepot).toContain(`/api/demandes-recues/${L}.`)
  })
})

it('lecture : une panne remonte, une ligne absente vaut « rien de relié »', async () => {
  await expect(lireLiaison(fauxAdmin({}, ['liaisons_externes']), L)).rejects.toBeTruthy()
  expect(await lireLiaison(fauxAdmin({}), L)).toBeNull()
})

it('adresse à prévenir : https et publique seulement', async () => {
  expect(await adresseAlerteValide(` ${URL_OUTIL} `)).toBe(URL_OUTIL)
  expect(await adresseAlerteValide('http://outil.exemple.fr')).toBeNull()
  expect(await adresseAlerteValide(3)).toBeNull()
  publique.mockResolvedValue(false)
  expect(await adresseAlerteValide('https://interne.exemple')).toBeNull()
})

describe('prevenirOutil', () => {
  it('envoie la réservation signée, avec la référence de la demande du même client, et seulement chez ce laveur', async () => {
    const tables = {
      liaisons_externes: [ligne()] as unknown as Record<string, unknown>[],
      demandes_devis: [{ washer_id: 'autre', telephone: rdv.telephone, reference_externe: 'pas-lui' }, { washer_id: L, email: 'c@exemple.fr', reference_externe: 'ref-7' }],
    }
    await prevenirOutil(fauxAdmin(tables), L, 'reservation.creee', rdv)
    const [url, o] = appel.mock.calls[0]
    expect([url, o.redirect]).toEqual([URL_OUTIL, 'error'])
    expect(JSON.parse(o.body)).toMatchObject({ evenement: 'reservation.creee', reservation: { id: 'b1', prix: 80 }, client: { telephone: '+33600000001' }, reference_demande: 'ref-7' })
    const attendu = createHmac('sha256', secretAlerte(L, 1)!).update(`${o.headers['X-WashBoard-Horodatage']}.${o.body}`).digest('hex')
    expect(o.headers['X-WashBoard-Signature']).toBe(`sha256=${attendu}`)
    expect(tables.liaisons_externes[0]).toMatchObject({ derniere_alerte_ok: true })
  })

  it('outil en panne : un seul nouvel essai, échec retenu, jamais d’erreur pour la réservation', async () => {
    appel.mockRejectedValueOnce(new Error('coupé')).mockResolvedValue(new Response('non', { status: 500 }))
    const tables = { liaisons_externes: [ligne()] as unknown as Record<string, unknown>[] }
    await prevenirOutil(fauxAdmin(tables), L, 'reservation.annulee', { ...rdv, telephone: null, email: null })
    expect(appel).toHaveBeenCalledTimes(2)
    expect(tables.liaisons_externes[0]).toMatchObject({ derniere_alerte_ok: false })
    await expect(prevenirOutil(fauxAdmin({}, ['liaisons_externes']), L, 'reservation.creee', rdv)).resolves.toBeUndefined()
    await expect(prevenirOutil(fauxAdmin({ liaisons_externes: [ligne()] as unknown as Record<string, unknown>[] }, ['demandes_devis']), L, 'reservation.creee', rdv)).resolves.toBeUndefined()
  })

  it('rien de relié, ou adresse devenue interne : rien ne part', async () => {
    await prevenirOutil(fauxAdmin({ liaisons_externes: [ligne({ adresse_alerte: null })] as unknown as Record<string, unknown>[] }), L, 'reservation.creee', rdv)
    expect(await envoyerEssai(fauxAdmin({}), ligne({ adresse_alerte: null }))).toBe(false)
    publique.mockResolvedValue(false)
    expect(await envoyerEssai(fauxAdmin({ liaisons_externes: [ligne()] as unknown as Record<string, unknown>[] }), ligne())).toBe(false)
    expect(appel).not.toHaveBeenCalled()
  })
})
