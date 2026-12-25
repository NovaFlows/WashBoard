import { describe, it, expect, vi, beforeEach } from 'vitest'
import { writeFileSync } from 'node:fs'

// Email « Rendez-vous confirmé » : envoyé AVANT la prestation, il ne doit se présenter ni comme un reçu ni comme une
// facture. Aucun envoi réel. Pour le regarder : `WB_EMAIL_OUT=/un/dossier npx vitest run email/confirmation`.
const sendMock = vi.fn().mockResolvedValue({ data: { id: 'email-1' }, error: null })
vi.mock('resend', () => ({ Resend: class { emails = { send: sendMock } } }))
const { sendBookingConfirmation } = await import('./index')

const envoyer = async (nom: string, autres: Partial<Parameters<typeof sendBookingConfirmation>[0]> = {}) => {
  await sendBookingConfirmation({
    to: 'camille@exemple.fr', clientName: 'Camille Martin', clientEmail: 'camille@exemple.fr', washerName: 'Éclat & Mobile', washerPhone: '06 98 76 54 32',
    serviceName: 'Lavage complet', servicePrice: 115, address: '12 rue des Lilas, 91000 Évry', scheduledAt: '2026-12-29T13:30:00Z',
    bookingId: '7f3a91c2-1b2c-4d5e-8f90-123456789abc', jeton: 'jeton', appUrl: 'https://www.washboard.fr', ...autres,
  })
  const e = sendMock.mock.calls.at(-1)![0] as { subject: string; html: string }
  if (process.env.WB_EMAIL_OUT) writeFileSync(`${process.env.WB_EMAIL_OUT}/${nom}.html`, e.html)
  // Séparateurs invisibles posés contre les liens automatiques de Gmail (sansLiens.test.ts) : retirés pour lire le texte.
  return { ...e, html: e.html.replace(/&zwnj;/g, '') }
}

describe('email « Rendez-vous confirmé »', () => {
  beforeEach(() => { sendMock.mockClear() })

  it('ne se présente ni comme un reçu ni comme une facture', async () => {
    const { subject, html } = await envoyer('email-confirme')
    expect(subject).toBe('Rendez-vous confirmé — Éclat & Mobile (Réf. 7F3A91C2)')
    expect(html).toContain('Cet email n’est pas une facture')
    expect(html).not.toMatch(/reçu|justificatif|TTC|TVA|paiement comptant/i)
    expect(html).toContain('TOTAL À RÉGLER SUR PLACE')
    expect(html).not.toContain('Acompte')
  })

  it('acompte versé : seul le reste est à régler sur place', async () => {
    const { html } = await envoyer('email-acompte', { acompteRegle: 34.5 })
    expect(html).toContain('Acompte réglé')
    expect(html).toContain('−34,50€')
    expect(html).toContain('RESTE À RÉGLER SUR PLACE')
    expect(html).toContain('80,50€')
  })
})
