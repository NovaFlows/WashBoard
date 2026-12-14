import { describe, it, expect } from 'vitest'
import { normalizePhone, isMobilePhone, paysDuTelephone, whatsappDigits, formatPhone, normaliserMobile, telephoneDuPays, chiffresInternationaux, type PaysTelephone } from './phone'
import { normalizePhone as versSms } from './sms'
import { estMobileFrancais, telephoneMasque, phraseMobileRequis } from './codeSms'
import { verifierNouveauNumero } from './changerTelephone'
import attendu from './phoneNonRegression.attendu.json'

// Garde-fou de l'ouverture au Pacifique et à Saint-Pierre-et-Miquelon (2026-12) : la sortie de chaque
// fonction publique touchée, pour des numéros existants, a été relevée sur master AVANT la modification
// (fichier .attendu.json) et doit rester identique, au caractère près.

const ENTREES = [
  '06 12 34 56 78', '07.12.34.56.78', '0612345678', '01 23 45 67 89', '04 70 12 34 56', '09 12 34 56 78', '0812345678', '0012345678',
  '+33 6 12 34 56 78', '+33612345678', '0033612345678', '33612345678', '0033 1 23 45 67 89',
  '0694123456', '+594 694 12 34 56', '+590 690 12 34 56', '0596123456', '+596 696 12 34 56', '+262 692 12 34 56', '0639123456', '+594 594 12 34 56',
  '+32 470 12 34 56', '0470 12 34 56', '0032470123456', '32470123456', '+32 2 123 45 67', '+32 4 12 34 56',
  '+41 79 123 45 67', '079 123 45 67', '0041791234567', '+41 22 123 45 67', '41791234567',
  '+352 621 123 456', '621 123 456', '00352621123456', '+352 26 12 34 56',
  '+1 514 234 5678', '514 234 5678', '1 514 234 5678', '+1 212 234 5678', '001 514 234 5678',
  '+49 176 12345678', '0176 12345678', '+49(0)176 12345678', '0049 176 12345678', '+49 30 1234567',
  '+34 612 34 56 78', '612 34 56 78', '0034612345678', '+34 512 34 56 78',
  '0687123456', '87 12 34 56', '689 87 12 34 56', '508551234', '681821234', '687751234', '+33 6 87 12 34 56', '0689 12 34 56',
  '+44 7911 123456', '+212 612345678', '+1', '+', '', '   ', 'abc', '12345', '+3312345', '06 12 34 56 7', '06 12 34 56 789',
]

const PAYS: PaysTelephone[] = ['FR', 'BE', 'CH', 'LU', 'QC', 'DE', 'ES']
const TOUS_OUVERTS = { NEXT_PUBLIC_PAYS_INSCRIPTION: 'FR,BE,CH,LU,QC,DE,ES' }

function sortie(e: string) {
  const o: Record<string, unknown> = {}
  for (const p of PAYS) {
    o[`normalizePhone_${p}`] = normalizePhone(e, p)
    o[`isMobilePhone_${p}`] = isMobilePhone(e, p)
    o[`telephoneDuPays_${p}`] = telephoneDuPays(e, p)
  }
  o.paysDuTelephone = paysDuTelephone(e)
  o.whatsappDigits = whatsappDigits(e)
  o.chiffresInternationaux = chiffresInternationaux(e)
  o.formatPhone = formatPhone(e)
  o.normaliserMobile = normaliserMobile(e)
  o.sms = versSms(e)
  o.estMobileFrancais = estMobileFrancais(e, {})
  o.estMobileFrancaisOuverts = estMobileFrancais(e, TOUS_OUVERTS)
  o.telephoneMasque = telephoneMasque(e)
  o.verifierNouveauNumero = verifierNouveauNumero(e, '0612345678')
  return o
}


describe('non-régression : numéros existants', () => {
  it('chaque fonction publique rend la même sortie qu’avant', () => {
    for (const e of ENTREES) expect(sortie(e), JSON.stringify(e)).toEqual(attendu.sorties[e as keyof typeof attendu.sorties])
  })

  it('les phrases d’aide à la saisie sont inchangées sans territoire ouvert', () => {
    const phrases = [{}, TOUS_OUVERTS, { NEXT_PUBLIC_PAYS_INSCRIPTION: 'LU' }].map(env => phraseMobileRequis(env))
    expect(phrases).toEqual(attendu.phrases)
  })
})
