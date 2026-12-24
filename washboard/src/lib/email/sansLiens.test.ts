import { describe, it, expect, vi, beforeEach } from 'vitest'
import { inerte } from './gabarit'

// Gmail transforme de lui-même une adresse, un email ou un prix en lien. Dans un email au CLIENT, ce sont SES
// informations : pas de lien (Ryan, 2026-12-24). Dans un email au laveur, ils servent : rien ne change.
const sendMock = vi.fn().mockResolvedValue({ data: { id: 'x' }, error: null })
vi.mock('resend', () => ({ Resend: class { emails = { send: sendMock } } }))
const m = await import('./index')

const ADRESSE = '90 Route de Pontoise, Méry-sur-Oise, France'
const EMAIL = 'camille.martin@exemple.fr'
const html = () => (sendMock.mock.calls.at(-1)![0] as { html: string }).html
const lisible = (h: string) => h.replace(/&zwnj;/g, '')
const quand = '2026-12-29T13:30:00Z', id = '7f3a91c2-1b2c-4d5e-8f90-123456789abc'
const commun = { to: EMAIL, clientName: 'Camille', washerName: 'Éclat', scheduledAt: quand, address: ADRESSE, bookingId: id, serviceName: 'Lavage' }

const CLIENT: [string, (lieu?: string) => Promise<unknown>][] = [
  ['demande reçue', lieu => m.sendBookingRequest({ ...commun, servicePrice: 95, lieu })],
  ['confirmation', lieu => m.sendBookingConfirmation({ ...commun, clientEmail: EMAIL, servicePrice: 95, jeton: 'j', lieu })],
  ['rappel', lieu => m.sendRappelRdv({ ...commun, washerPhone: null, heures: 24, lieu } as never)],
]

beforeEach(() => { sendMock.mockClear() })

describe('emails au client : ses informations ne deviennent pas des liens', () => {
  it.each(CLIENT)('%s : adresse coupée pour la messagerie, intacte à la lecture', async (_n, envoyer) => {
    await envoyer()
    expect(html()).not.toContain(ADRESSE)
    expect(lisible(html())).toContain(ADRESSE)
  })

  it.each(CLIENT)('%s : au centre auto du laveur, l’adresse reste détectable (itinéraire)', async (_n, envoyer) => {
    await envoyer('centre')
    expect(html()).toContain(ADRESSE)
  })

  it('confirmation : ni l’email du client ni le prix', async () => {
    await CLIENT[1][1]()
    expect(html()).not.toContain(EMAIL)
    expect(html()).not.toContain('>95€')
    expect(lisible(html())).toContain(EMAIL)
    expect(lisible(html())).toContain('95€')
  })

  it('échappe ce que le client a saisi', () => {
    expect(inerte('<img src=x> & "a"')).not.toMatch(/<img|"a"/)
  })
})

describe('email au laveur : inchangé', () => {
  it('adresse détectable et email du client cliquable', async () => {
    await m.sendWasherNotification({ ...commun, to: 'laveur@exemple.fr', clientEmail: EMAIL, clientPhone: '0612345678', bookedPrice: 95 })
    expect(html()).toContain(ADRESSE)
    expect(html()).toContain(`mailto:${EMAIL}`)
  })
})
