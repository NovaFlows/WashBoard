import { INDICATIF_OUTRE_MER, normalizePhone, normaliserMobile, paysDuTelephone, territoireLointain, type PaysTelephone, type TerritoireLointain } from './phone'
import type { Traducteur } from './i18n/traduire'

// Logique pure du champ téléphone « indicatif + numéro » (components/ui/ChampTelephone.tsx).
//
// Règle d'or : le champ ne fabrique aucun format. La valeur envoyée est `normalizePhone('+' + indicatif +
// chiffres)`, SANS indice de pays : c'est exactement ce que lisait le serveur pour un numéro tapé avec son
// indicatif (10 chiffres en France et outre-mer, +32… à l'étranger, +689… dans le Pacifique).

export type CodePaysChamp = 'FR' | 'BE' | 'CH' | 'LU' | 'DE' | 'ES' | 'GP' | 'MQ' | 'GF' | 'RE' | 'YT' | TerritoireLointain

export type PaysChamp = {
  code: CodePaysChamp
  libelle: string
  /** Avec le « + » : « +33 ». */
  indicatif: string
  /** Placeholder, et modèle du regroupement des chiffres à la sortie du champ. */
  exemple: string
  /** Le zéro de tête s'écrit (06…, 0470…) : on le montre, il est ignoré à la reconstruction. */
  zero: boolean
  /** 0 = nos pays, 1 = outre-mer, 2 = Pacifique et Saint-Pierre. */
  groupe: 0 | 1 | 2
  /** Mots de recherche en plus du libellé, sans accent. */
  alias: readonly string[]
}

export const GROUPES_CHAMP = ['Nos pays', 'Outre-mer', 'Pacifique et Saint-Pierre'] as const

// Le +1 (Québec) est volontairement absent : fermé à l'inscription (fuseau), SMS refusés vers l'Amérique du Nord.
export const PAYS_CHAMP: readonly PaysChamp[] = [
  { code: 'FR', libelle: 'France', indicatif: '+33', exemple: '06 12 34 56 78', zero: true, groupe: 0, alias: [] },
  { code: 'BE', libelle: 'Belgique', indicatif: '+32', exemple: '0470 12 34 56', zero: true, groupe: 0, alias: ['belgie'] },
  { code: 'CH', libelle: 'Suisse', indicatif: '+41', exemple: '079 123 45 67', zero: true, groupe: 0, alias: ['schweiz', 'svizzera'] },
  { code: 'LU', libelle: 'Luxembourg', indicatif: '+352', exemple: '621 123 456', zero: false, groupe: 0, alias: [] },
  { code: 'DE', libelle: 'Allemagne', indicatif: '+49', exemple: '0176 12345678', zero: true, groupe: 0, alias: ['deutschland'] },
  { code: 'ES', libelle: 'Espagne', indicatif: '+34', exemple: '612 34 56 78', zero: false, groupe: 0, alias: ['espana'] },
  { code: 'GP', libelle: 'Guadeloupe', indicatif: '+590', exemple: '0690 12 34 56', zero: true, groupe: 1, alias: ['saint-martin', 'saint-barthelemy'] },
  { code: 'MQ', libelle: 'Martinique', indicatif: '+596', exemple: '0696 12 34 56', zero: true, groupe: 1, alias: [] },
  { code: 'GF', libelle: 'Guyane', indicatif: '+594', exemple: '0694 12 34 56', zero: true, groupe: 1, alias: ['cayenne'] },
  { code: 'RE', libelle: 'La Réunion', indicatif: '+262', exemple: '0692 12 34 56', zero: true, groupe: 1, alias: ['reunion'] },
  { code: 'YT', libelle: 'Mayotte', indicatif: '+262', exemple: '0639 12 34 56', zero: true, groupe: 1, alias: [] },
  { code: 'PF', libelle: 'Polynésie française', indicatif: '+689', exemple: '87 12 34 56', zero: false, groupe: 2, alias: ['tahiti'] },
  { code: 'NC', libelle: 'Nouvelle-Calédonie', indicatif: '+687', exemple: '75 12 34', zero: false, groupe: 2, alias: ['noumea', 'caledonie'] },
  { code: 'WF', libelle: 'Wallis-et-Futuna', indicatif: '+681', exemple: '82 12 34', zero: false, groupe: 2, alias: ['futuna'] },
  { code: 'PM', libelle: 'Saint-Pierre-et-Miquelon', indicatif: '+508', exemple: '55 12 34', zero: false, groupe: 2, alias: ['miquelon'] },
]

/** Pays du plan de numérotation français : leur numéro se stocke en 10 chiffres. */
const PLAN_FRANCAIS: readonly CodePaysChamp[] = ['FR', 'GP', 'MQ', 'GF', 'RE', 'YT']
export const CODES_OUTRE_MER: readonly CodePaysChamp[] = ['GP', 'MQ', 'GF', 'RE', 'YT']
const MAYOTTE = ['0269', '0639']

export const paysChamp = (code: CodePaysChamp): PaysChamp => PAYS_CHAMP.find(p => p.code === code) ?? PAYS_CHAMP[0]

export function estCodePaysChamp(valeur: unknown): valeur is CodePaysChamp {
  return PAYS_CHAMP.some(p => p.code === valeur)
}

const chiffres = (s: string) => s.replace(/\D/g, '')
const sansAccent = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const nbChiffresExemple = (code: CodePaysChamp) => chiffres(paysChamp(code).exemple).length

/** Le code d'un numéro d'outre-mer à 10 chiffres (0694…), ou `null` pour la métropole. */
function codeOutreMer(dixChiffres: string): CodePaysChamp | null {
  const ind = INDICATIF_OUTRE_MER[dixChiffres.slice(0, 4)]
  if (!ind) return null
  if (ind === '590') return 'GP'
  if (ind === '596') return 'MQ'
  if (ind === '594') return 'GF'
  return MAYOTTE.includes(dixChiffres.slice(0, 4)) ? 'YT' : 'RE'
}

/** Regroupe les chiffres comme l'exemple du pays, seulement si leur nombre colle ; sinon tel quel. */
export function grouper(code: CodePaysChamp, saisie: string): string {
  const d = chiffres(saisie)
  const tailles = paysChamp(code).exemple.split(' ').map(s => s.length)
  if (d.length !== tailles.reduce((a, b) => a + b, 0)) return saisie
  let i = 0
  return tailles.map(t => { const s = d.slice(i, i + t); i += t; return s }).join(' ')
}

/** La valeur du champ : le canonique s'il est valide, sinon la chaîne reconstruite brute (« +33612 »). */
export function composer(code: CodePaysChamp, saisie: string): { valeur: string; canonique: string | null } {
  const tous = chiffres(saisie)
  const d = tous.replace(/^0+/, '')
  if (!d) return { valeur: '', canonique: null }
  const brut = `+${paysChamp(code).indicatif.slice(1)}${d}`
  // Lettres ou « + » restés dans la case : normalizePhone() les refuserait, on ne les jette pas en silence.
  // Pays sans 0 en tête (LU, ES, Pacifique) : un 0 initial n'appartient à aucun de leurs numéros ; l'ôter
  // ferait d'un 06 français un mobile espagnol ou luxembourgeois valide.
  const zeroEnTrop = !paysChamp(code).zero && tous.startsWith('0')
  // Belgique : dix chiffres, c'est forcément un mobile en 04 ; un 06 ou 07 de dix chiffres est français.
  const pasBelge = code === 'BE' && /^0[1-35-9]\d{8}$/.test(tous)
  const canonique = /[^\d\s.\-()]/.test(saisie) || zeroEnTrop || pasBelge ? null : normalizePhone(brut)
  // Refusé par ces deux règles : la valeur garde son 0, pour que les contrôles des écrans la refusent aussi.
  if (zeroEnTrop || pasBelge) return { valeur: `+${paysChamp(code).indicatif.slice(1)}${tous}`, canonique: null }
  return { valeur: canonique ?? brut, canonique }
}

/** Un numéro enregistré, en pays + texte de la case ; `null` s'il est illisible (il reste alors tel quel). */
export function decomposer(enregistre: string | null | undefined): { code: CodePaysChamp; saisie: string } | null {
  const c = normalizePhone(enregistre)
  if (!c) return null
  if (/^0\d{9}$/.test(c)) {
    const code = codeOutreMer(c) ?? 'FR'
    return { code, saisie: grouper(code, c) }
  }
  const p = PAYS_CHAMP.find(x => !PLAN_FRANCAIS.includes(x.code) && c.startsWith(x.indicatif))
  if (!p) return null
  return { code: p.code, saisie: grouper(p.code, (p.zero ? '0' : '') + c.slice(p.indicatif.length)) }
}

// Plus long indicatif d'abord : +352 avant +35…, sinon un début d'autre pays l'emporterait.
const INDICATIFS_CONNUS = ['352', '590', '594', '596', '262', '689', '687', '681', '508', '33', '32', '41', '49', '34']

export type Detection = { code: CodePaysChamp; reste: string } | { inconnu: true } | null

/** Un numéro complet collé ou rempli automatiquement (« +32 470… », « 0032 470… », « +33 (0)6… »).
 *  `null` : pas un numéro international, ou indicatif encore en cours de frappe (« +3 »). Un numéro sans
 *  « + » ni « 00 » n'est jamais deviné : on ne devine pas contre ce que la personne a écrit. */
export function detecterIndicatif(texte: string): Detection {
  const m = /^(?:\+|00)(\d+)$/.exec(texte.trim().replace(/[\s.\-()]/g, ''))
  if (!m) return null
  const d = m[1]
  const ind = INDICATIFS_CONNUS.find(x => d.startsWith(x))
  if (!ind) return INDICATIFS_CONNUS.some(x => x.startsWith(d)) ? null : { inconnu: true }
  const reste = d.slice(ind.length).replace(/^0/, '')
  const code = ind === '262'
    ? (MAYOTTE.includes('0' + reste.slice(0, 3)) ? 'YT' : 'RE')
    : PAYS_CHAMP.find(p => p.indicatif === '+' + ind)?.code ?? 'FR'
  return { code, reste }
}

/** Le pays par défaut d'après le téléphone du laveur (jamais envoyé au navigateur : seul ce code l'est). */
export function codeParDefautDuTelephone(brut: string | null | undefined): CodePaysChamp {
  const c = normalizePhone(brut) ?? String(brut ?? '').trim()
  const territoire = territoireLointain(c)
  if (territoire) return territoire
  if (/^0\d{9}$/.test(c)) return codeOutreMer(c) ?? 'FR'
  const pays: PaysTelephone = paysDuTelephone(c)
  return pays === 'QC' ? 'FR' : pays
}

/** Pays proposés quand le SMS de confirmation est en jeu (inscription, changement de numéro) : les pays
 *  ouverts, l'outre-mer (même plan que la France) et les territoires ouverts, dans l'ordre de la liste. */
export function codesVerrouilles(ouverts: readonly PaysTelephone[], territoires: readonly TerritoireLointain[]): CodePaysChamp[] {
  const ok = new Set<string>([...ouverts, ...CODES_OUTRE_MER, ...territoires])
  return PAYS_CHAMP.map(p => p.code).filter(c => ok.has(c))
}

/** Indicatif de départ d'après le pays de la connexion (code ISO, en-tête Vercel) ; France s'il est inconnu ou fermé. */
export function codeDepuisConnexion(pays: string | null | undefined, autorises: readonly CodePaysChamp[]): CodePaysChamp {
  const code = String(pays ?? '').trim().toUpperCase()
  return estCodePaysChamp(code) && autorises.includes(code) ? code : 'FR'
}

/** Recherche : libellé, indicatif (avec ou sans « + », début compris) et alias, sans accent. */
export function filtrerPays(requete: string, liste: readonly PaysChamp[] = PAYS_CHAMP): PaysChamp[] {
  const f = sansAccent(requete.trim().replace(/^\+/, ''))
  if (!f) return [...liste]
  return liste.filter(p =>
    sansAccent(p.libelle).includes(f) || p.indicatif.slice(1).startsWith(f) || p.alias.some(a => a.includes(f)) || p.code.toLowerCase() === f)
}

// ── État du champ ────────────────────────────────────────────────────────────

export type EtatChamp = {
  code: CodePaysChamp
  texte: string
  /** La case a perdu le focus après une modification. */
  touche: boolean
  /** Indicatif collé qui n'est pas pris en charge. */
  inconnu: boolean
  /** La personne a agi : tant que ce n'est pas le cas, une valeur enregistrée reste telle quelle, sans erreur. */
  modifie: boolean
}

const MAX_CHIFFRES = 15

function apresIndicatif(code: CodePaysChamp, reste: string): string {
  return grouper(code, (paysChamp(code).zero ? '0' : '') + reste)
}

export function etatInitial(valeur: string | null | undefined, codeParDefaut: CodePaysChamp): EtatChamp {
  const base = { touche: false, inconnu: false, modifie: false }
  const brut = String(valeur ?? '')
  if (!brut.trim()) return { code: codeParDefaut, texte: '', ...base }
  const d = decomposer(brut)
  if (d) return { code: d.code, texte: d.saisie, ...base }
  const det = detecterIndicatif(brut)
  if (det && 'code' in det) return { code: det.code, texte: apresIndicatif(det.code, det.reste), ...base }
  return { code: codeParDefaut, texte: brut, ...base }
}

/** Frappe, collage ou remplissage automatique. `annonce` : le pays vers lequel on a basculé, pour le lecteur d'écran. */
export function saisir(etat: EtatChamp, texte: string, autorises?: readonly CodePaysChamp[]): { etat: EtatChamp; annonce: CodePaysChamp | null } {
  if (chiffres(texte).length > MAX_CHIFFRES) return { etat, annonce: null }
  const det = detecterIndicatif(texte)
  if (det && ('inconnu' in det || (autorises && !autorises.includes(det.code)))) {
    return { etat: { ...etat, texte, inconnu: true, modifie: true }, annonce: null }
  }
  if (det) {
    return {
      etat: { ...etat, code: det.code, texte: apresIndicatif(det.code, det.reste), inconnu: false, modifie: true },
      annonce: det.code !== etat.code ? det.code : null,
    }
  }
  return { etat: { ...etat, texte, inconnu: false, modifie: true }, annonce: null }
}

export function choisirPays(etat: EtatChamp, code: CodePaysChamp): EtatChamp {
  return { ...etat, code, texte: grouper(code, etat.texte), inconnu: false, modifie: true }
}

/** Sortie de la case : on regroupe un numéro valide. Une valeur enregistrée non touchée ne bouge pas. */
export function quitter(etat: EtatChamp): EtatChamp {
  if (!etat.modifie) return etat
  return { ...etat, touche: true, texte: composer(etat.code, etat.texte).canonique ? grouper(etat.code, etat.texte) : etat.texte }
}

export type Resultat = { valeur: string; canonique: string | null; valide: boolean }

export function evaluer(etat: EtatChamp, exigerMobile = false): Resultat {
  const { valeur, canonique: lu } = composer(etat.code, etat.texte)
  // Indicatif non pris en charge : les chiffres suivants se liraient sous le pays courant, jamais valides.
  const canonique = etat.inconnu ? null : lu
  const valide = canonique !== null && (!exigerMobile || normaliserMobile(canonique) !== null)
  return { valeur, canonique, valide }
}

export type ErreurChamp = { texte: string; lien: { code: CodePaysChamp; texte: string } | null }

/** L'erreur à montrer, ou `null`. Pas dès le premier chiffre : à la sortie de la case, ou quand le nombre de
 *  chiffres de l'exemple est atteint et que ça reste invalide, ou tout de suite sur un indicatif inconnu. */
export function erreurChamp(etat: EtatChamp, opts: { exigerMobile?: boolean; tutoyer?: boolean }, t: Traducteur): ErreurChamp | null {
  if (!etat.modifie) return null
  const d = chiffres(etat.texte)
  if (etat.inconnu) return { texte: t('Cet indicatif n’est pas pris en charge.'), lien: null }
  if (d.length === 0) return null
  const r = evaluer(etat, opts.exigerMobile)
  if (r.valide) return null
  if (!etat.touche && d.length < nbChiffresExemple(etat.code)) return null
  const p = paysChamp(etat.code)
  const libelle = t(p.libelle)
  if (r.canonique) return { texte: t('Il faut un numéro de mobile (ex. {exemple}) : le code de confirmation arrive par SMS.', { exemple: p.exemple }), lien: null }

  let texte = opts.tutoyer ? t('Indique un numéro valide (ex. {exemple}).', { exemple: p.exemple }) : t('Indiquez un numéro valide (ex. {exemple}).', { exemple: p.exemple })
  let lien: ErreurChamp['lien'] = null
  // Un numéro français tapé sous un autre indicatif : un lien pour basculer, jamais de bascule automatique
  // (un 079… est un mobile suisse valide chez un laveur suisse).
  const national = '0' + d.replace(/^0+/, '')
  const francais = etat.code !== 'FR' && /^0[1-9]\d{8}$/.test(national) ? normalizePhone(national) : null
  const cible = francais ? decomposer(francais)?.code : null
  if (cible && cible !== etat.code) {
    const pc = paysChamp(cible)
    if (PLAN_FRANCAIS.includes(etat.code)) {
      texte = t('Ce numéro n’est pas un numéro de {pays}.', { pays: libelle })
      lien = { code: cible, texte: t('Choisir {pays} ({indicatif})', { pays: t(pc.libelle), indicatif: pc.indicatif }) }
    } else {
      lien = { code: cible, texte: t('Numéro français ? Choisir l’indicatif {pays}', { pays: t(pc.libelle) }) }
    }
  }
  return { texte, lien }
}
