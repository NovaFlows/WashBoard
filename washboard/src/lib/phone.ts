// Normalisation et validation des numéros de téléphone français.
//
// Le point clé : sans forme canonique, une contrainte d'unicité en base ne
// sert à rien. « 06 12 34 56 78 », « +33612345678 » et « 06.12.34.56.78 »
// désignent la même ligne mais sont trois chaînes différentes — quelqu'un
// pourrait ouvrir trois comptes d'essai avec le même téléphone. On stocke donc
// toujours la même forme : 10 chiffres commençant par 0.

export type PaysTelephone = 'FR' | 'BE' | 'CH' | 'LU' | 'QC' | 'DE' | 'ES'

// Ouverture à la Belgique (2026-11-11). Un numéro français reste stocké en 10 chiffres (06…) ;
// un numéro belge est stocké en forme internationale (+32470123456) : c'est la seule façon de ne
// pas confondre un 0470… belge avec un fixe français (04 70 …). Un Belge qui tape son numéro à la
// belge (0470 12 34 56) n'est reconnu comme tel que là où l'on sait qu'on est en Belgique
// (inscription, page d'un laveur belge) : voir `pays`.
//
// Ouverture à la Suisse (2026-11-13), même principe : un numéro suisse est stocké en +41…
// (+41791234567). Un mobile suisse saisi à la suisse (079 123 45 67) ressemble à s'y méprendre à
// un 07 français : il n'est donc lu comme suisse que là où l'on sait qu'on est en Suisse (page
// d'un laveur suisse). À l'inscription, où l'on ne sait rien, un Suisse écrit son numéro avec +41.

/** Un numéro belge en forme internationale : +32 puis 8 ou 9 chiffres. */
const BELGE = /^\+32[1-9]\d{7,8}$/
/** Un mobile belge : +32 4 suivi de 5-9 puis 7 chiffres (0456, 046x, 047x, 048x, 049x). */
const MOBILE_BELGE = /^\+324[5-9]\d{7}$/
/** Un numéro suisse en forme internationale : +41 puis 9 chiffres (indicatif régional ou mobile compris). */
const SUISSE = /^\+41[1-9]\d{8}$/
/** Un mobile suisse : +41 7 suivi de 5 à 9, puis 7 chiffres (075, 076, 077, 078, 079). */
const MOBILE_SUISSE = /^\+417[5-9]\d{7}$/

// Luxembourg et Québec (2026-11-14). Luxembourg : +352 puis 6 à 9 chiffres, sans zéro de tête
// (les numéros s'écrivent 621 123 456) ; un mobile commence par 6. Québec : +1 puis un indicatif
// régional québécois (514, 438, 450, 418, 581, 819, 873, 579, 367, 263, 354, 468) et 7 chiffres ; on
// n'accepte PAS les autres numéros en +1 (reste du Canada, États-Unis) : le SMS vers l'Amérique du
// Nord est la cible habituelle de la fraude aux SMS, et WashBoard n'y a pas de clientèle.
// Ni l'un ni l'autre ne confond un numéro français : on ne les lit sans « + » que là où l'on sait
// de quel pays on parle (liste déroulante de l'inscription, page d'un laveur de ce pays).

/** Un numéro luxembourgeois en forme internationale : +352 puis 6 à 9 chiffres, premier chiffre 2 à 9. */
const LUXEMBOURG = /^\+352[2-9]\d{5,8}$/
/** Un mobile luxembourgeois : +352 6 puis 8 chiffres (621, 628, 661, 668, 691…). */
const MOBILE_LUXEMBOURG = /^\+3526\d{8}$/
const INDICATIFS_QUEBEC = '(?:263|354|367|418|438|450|468|514|579|581|819|873)'
/** Un numéro québécois en forme internationale : +1, un indicatif régional du Québec, puis 7 chiffres. */
const QUEBEC = new RegExp(`^\\+1${INDICATIFS_QUEBEC}[2-9]\\d{6}$`)

// Allemagne et Espagne (2026-11-15). Allemagne : +49 puis 7 à 13 chiffres, sans le zéro de tête (0176 12345678
// s'écrit +49 176 12345678) ; un mobile commence par 15, 16 ou 17 (0151…, 0160…, 0170…). Espagne : +34 puis
// 9 chiffres commençant par 6 à 9, sans zéro de tête ; un mobile commence par 6, ou par 71 à 74. Comme pour
// le Luxembourg, on ne les lit SANS « + » que là où l'on sait de quel pays on parle (liste de l'inscription) :
// un numéro espagnol à 9 chiffres ressemble à un mobile luxembourgeois.

/** Un numéro allemand en forme internationale : +49, premier chiffre 1 à 9, 7 à 13 chiffres au total. */
const ALLEMAGNE = /^\+49[1-9]\d{6,12}$/
/** Un mobile allemand : +49 15x, 16x ou 17x, puis 7 ou 8 chiffres. */
export const MOBILE_ALLEMAGNE = /^\+491[567]\d{8,9}$/
/** Un numéro espagnol en forme internationale : +34 puis 9 chiffres commençant par 6 à 9. */
const ESPAGNE = /^\+34[6-9]\d{8}$/
/** Un mobile espagnol : +34 6xx xxx xxx, ou 71x à 74x. */
export const MOBILE_ESPAGNE = /^\+34(?:6\d{8}|7[1-4]\d{7})$/

// Polynésie française, Nouvelle-Calédonie, Wallis-et-Futuna, Saint-Pierre-et-Miquelon (2026-12) : hors du
// plan à 10 chiffres, donc stockés en forme internationale (+68987123456), comme la Belgique, et lus
// seulement avec « + » ou « 00 » (6 chiffres seuls ne disent pas de quel territoire ils viennent).
// Hors de `PaysTelephone` : facturation et franc Pacifique ne sont pas traités.
// Plages : métadonnées libphonenumber (Google), recoupées avec les avis UIT et Wikipédia.
//   PF : 8 chiffres ; fixes 40, 49 ; mobiles 87, 88, 89.
//   NC : 6 chiffres ; fixes 20, 23-29, 30-35, 41-47, 88 (cabines) ; mobiles 5x, 7x, 80-87, 89, 9x.
//   WF : 6 chiffres ; 50, 68 (avis UIT 2001), 72 (fixe et mobile), 82, 83 (mobiles).
//   PM : 6 chiffres ; l'UIT (2004) donne 41 fixe, 55 mobile ; libphonenumber ouvre tout 2x-9x, dont
//        seules les séries fixes (41, 45-47, 51) sont exclues des mobiles.

export type TerritoireLointain = 'PF' | 'NC' | 'WF' | 'PM'

const TERRITOIRES_LOINTAINS: Readonly<Record<TerritoireLointain, { indicatif: string; valide: RegExp; mobile: RegExp }>> = {
  PF: { indicatif: '689', valide: /^(?:40|49|8[7-9])\d{6}$/, mobile: /^8[7-9]\d{6}$/ },
  NC: { indicatif: '687', valide: /^(?:2[03-9]|3[0-5]|4[1-7]|88|[579]\d|8[0-79])\d{4}$/, mobile: /^(?:[579]\d|8[0-79])\d{4}$/ },
  WF: { indicatif: '681', valide: /^(?:50|68|72|8[23])\d{4}$/, mobile: /^(?:72|8[23])\d{4}$/ },
  PM: { indicatif: '508', valide: /^[2-9]\d{5}$/, mobile: /^(?:[236-9]\d|4[02-489]|5[02-9])\d{4}$/ },
}

const INDICATIF_VERS_TERRITOIRE: Readonly<Record<string, TerritoireLointain>> = { '689': 'PF', '687': 'NC', '681': 'WF', '508': 'PM' }

/** Le territoire d'un numéro canonique (+689…, +687…, +681…, +508…), ou `null`. Ne valide pas le reste. */
export function territoireLointain(canonique: string | null | undefined): TerritoireLointain | null {
  const m = /^\+(689|687|681|508)\d/.exec(canonique ?? '')
  return m ? INDICATIF_VERS_TERRITOIRE[m[1]] : null
}

/** Un numéro canonique de ces territoires est-il un mobile (donc capable de recevoir un SMS) ? */
export function estMobileLointain(canonique: string | null | undefined): boolean {
  const t = territoireLointain(canonique)
  if (!t) return false
  const { indicatif, mobile } = TERRITOIRES_LOINTAINS[t]
  return mobile.test((canonique as string).slice(indicatif.length + 1))
}

/** « +689 87 12 34 56 » (ou 00689…) → +68987123456 ; `undefined` si ce n'est pas l'un de ces indicatifs,
 *  `null` s'il l'est mais que le reste ne colle pas (longueur, série inconnue). */
function depuisTerritoireLointain(n: string): string | null | undefined {
  const m = /^(?:\+|00)(689|687|681|508)(.*)$/.exec(n)
  if (!m) return undefined
  return TERRITOIRES_LOINTAINS[INDICATIF_VERS_TERRITOIRE[m[1]]].valide.test(m[2]) ? `+${m[1]}${m[2]}` : null
}

// Outre-mer (2026-11-26, demande d'Azura, laveur à Cayenne). Un numéro des DOM fait partie du plan
// français : il s'écrit et se stocke en 10 chiffres (0694 12 34 56), comme un numéro de métropole, et
// s'appelle tel quel depuis la France entière. Seule sa forme INTERNATIONALE diffère : +594 694 12 34 56,
// pas +33 694… (numéro qui n'existe pas). Avant ce correctif, le code de confirmation par SMS et les
// liens WhatsApp partaient en +33 : le laveur guyanais ne recevait rien et ses clients tombaient dans le vide.
// Le préfixe (les 4 premiers chiffres) dit de quel territoire vient le numéro (plan de l'Arcep).

/** Indicatif international d'un numéro d'outre-mer, d'après ses 4 premiers chiffres (forme 0XXX). */
export const INDICATIF_OUTRE_MER: Readonly<Record<string, string>> = {
  // Guadeloupe, Saint-Martin, Saint-Barthélemy
  '0590': '590', '0690': '590', '0691': '590',
  // Guyane
  '0594': '594', '0694': '594',
  // Martinique
  '0596': '596', '0696': '596', '0697': '596',
  // La Réunion et Mayotte (même indicatif)
  '0262': '262', '0263': '262', '0692': '262', '0693': '262', '0269': '262', '0639': '262',
}

/** L'indicatif d'outre-mer d'un numéro à 10 chiffres (0694…), ou `null` pour un numéro de métropole. */
function indicatifOutreMer(dixChiffres: string): string | null {
  return /^0\d{9}$/.test(dixChiffres) ? INDICATIF_OUTRE_MER[dixChiffres.slice(0, 4)] ?? null : null
}

/** « +594 694 12 34 56 » (ou 00594…, ou 594694123456 collé) → 0694123456, si le préfixe va bien avec
 *  l'indicatif ; `undefined` si ce n'est pas un indicatif d'outre-mer, `null` s'il l'est mais que le
 *  reste ne colle pas (on ne devine pas). */
function depuisOutreMer(n: string): string | null | undefined {
  const m = /^(?:\+|00)?(590|594|596|262)(\d+)$/.exec(n)
  if (!m || (!n.startsWith('+') && !n.startsWith('00') && n.length !== 12)) return undefined
  const national = '0' + m[2]
  return national.length === 10 && indicatifOutreMer(national) === m[1] ? national : null
}

/** Forme internationale (E.164, sans « + ») d'un numéro canonique : 33… en métropole, 594… en
 *  Guyane, 262… à La Réunion, etc. ; les numéros déjà en +32/+41… sont rendus sans leur « + ». */
export function chiffresInternationaux(canonique: string): string {
  const chiffres = canonique.replace(/\D/g, '')
  if (!chiffres.startsWith('0')) return chiffres
  return (indicatifOutreMer(chiffres) ?? '33') + chiffres.slice(1)
}

/** Forme canonique d'un numéro : 10 chiffres pour un numéro français, +32… pour un numéro belge,
 *  +41… pour un numéro suisse. Renvoie `null` si l'entrée n'est pas exploitable — l'appelant décide
 *  quoi en faire, on ne devine pas. `pays` ('BE', 'CH') permet de lire un numéro saisi à la
 *  belge (0470 12 34 56) ou à la suisse (079 123 45 67). */
export function normalizePhone(brut: string | null | undefined, pays: PaysTelephone = 'FR'): string | null {
  if (!brut) return null

  // On garde les chiffres et un éventuel « + » de tête ; espaces, points,
  // tirets et parenthèses sont du bruit de saisie.
  let n = String(brut).trim().replace(/[\s.\-()]/g, '')

  // Belgique : forme internationale (+32, 0032, ou 32 collé) — jamais ambiguë.
  const intl = n.startsWith('+32') ? n : n.startsWith('0032') ? '+' + n.slice(2) : /^32[1-9]\d{7,8}$/.test(n) ? '+' + n : null
  if (intl) return BELGE.test(intl) ? intl : null
  // Saisie à la belge, seulement quand on sait qu'on est en Belgique : 0470 12 34 56, 02 123 45 67.
  if (pays === 'BE' && /^0[1-9]\d{7,8}$/.test(n)) return '+32' + n.slice(1)

  // Suisse : forme internationale (+41, 0041) — jamais ambiguë. Le « 41 » collé n'est PAS lu
  // comme suisse : 41 est aussi un début de numéro français (04 1…) une fois le 0 tombé.
  const intlCh = n.startsWith('+41') ? n : n.startsWith('0041') ? '+' + n.slice(2) : null
  if (intlCh) return SUISSE.test(intlCh) ? intlCh : null
  // Saisie à la suisse, seulement quand on sait qu'on est en Suisse : 079 123 45 67, 022 123 45 67.
  if (pays === 'CH' && /^0[1-9]\d{8}$/.test(n)) return '+41' + n.slice(1)

  // Luxembourg : forme internationale (+352, 00352) — jamais ambiguë ; saisie locale (sans zéro)
  // seulement quand on sait qu'on est au Luxembourg.
  const intlLu = n.startsWith('+352') ? n : n.startsWith('00352') ? '+' + n.slice(2) : null
  if (intlLu) return LUXEMBOURG.test(intlLu) ? intlLu : null
  if (pays === 'LU' && /^[2-9]\d{5,8}$/.test(n)) return '+352' + n

  // Allemagne : +49 (ou 0049) — jamais ambigu ; « +49(0)176… » porte un zéro de trop, on le retire.
  // Saisie à l'allemande (0176 12345678), seulement quand on sait qu'on est en Allemagne.
  const intlDe = n.startsWith('+49') ? n.replace(/^\+490/, '+49') : n.startsWith('0049') ? '+' + n.slice(2).replace(/^490/, '49') : null
  if (intlDe) return ALLEMAGNE.test(intlDe) ? intlDe : null
  if (pays === 'DE' && /^0[1-9]\d{6,12}$/.test(n)) return '+49' + n.slice(1)

  // Espagne : +34 (ou 0034) ; saisie locale (612 34 56 78, sans zéro) seulement quand on sait qu'on est en Espagne.
  const intlEs = n.startsWith('+34') ? n : n.startsWith('0034') ? '+' + n.slice(2) : null
  if (intlEs) return ESPAGNE.test(intlEs) ? intlEs : null
  if (pays === 'ES' && /^[6-9]\d{8}$/.test(n)) return '+34' + n

  // Québec : +1 (ou 001) puis un indicatif québécois ; saisie locale, avec ou sans le « 1 » de tête,
  // seulement quand on sait qu'on est au Québec.
  const intlQc = n.startsWith('+1') ? n : n.startsWith('001') ? '+' + n.slice(2) : null
  if (intlQc) return QUEBEC.test(intlQc) ? intlQc : null
  if (pays === 'QC') {
    const m = /^1?([2-9]\d{9})$/.exec(n)
    if (m && QUEBEC.test('+1' + m[1])) return '+1' + m[1]
  }

  // Pacifique et Saint-Pierre-et-Miquelon : +689, +687, +681, +508 → forme internationale.
  const lointain = depuisTerritoireLointain(n)
  if (lointain !== undefined) return lointain

  // Outre-mer : +594, +590, +596, +262 → 10 chiffres, comme un numéro de métropole.
  const dom = depuisOutreMer(n)
  if (dom !== undefined) return dom

  if (n.startsWith('+33')) n = '0' + n.slice(3)
  else if (n.startsWith('0033')) n = '0' + n.slice(4)
  else if (n.startsWith('33') && n.length === 11) n = '0' + n.slice(2)

  if (!/^0[1-9]\d{8}$/.test(n)) return null
  return n
}

/** Le numéro est-il un numéro français exploitable ? */
export function isValidPhone(brut: string | null | undefined): boolean {
  return normalizePhone(brut) !== null
}

/** Un numéro sous la forme attendue par une URL `wa.me` (WhatsApp) : chiffres
 *  seuls, préfixés `33` à la place d'un `0` initial français. Extraite de
 *  `contact.ts` (`openWhatsapp`) le 2026-09-24 pour être testée et réutilisée
 *  ailleurs (agenda v2, « Proposer ce créneau ») — comportement inchangé au
 *  chiffre près : contrairement à `normalizePhone`, elle ne valide rien et ne
 *  renvoie jamais `null`. Un numéro imparfait déjà en base (fixe, étranger,
 *  saisie libre) continue donc de produire un lien WhatsApp, comme avant
 *  cette extraction — l'appelant doit vérifier que le téléphone existe avant
 *  d'appeler cette fonction, elle ne le fait pas non plus. */
export function whatsappDigits(brut: string): string {
  // Outre-mer (2026-11-26) : 0694… devient 594694…, plus 33694… (numéro inexistant).
  return chiffresInternationaux(brut)
}

/** Est-ce un mobile (06 ou 07 en France, 04xx en Belgique, 07x en Suisse) ? Utile quand un SMS doit
 *  pouvoir arriver — un fixe accepterait la saisie mais ne recevrait jamais le message. */
export function isMobilePhone(brut: string | null | undefined, pays: PaysTelephone = 'FR'): boolean {
  const n = normalizePhone(brut, pays)
  // Québec : aucun préfixe ne distingue un mobile d'un fixe, tout numéro québécois est accepté.
  return n !== null && (/^0[67]/.test(n) || MOBILE_BELGE.test(n) || MOBILE_SUISSE.test(n) || MOBILE_LUXEMBOURG.test(n) || QUEBEC.test(n) || MOBILE_ALLEMAGNE.test(n) || MOBILE_ESPAGNE.test(n) || estMobileLointain(n))
}

/** Le pays d'un numéro canonique : « +32… » est belge, « +41… » suisse, le reste français. */
export function paysDuTelephone(brut: string | null | undefined): PaysTelephone {
  const n = String(brut ?? '').trim().replace(/[\s.\-()]/g, '')
  if (/^(\+32|0032)/.test(n)) return 'BE'
  if (/^(\+41|0041)/.test(n)) return 'CH'
  if (/^(\+352|00352)/.test(n)) return 'LU'
  if (/^(\+49|0049)/.test(n)) return 'DE'
  if (/^(\+34|0034)/.test(n)) return 'ES'
  if (new RegExp(`^(\\+1|001)${INDICATIFS_QUEBEC}`).test(n)) return 'QC'
  return 'FR'
}

/** Mobile à qui envoyer un code par SMS : français (06, 07), belge (04xx) ou suisse (+41 7x).
 *  Renvoie la forme canonique (10 chiffres, +32… ou +41…), ou `null`. Le numéro 04xx saisi à la
 *  belge est lu comme belge : à l'inscription, un fixe français (04 …) ne pourrait de toute façon
 *  pas recevoir de SMS. Un mobile suisse, lui, doit être écrit avec +41 (ou 0041) : 079… serait
 *  lu comme un 07 français. */
export function normaliserMobile(brut: string | null | undefined): string | null {
  const fr = normalizePhone(brut)
  if (fr && /^0[67]\d{8}$/.test(fr)) return fr
  if (fr && MOBILE_SUISSE.test(fr)) return fr
  const be = normalizePhone(brut, 'BE')
  if (be && MOBILE_BELGE.test(be)) return be
  // Luxembourg (6xx xxx xxx) et Québec (514 234 5678) : lus sans indicatif seulement ici, là où le
  // numéro est de toute façon un mobile attendu ; leur ouverture à l'inscription est un réglage
  // (`lib/paysInscription.ts`), pas une conséquence de ce format.
  const lu = normalizePhone(brut, 'LU')
  if (lu && MOBILE_LUXEMBOURG.test(lu)) return lu
  // Allemagne et Espagne : seulement avec leur indicatif (+49 / +34) — voir l'en-tête, un 9 chiffres espagnol
  // se confondrait avec un mobile luxembourgeois. À l'inscription, la liste de pays ajoute l'indicatif.
  const etranger = normalizePhone(brut)
  if (etranger && (MOBILE_ALLEMAGNE.test(etranger) || MOBILE_ESPAGNE.test(etranger) || estMobileLointain(etranger))) return etranger
  const qc = normalizePhone(brut, 'QC')
  return qc && QUEBEC.test(qc) ? qc : null
}

/** Affichage lisible : 06 12 34 56 78. Renvoie l'entrée telle quelle si elle
 *  n'est pas normalisable, plutôt que de masquer une donnée existante. */
export function formatPhone(brut: string | null | undefined): string {
  const n = normalizePhone(brut)
  if (!n) return String(brut ?? '')
  // Suisse : +41 79 123 45 67 (mobile ou fixe, indicatif sur deux chiffres).
  if (n.startsWith('+41')) {
    const reste = n.slice(3)
    return `+41 ${reste.slice(0, 2)} ${reste.slice(2, 5)} ${reste.slice(5, 7)} ${reste.slice(7)}`
  }
  // Allemagne : +49 176 12345678 (indicatif du mobile sur trois chiffres, puis le reste).
  if (n.startsWith('+49')) return `+49 ${n.slice(3, 6)} ${n.slice(6)}`
  // Espagne : +34 612 345 678.
  if (n.startsWith('+34')) return `+34 ${n.slice(3, 6)} ${n.slice(6, 9)} ${n.slice(9)}`
  // Luxembourg : +352 621 123 456.
  if (n.startsWith('+352')) {
    const reste = n.slice(4)
    return `+352 ${reste.replace(/(\d{3})(?=\d)/g, '$1 ').trim()}`
  }
  // Pacifique et Saint-Pierre-et-Miquelon : +689 87 12 34 56, +687 75 12 34.
  const lointain = territoireLointain(n)
  if (lointain) {
    const { indicatif } = TERRITOIRES_LOINTAINS[lointain]
    return `+${indicatif} ${n.slice(indicatif.length + 1).replace(/(\d{2})(?=\d)/g, '$1 ')}`
  }
  // Québec : +1 514 234 5678.
  if (n.startsWith('+1')) return `+1 ${n.slice(2, 5)} ${n.slice(5, 8)} ${n.slice(8)}`
  // Belge : +32 470 12 34 56 (mobile) ou +32 2 123 45 67 (fixe).
  if (n.startsWith('+32')) {
    const reste = n.slice(3)
    return reste.startsWith('4')
      ? `+32 ${reste.slice(0, 3)} ${reste.slice(3, 5)} ${reste.slice(5, 7)} ${reste.slice(7)}`
      : `+32 ${reste.slice(0, 1)} ${reste.slice(1, 4)} ${reste.slice(4, 6)} ${reste.slice(6)}`.trim()
  }
  return n.replace(/(\d{2})(?=\d)/g, '$1 ').trim()
}

// ── Choix du pays à l'inscription (2026-11-14) ──────────────────────────────────────────────────
//
// Une liste déroulante (FR +33, BE +32, CH +41) précède le champ du numéro : on sait alors de quel pays il
// vient, y compris pour un mobile suisse (079…) qu'on ne pouvait pas distinguer d'un 07 français.
// Le pays, une fois le numéro confirmé par SMS, décide du format de l'identifiant d'entreprise et
// des mentions du profil (`lib/facture.ts`, `reglesPays`).

export type ChoixPaysTelephone = { code: PaysTelephone; indicatif: string; libelle: string; exemple: string }

export const PAYS_TELEPHONE: readonly ChoixPaysTelephone[] = [
  { code: 'FR', indicatif: '+33', libelle: 'France', exemple: '06 12 34 56 78' },
  { code: 'BE', indicatif: '+32', libelle: 'Belgique', exemple: '0470 12 34 56' },
  { code: 'CH', indicatif: '+41', libelle: 'Suisse', exemple: '079 123 45 67' },
  { code: 'LU', indicatif: '+352', libelle: 'Luxembourg', exemple: '621 123 456' },
  { code: 'QC', indicatif: '+1', libelle: 'Québec', exemple: '514 234 5678' },
  { code: 'DE', indicatif: '+49', libelle: 'Allemagne', exemple: '0176 12345678' },
  { code: 'ES', indicatif: '+34', libelle: 'Espagne', exemple: '612 34 56 78' },
]

/** Le numéro saisi dans le champ, sous le pays choisi dans la liste, en forme canonique
 *  (06… / +32… / +41…) ; `null` s'il est inutilisable. Le zéro de tête peut manquer (« 470 12 34 56 »),
 *  et un numéro tapé en entier avec son indicatif (« +41 79… ») est lu tel quel, quel que soit le pays
 *  choisi : on ne devine pas contre ce que la personne a écrit. */
export function telephoneDuPays(brut: string | null | undefined, pays: PaysTelephone): string | null {
  const n = String(brut ?? '').trim().replace(/[\s.\-()]/g, '')
  if (!n) return null
  if (n.startsWith('+') || n.startsWith('00')) return normalizePhone(n, pays)
  // Luxembourg et Québec n'ont pas de zéro de tête : le numéro se lit tel quel.
  if (pays === 'LU' || pays === 'QC' || pays === 'ES') return normalizePhone(n, pays)
  if (pays === 'DE') return normalizePhone(/^0/.test(n) ? n : '0' + n, pays)
  return normalizePhone(/^0/.test(n) ? n : '0' + n, pays)
}

/** Numéros autorisés à porter plusieurs comptes.
 *
 *  L'unicité du téléphone existe pour empêcher d'ouvrir plusieurs essais
 *  gratuits avec des adresses email différentes. Elle gêne une seule
 *  personne légitime : Alexandre, qui a besoin de plusieurs comptes de test
 *  sur son propre numéro.
 *
 *  La liste passe par une variable d'environnement, jamais par le code : le
 *  dépôt est public, et un numéro de téléphone y resterait inscrit pour
 *  toujours dans l'historique.
 *
 *  Format attendu : numéros séparés par des virgules, dans n'importe quelle
 *  écriture (ils sont normalisés ici).
 */
export function isPhoneExemptFromUniqueness(brut: string | null | undefined): boolean {
  const numero = normalizePhone(brut)
  if (!numero) return false

  const liste = process.env.PHONE_UNIQUENESS_EXEMPT
  if (!liste) return false

  return liste
    .split(',')
    .map(n => normalizePhone(n))
    .some(n => n !== null && n === numero)
}
