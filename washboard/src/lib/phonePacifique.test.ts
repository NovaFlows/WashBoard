import { describe, it, expect, afterEach, vi } from 'vitest'
import { normalizePhone, normaliserMobile, isMobilePhone, whatsappDigits, formatPhone, telephoneDuPays, paysDuTelephone, territoireLointain, estMobileLointain, isValidPhone } from './phone'
import { normalizePhone as versSms } from './sms'
import { estMobileFrancais, phraseMobileRequis, telephoneMasque, codeDuNumeroTest } from './codeSms'
import { verifierNouveauNumero } from './changerTelephone'
import { paysOuverts, territoiresOuverts, exemplesTerritoiresOuverts } from './paysInscription'

// Polynésie française (+689), Nouvelle-Calédonie (+687), Wallis-et-Futuna (+681), Saint-Pierre-et-Miquelon (+508).
// Stockés en forme internationale, lus seulement avec leur indicatif, SMS d'inscription fermés par défaut.

const PF_MOBILE = '+68987123456'
const NC_MOBILE = '+687751234'
const WF_MOBILE = '+681821234'
const PM_MOBILE = '+508551234'

describe('saisie : toutes les écritures', () => {
  it('Polynésie française', () => {
    for (const s of ['+689 87 12 34 56', '+689 87.12.34.56', '+689-87-12-34-56', '+689 (87) 12 34 56', '+68987123456', '00689 87 12 34 56', '0068987123456', ' +689 87 12 34 56 ']) {
      expect(normalizePhone(s), s).toBe(PF_MOBILE)
    }
  })
  it('Nouvelle-Calédonie, Wallis-et-Futuna, Saint-Pierre-et-Miquelon', () => {
    expect(normalizePhone('+687 75 12 34')).toBe(NC_MOBILE)
    expect(normalizePhone('00687 75.12.34')).toBe(NC_MOBILE)
    expect(normalizePhone('+681 82 12 34')).toBe(WF_MOBILE)
    expect(normalizePhone('+681-82-12-34')).toBe(WF_MOBILE)
    expect(normalizePhone('+508 55 12 34')).toBe(PM_MOBILE)
    expect(normalizePhone('00508 551234')).toBe(PM_MOBILE)
  })
  it('un fixe est accepté en saisie (fiche client) mais ne compte pas comme mobile', () => {
    expect(normalizePhone('+689 40 12 34 56')).toBe('+68940123456')
    expect(normalizePhone('+687 26 12 34')).toBe('+687261234')
    expect(normalizePhone('+681 72 12 34')).toBe('+681721234')
    expect(normalizePhone('+508 41 12 34')).toBe('+508411234')
  })
  it('refuse une longueur fausse, une série inconnue, un indicatif voisin', () => {
    for (const s of ['+689 87 12 34 5', '+689 87 12 34 567', '+689 87 12 34', '+689 12 34 56 78', '+689 80 12 34 56', '+689', '+689 ',
      '+687 75 12 3', '+687 75 12 345', '+687 12 34 56', '+687 60 12 34', '+687 36 12 34',
      '+681 82 12 3', '+681 82 12 345', '+681 12 34 56', '+681 90 12 34',
      '+508 55 12 3', '+508 55 12 345', '+508 12 34 56', '+508 05 12 34',
      '+688 12 34 56', '+686 12 34 56', '+680 12 34 56', '+691 12 34 56']) {
      expect(normalizePhone(s), s).toBeNull()
    }
  })
  it('sans indicatif, rien n’est deviné : 6 ou 8 chiffres seuls restent refusés', () => {
    for (const s of ['87 12 34 56', '75 12 34', '82 12 34', '55 12 34', '689 87 12 34 56', '68987123456', '687751234', '508551234']) {
      for (const pays of ['FR', 'BE', 'CH', 'QC', 'DE'] as const) expect(normalizePhone(s, pays), `${s} ${pays}`).toBeNull()
      // « 687751234 » devient 0687751234, un mobile français : c'est la lecture d'avant, pas un territoire.
      if (s.replace(/\D/g, '').length !== 9) expect(telephoneDuPays(s, 'FR'), s).toBeNull()
    }
  })
  it('l’inscription : un numéro tapé avec son indicatif est lu sous la liste « France »', () => {
    expect(telephoneDuPays('+689 87 12 34 56', 'FR')).toBe(PF_MOBILE)
    expect(telephoneDuPays('00687 75 12 34', 'FR')).toBe(NC_MOBILE)
    expect(normaliserMobile('+689 87 12 34 56')).toBe(PF_MOBILE)
    expect(normaliserMobile('+689 40 12 34 56')).toBeNull()
  })
  it('isValidPhone suit', () => {
    expect(isValidPhone('+689 87 12 34 56')).toBe(true)
    expect(isValidPhone('+689 87 12 34')).toBe(false)
  })
})

describe('mobiles et fixes', () => {
  it('Polynésie : 87, 88, 89 sont mobiles ; 40 et 49 non', () => {
    for (const p of ['87', '88', '89']) expect(isMobilePhone(`+689${p}123456`), p).toBe(true)
    for (const p of ['40', '49']) expect(isMobilePhone(`+689${p}123456`), p).toBe(false)
  })
  it('Nouvelle-Calédonie : 5x, 7x, 8x (sauf 88), 9x sont mobiles ; 2x, 3x, 4x, 88 non', () => {
    for (const p of ['50', '70', '75', '80', '87', '89', '91', '99']) expect(isMobilePhone(`+687${p}1234`), p).toBe(true)
    for (const p of ['20', '23', '30', '35', '41', '47', '88']) expect(isMobilePhone(`+687${p}1234`), p).toBe(false)
  })
  it('Wallis-et-Futuna : 72, 82, 83 sont mobiles ; 50 et 68 non', () => {
    for (const p of ['72', '82', '83']) expect(isMobilePhone(`+681${p}1234`), p).toBe(true)
    for (const p of ['50', '68']) expect(isMobilePhone(`+681${p}1234`), p).toBe(false)
  })
  it('Saint-Pierre-et-Miquelon : 55 est mobile ; 41 (fixe) non', () => {
    expect(isMobilePhone('+508551234')).toBe(true)
    expect(isMobilePhone('+508411234')).toBe(false)
    expect(isMobilePhone('+508511234')).toBe(false)
  })
  it('estMobileLointain / territoireLointain', () => {
    expect(territoireLointain(PF_MOBILE)).toBe('PF')
    expect(territoireLointain(NC_MOBILE)).toBe('NC')
    expect(territoireLointain(WF_MOBILE)).toBe('WF')
    expect(territoireLointain(PM_MOBILE)).toBe('PM')
    expect(territoireLointain('+33612345678')).toBeNull()
    expect(territoireLointain('0694123456')).toBeNull()
    expect(territoireLointain(null)).toBeNull()
    expect(estMobileLointain('+33612345678')).toBe(false)
    expect(estMobileLointain(undefined)).toBe(false)
    expect(estMobileLointain('+68987123')).toBe(false)
  })
  it('le pays du téléphone reste « FR » : ces territoires ne sont pas dans PaysTelephone', () => {
    expect(paysDuTelephone(PF_MOBILE)).toBe('FR')
  })
})

describe('envoi et affichage', () => {
  it('WhatsApp : chiffres de l’indicatif, jamais 33', () => {
    expect(whatsappDigits(PF_MOBILE)).toBe('68987123456')
    expect(whatsappDigits(NC_MOBILE)).toBe('687751234')
    expect(whatsappDigits(WF_MOBILE)).toBe('681821234')
    expect(whatsappDigits(PM_MOBILE)).toBe('508551234')
  })
  it('Brevo : E.164 avec + ou 00, jamais sans indicatif, une fois le territoire ouvert', () => {
    const ouvert = { NEXT_PUBLIC_PAYS_INSCRIPTION: 'FR,BE,CH,PF,NC,WF,PM' }
    expect(versSms(PF_MOBILE, ouvert)).toBe('+68987123456')
    expect(versSms('+689 87 12 34 56', ouvert)).toBe('+68987123456')
    expect(versSms('0068987123456', ouvert)).toBe('+68987123456')
    expect(versSms(NC_MOBILE, ouvert)).toBe('+687751234')
    expect(versSms(WF_MOBILE, ouvert)).toBe('+681821234')
    expect(versSms(PM_MOBILE, ouvert)).toBe('+508551234')
    expect(versSms('68987123456', ouvert)).toBeNull()
    expect(versSms('508551234', ouvert)).toBeNull()
    expect(versSms('+689 87 12 34', ouvert)).toBeNull()
    expect(versSms('+687 12 34 56', ouvert)).toBeNull()
  })
  it('Brevo : fermé par défaut, pour TOUT envoi (relances, avis), territoire par territoire', () => {
    for (const env of [{}, { NEXT_PUBLIC_PAYS_INSCRIPTION: '' }, { NEXT_PUBLIC_PAYS_INSCRIPTION: 'FR,BE,CH,LU,DE,ES' }]) {
      for (const n of [PF_MOBILE, NC_MOBILE, WF_MOBILE, PM_MOBILE]) expect(versSms(n, env), n).toBeNull()
    }
    const pf = { NEXT_PUBLIC_PAYS_INSCRIPTION: 'FR,PF' }
    expect(versSms(PF_MOBILE, pf)).toBe(PF_MOBILE)
    for (const n of [NC_MOBILE, WF_MOBILE, PM_MOBILE]) expect(versSms(n, pf), n).toBeNull()
  })
  it('Brevo : jamais un fixe, même territoire ouvert', () => {
    const ouvert = { NEXT_PUBLIC_PAYS_INSCRIPTION: 'FR,PF,NC,WF,PM' }
    for (const n of ['+68940123456', '+687261234', '+681681234', '+508411234']) expect(versSms(n, ouvert), n).toBeNull()
  })
  it('Brevo : sans variable injectée, lit l’environnement du processus', () => {
    vi.stubEnv('NEXT_PUBLIC_PAYS_INSCRIPTION', 'FR,PF')
    expect(versSms(PF_MOBILE)).toBe(PF_MOBILE)
    vi.stubEnv('NEXT_PUBLIC_PAYS_INSCRIPTION', 'FR')
    expect(versSms(PF_MOBILE)).toBeNull()
    vi.unstubAllEnvs()
  })
  it('affichage lisible', () => {
    expect(formatPhone(PF_MOBILE)).toBe('+689 87 12 34 56')
    expect(formatPhone(NC_MOBILE)).toBe('+687 75 12 34')
    expect(formatPhone('+68940123456')).toBe('+689 40 12 34 56')
    expect(formatPhone('00508551234')).toBe('+508 55 12 34')
  })
  it('masque : indicatif et deux derniers chiffres seulement', () => {
    expect(telephoneMasque(PF_MOBILE)).toBe('+689 •• •• •• 56')
    expect(telephoneMasque(NC_MOBILE)).toBe('+687 •• •• 34')
    expect(telephoneMasque(WF_MOBILE)).toBe('+681 •• •• 34')
    expect(telephoneMasque(PM_MOBILE)).toBe('+508 •• •• 34')
  })
})

describe('code SMS d’inscription : fermé par défaut', () => {
  const FERME = { NEXT_PUBLIC_PAYS_INSCRIPTION: 'FR,BE,CH,LU,DE,ES' }
  it('refusé tant que le territoire n’est pas nommé dans la variable', () => {
    for (const n of [PF_MOBILE, NC_MOBILE, WF_MOBILE, PM_MOBILE]) {
      expect(estMobileFrancais(n, {}), n).toBe(false)
      expect(estMobileFrancais(n, FERME), n).toBe(false)
    }
  })
  it('accepté pour le seul territoire ouvert', () => {
    const env = { NEXT_PUBLIC_PAYS_INSCRIPTION: 'FR,BE,CH,PF' }
    expect(estMobileFrancais(PF_MOBILE, env)).toBe(true)
    expect(estMobileFrancais(NC_MOBILE, env)).toBe(false)
    expect(estMobileFrancais(WF_MOBILE, env)).toBe(false)
    expect(estMobileFrancais(PM_MOBILE, env)).toBe(false)
    expect(estMobileFrancais(NC_MOBILE, { NEXT_PUBLIC_PAYS_INSCRIPTION: 'pf, nc' })).toBe(true)
  })
  it('un fixe n’est jamais accepté, même ouvert ; un numéro mal formé non plus', () => {
    const env = { NEXT_PUBLIC_PAYS_INSCRIPTION: 'FR,PF,NC,WF,PM' }
    for (const n of ['+68940123456', '+687261234', '+508411234', '+68987123', '+689 87 12 34 56', '68987123456']) expect(estMobileFrancais(n, env), n).toBe(false)
  })
  it('un numéro de test passe même fermé, et seulement lui', () => {
    const env = { ...FERME, SMS_NUMEROS_TEST: '+689 87 00 00 01, +687 75 00 01', SMS_CODE_TEST: '424242' }
    expect(codeDuNumeroTest('+68987000001', env)).toBe('424242')
    expect(codeDuNumeroTest('+687750001', env)).toBe('424242')
    expect(estMobileFrancais('+68987000001', env)).toBe(true)
    expect(estMobileFrancais('+687750001', env)).toBe(true)
    expect(estMobileFrancais('+68987999999', env)).toBe(false)
    expect(codeDuNumeroTest('+68987000001', { SMS_NUMEROS_TEST: '+689 87 00 00 01' })).toBeNull()
  })
  it('le numéro de test fixe n’est pas retenu (aucun SMS n’irait à un fixe)', () => {
    expect(codeDuNumeroTest('+68940000001', { SMS_NUMEROS_TEST: '+689 40 00 00 01', SMS_CODE_TEST: '424242' })).toBeNull()
  })
  it('la phrase de refus nomme un territoire seulement s’il est ouvert', () => {
    expect(phraseMobileRequis(FERME)).not.toMatch(/Polynésie|Calédonie|Wallis|Miquelon/)
    expect(phraseMobileRequis({ NEXT_PUBLIC_PAYS_INSCRIPTION: 'FR,PF' })).toMatch(/\+689 87, 88 ou 89 en Polynésie française/)
    expect(phraseMobileRequis({ NEXT_PUBLIC_PAYS_INSCRIPTION: 'FR,PF' })).not.toMatch(/Calédonie/)
    const tous = phraseMobileRequis({ NEXT_PUBLIC_PAYS_INSCRIPTION: 'FR,PF,NC,WF,PM' })
    for (const mot of ['+689', '+687', '+681', '+508']) expect(tous).toContain(mot)
  })
})

describe('variable d’ouverture', () => {
  it('territoiresOuverts : lit les codes, ignore le reste, rien par défaut', () => {
    expect(territoiresOuverts(undefined)).toEqual([])
    expect(territoiresOuverts('')).toEqual([])
    expect(territoiresOuverts('FR,BE,CH,LU')).toEqual([])
    expect(territoiresOuverts(' pf , NC ,XX')).toEqual(['PF', 'NC'])
    expect(territoiresOuverts('PM,WF,PF,NC')).toEqual(['PF', 'NC', 'WF', 'PM'])
  })
  it('ne change pas la liste des pays ouverts', () => {
    expect(paysOuverts('FR,BE,CH,PF,NC')).toEqual(['FR', 'BE', 'CH'])
    expect(paysOuverts('PF')).toEqual(['FR', 'BE', 'CH', 'LU', 'DE', 'ES'])
  })
  it('exemplesTerritoiresOuverts : vide si fermé, un exemple par territoire sinon', () => {
    expect(exemplesTerritoiresOuverts('FR,BE')).toBe('')
    expect(exemplesTerritoiresOuverts('PF,NC')).toBe(', +689 87 12 34 56 en Polynésie française, +687 75 12 34 en Nouvelle-Calédonie')
  })
})

describe('changement de numéro dans les réglages', () => {
  afterEach(() => { vi.unstubAllEnvs() })

  it('fermé : un mobile de Polynésie reçoit la phrase d’aide, un fixe aussi', () => {
    vi.stubEnv('NEXT_PUBLIC_PAYS_INSCRIPTION', 'FR,BE,CH')
    expect(verifierNouveauNumero('+689 87 12 34 56', '0612345678')).toEqual({ erreur: expect.stringContaining('numéro de mobile') })
    expect(verifierNouveauNumero('+689 40 12 34 56', '0612345678')).toEqual({ erreur: expect.stringContaining('numéro de mobile') })
  })
  it('ouvert : le mobile est accepté, le fixe non, et c’est déjà son numéro si identique', () => {
    vi.stubEnv('NEXT_PUBLIC_PAYS_INSCRIPTION', 'FR,BE,CH,PF')
    expect(verifierNouveauNumero('+689 87 12 34 56', '0612345678')).toEqual({ telephone: PF_MOBILE })
    expect(verifierNouveauNumero('+689 40 12 34 56', '0612345678')).toEqual({ erreur: expect.stringContaining('+689 87, 88 ou 89') })
    expect(verifierNouveauNumero('00689 87 12 34 56', PF_MOBILE)).toEqual({ erreur: 'C’est déjà votre numéro.' })
  })
  it('un numéro invalide cite l’exemple de Polynésie seulement une fois ouverte', () => {
    vi.stubEnv('NEXT_PUBLIC_PAYS_INSCRIPTION', 'FR,BE,CH')
    expect(verifierNouveauNumero('abc', '0612345678')).toEqual({ erreur: expect.not.stringContaining('+689') })
    vi.stubEnv('NEXT_PUBLIC_PAYS_INSCRIPTION', 'FR,BE,CH,PF')
    expect(verifierNouveauNumero('abc', '0612345678')).toEqual({ erreur: expect.stringContaining('+689 87 12 34 56 en Polynésie française') })
  })
})
