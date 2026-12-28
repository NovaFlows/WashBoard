import { describe, expect, it } from 'vitest'
import { EQUIPE_APPEL, apercuMessage, lienWhatsapp, lirePropositionAppel, numeroLisible, texteProposition } from './appelWhatsapp'

describe('appelWhatsapp', () => {
  it('construit le lien wa.me au format international', () => {
    expect(lienWhatsapp('0783825638')).toBe('https://wa.me/33783825638')
    expect(lienWhatsapp('0684140438')).toBe('https://wa.me/33684140438')
  })

  it('espace le numéro par paires', () => {
    expect(numeroLisible('0666459456')).toBe('06 66 45 94 56')
  })

  it('relit chaque proposition générée', () => {
    for (const m of EQUIPE_APPEL) expect(lirePropositionAppel(texteProposition(m))?.id).toBe(m.id)
  })

  it('ignore un message ordinaire ou un lien wa.me inconnu', () => {
    expect(lirePropositionAppel('Bonjour')).toBeNull()
    expect(lirePropositionAppel('Appelle-moi : https://wa.me/33600000000')).toBeNull()
  })
})

describe('apercuMessage', () => {
  it('remplace une proposition par une phrase sans lien', () => {
    expect(apercuMessage(texteProposition(EQUIPE_APPEL[2]))).toBe('Appel WhatsApp proposé avec Ryan')
    expect(apercuMessage('Merci !')).toBe('Merci !')
  })
})
