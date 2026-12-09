// Demandes non terminées : un visiteur de la page de réservation d'un laveur a tapé ses coordonnées mais n'a pas
// réservé. Le laveur (offre Pro) retrouve son nom et son numéro dans « Clients › Demandes non terminées » et peut le
// rappeler. Ici, la logique sans écran ni base : ce qui est retenu, quand une demande est « abandonnée », et le message
// de relance. Les écritures sont dans `api/demandes-abandonnees`.

import { z } from 'zod'
import { hasFeature, type AbonnementInfo } from './plan'
import { normalizePhone, paysDuTelephone, type PaysTelephone } from './phone'

/** Une demande reste « en cours » (le visiteur est peut-être encore en train de remplir) pendant ce délai. */
export const DELAI_ABANDON_MIN = 30
/** Conservation : au-delà, la demande est supprimée (cron). Ce n'est pas un client, c'est un contact qu'on n'a pas obtenu. */
export const CONSERVATION_JOURS = 30

export type StatutDemande = 'en_cours' | 'contactee' | 'ignoree'

export const BrouillonSchema = z.object({
  washer_id:    z.string().uuid(),
  session_id:   z.string().uuid(),
  client_name:  z.string().trim().max(120).optional(),
  client_email: z.string().trim().max(200).optional(),
  client_phone: z.string().trim().max(40).optional(),
  service_id:   z.string().uuid().nullish(),
  scheduled_at: z.string().max(40).nullish(),
  /** La ville de l'adresse du visiteur, jamais l'adresse entière : elle ne sert qu'à filtrer par zone. */
  ville:        z.string().trim().max(80).nullish(),
  /** Le département de cette adresse (« 75 », « 2A », « 971 »), déduit du code postal : c'est lui qui sert de zone. */
  departement:  z.string().trim().max(3).nullish(),
})
export type Brouillon = z.infer<typeof BrouillonSchema>

// Sans virgule, parenthèse ni guillemet : l'adresse sert ensuite de valeur dans un filtre `or(...)` de PostgREST.
const EMAIL = /^[^\s@,()"'<>]+@[^\s@,()"'<>]+\.[^\s@,()"'<>]{2,}$/

/** Ce qu'on garde d'un brouillon : un téléphone valide (forme canonique) et/ou un e-mail valide. `null` s'il n'y a rien
 *  à rappeler : une demande sans moyen de contact n'a aucun intérêt pour le laveur, et on ne stocke rien pour rien. */
export function contactRetenu(
  b: Pick<Brouillon, 'client_name' | 'client_email' | 'client_phone'>,
  pays: PaysTelephone = 'FR',
): { nom: string | null; email: string | null; telephone: string | null } | null {
  const telephone = b.client_phone ? normalizePhone(b.client_phone, pays) : null
  const email = b.client_email && EMAIL.test(b.client_email) ? b.client_email.toLowerCase() : null
  if (!telephone && !email) return null
  const nom = b.client_name?.trim() ? b.client_name.trim() : null
  return { nom, email, telephone }
}

/** Le pays dans lequel lire un numéro tapé sans indicatif : celui du laveur (`washers.phone`). */
/** Vrai si l'adresse peut servir telle quelle dans un filtre `or(...)`. */
export const emailSurPourFiltre = (e: string) => EMAIL.test(e)

export const paysDuLaveur = (phoneLaveur: string | null | undefined): PaysTelephone => paysDuTelephone(phoneLaveur)

/** Abandonnée = plus aucune activité depuis `DELAI_ABANDON_MIN` minutes. */
export function estAbandonnee(majIso: string, maintenant: number = Date.now()): boolean {
  const t = new Date(majIso).getTime()
  return Number.isFinite(t) && maintenant - t >= DELAI_ABANDON_MIN * 60_000
}

/** Date limite de conservation, en ISO : tout ce qui est plus ancien est supprimé. */
export function limiteConservation(maintenant: number = Date.now()): string {
  return new Date(maintenant - CONSERVATION_JOURS * 24 * 60 * 60_000).toISOString()
}

/** Le prénom, pour s'adresser au visiteur : premier mot du nom saisi. */
export function prenomDe(nom: string | null | undefined): string {
  return (nom ?? '').trim().split(/\s+/)[0] ?? ''
}

/** Message de relance par défaut. Le laveur peut écrire le sien (`washers.prospect_message`) ; ces mots y sont
 *  remplacés : {prenom}, {laveur}, {prestation}, {lien}. */
export const MODELE_RELANCE_DEFAUT = "Bonjour {prenom}, c'est {laveur}. Vous avez commencé à réserver {prestation} sur ma page mais ce n'est pas finalisé. Je reste disponible : voulez-vous que je vous propose un créneau ? Vous pouvez aussi finir ici : {lien}"

/** Ajoutée à la fin de CHAQUE message (prospection par SMS ou e-mail : moyen simple de refuser). Elle ne fait pas
 *  partie du texte enregistré par le laveur, il ne peut donc pas la retirer. */
export const MENTION_STOP = 'Pour ne plus être contacté : répondez STOP.'

/** Longueur maximale du texte que le laveur peut écrire. */
export const MODELE_RELANCE_MAX = 500

/** Message de relance prérempli (français ; le laveur le relit avant d'envoyer) : son modèle, ou celui par défaut,
 *  avec les mots remplacés, puis toujours la mention STOP. */
export function messageRelance(
  laveur: string, nom: string | null, prestation: string | null, modele?: string | null, lien = '',
): string {
  const prenom = prenomDe(nom)
  const texte = (modele?.trim() || MODELE_RELANCE_DEFAUT)
    // Sans prénom : « Bonjour {prenom}, » devient « Bonjour, ».
    .split(prenom ? '{prenom}' : ' {prenom}').join(prenom)
    .split('{prenom}').join(prenom)
    .split('{laveur}').join(laveur)
    .split('{prestation}').join(prestation ? `« ${prestation} »` : 'un lavage')
    .split('{lien}').join(lien)
    .trim()
  return `${texte}
${MENTION_STOP}`
}

/** Lien e-mail (`mailto:`) avec objet et texte préremplis. */
export function lienEmail(email: string, objet: string, message: string): string {
  return `mailto:${email}?subject=${encodeURIComponent(objet)}&body=${encodeURIComponent(message)}`
}

/** Lien SMS (`sms:`) avec le texte prérempli ; `&` fonctionne sur iPhone et Android récents. */
export function lienSms(telephone: string, message: string): string {
  return `sms:${telephone.replace(/[^\d+]/g, '')}?&body=${encodeURIComponent(message)}`
}

export function lienAppel(telephone: string): string {
  return `tel:${telephone.replace(/[^\d+]/g, '')}`
}

/** Laveurs chez qui la fonction est ouverte pendant un essai. Liste vide = ouverte à tout le Pro : Alexandre l'a
 *  ouverte à tous le 2026-12-09 (elle était réservée à « autonettoyage » depuis le 2026-12-08). Pour refaire un
 *  essai, remettre des slugs ici. */
export const SLUGS_ESSAI_DEMANDES: readonly string[] = []

/** La fonction est-elle active pour ce laveur ? Offre suffisante ET, pendant l'essai, présent dans la liste. */
export function demandesAbandonneesActives(washer: (AbonnementInfo & { slug?: string | null }) | null | undefined): boolean {
  if (!washer || !hasFeature(washer, 'demandes_abandonnees')) return false
  return SLUGS_ESSAI_DEMANDES.length === 0 || SLUGS_ESSAI_DEMANDES.includes(washer.slug ?? '')
}

/** Prospects affichés par page : une liste de quinze lignes se lit d'un coup, et ne charge que ce qu'on voit. */
export const PROSPECTS_PAR_PAGE = 10

export type VueProspects = 'a_rappeler' | 'contactees'

/** Quelle liste ouvrir, d'après `?vue=` : « à rappeler » par défaut, et pour toute valeur inconnue. */
export function vueProspects(brut: string | undefined): VueProspects {
  return brut === 'contactees' ? 'contactees' : 'a_rappeler'
}

/** La page demandée (`?page=`), ramenée dans les bornes : un numéro absurde, négatif ou au-delà de la dernière page
 *  (des lignes ont pu disparaître depuis) ne donne jamais une page vide. Rend aussi la tranche à lire (`debut`, `fin`
 *  inclus, comme `.range()`). */
export function pageProspects(brut: string | undefined, total: number, parPage = PROSPECTS_PAR_PAGE): { page: number; pages: number; debut: number; fin: number } {
  const pages = Math.max(1, Math.ceil(total / parPage))
  const demandee = Number.parseInt(brut ?? '', 10)
  const page = Number.isFinite(demandee) ? Math.min(Math.max(demandee, 1), pages) : 1
  return { page, pages, debut: (page - 1) * parPage, fin: page * parPage - 1 }
}

// ── Filtres de la liste « À rappeler » : par jour et par zone ─────────────────────────────────────────────────────────

/** Valeur de `?zone=` pour « les prospects dont on ne connaît pas la ville » (anciens, ou adresse sans ville lisible). */
export const ZONE_INCONNUE = '-'

/** La ville d'une adresse (« 12 rue des Lilas, 73000 Chambéry, France » → « Chambéry »), ou `null` si on n'en lit pas.
 *  On ne retient QUE la ville : l'adresse complète d'une personne qui n'a pas réservé n'a pas à être gardée, et la ville
 *  suffit à regrouper les rappels par secteur. Cherche un code postal de 4 ou 5 chiffres suivi du nom de la ville. */
export function villeDepuisAdresse(adresse: string | null | undefined): string | null {
  return lireAdresse(adresse)?.ville ?? null
}

/** Le département d'une adresse française (« 12 rue X, 92100 Boulogne-Billancourt » → « 92 »), `null` ailleurs : un code
 *  postal belge à 4 chiffres, par exemple, ne dit pas de département français. */
export function departementDepuisAdresse(adresse: string | null | undefined): string | null {
  const cp = lireAdresse(adresse)?.codePostal
  return cp ? departementDepuisCodePostal(cp) : null
}

function lireAdresse(adresse: string | null | undefined): { codePostal: string; ville: string } | null {
  if (!adresse) return null
  for (const morceau of adresse.split(',')) {
    const m = morceau.trim().match(/^(?:[A-Z]{1,2}[- ])?(\d{4,5})\s+(.+)$/i)
    if (!m) continue
    const ville = m[2].replace(/\s+cedex.*$/i, '').trim()
    if (ville) return { codePostal: m[1], ville: ville.slice(0, 80) }
  }
  return null
}

/** Département d'un code postal français à 5 chiffres : les deux premiers (trois outre-mer), 2A/2B pour la Corse.
 *  `null` si ce n'est pas un code postal français connu. */
export function departementDepuisCodePostal(cp: string): string | null {
  if (!/^\d{5}$/.test(cp)) return null
  let dep = cp.slice(0, 2)
  if (dep === '97' || dep === '98') dep = cp.slice(0, 3)
  if (dep === '20') dep = Number(cp) < 20200 ? '2A' : '2B'
  return dep in DEPARTEMENTS ? dep : null
}

/** « Hauts-de-Seine » : le nom du département pour l'affichage, sans son numéro (déjà assez de chiffres sur l'écran). */
export function libelleDepartement(code: string): string {
  return DEPARTEMENTS[code] ?? code
}

/** Un jour `AAAA-MM-JJ` réel, sinon `null` (adresse bricolée à la main, 31 février…). */
export function jourValide(brut: string | undefined): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(brut ?? '')
  if (!m) return null
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]))
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] ? `${m[1]}-${m[2]}-${m[3]}` : null
}

/** Décalage (ms) du fuseau par rapport à UTC à cet instant. */
function decalageFuseau(instant: number, fuseau: string): number {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: fuseau, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(instant)).map(x => [x.type, x.value]))
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(instant / 1000) * 1000
}

/** Les bornes UTC (`debut` inclus, `fin` exclu) d'un jour DANS le fuseau du laveur : « mardi » commence à minuit chez lui,
 *  pas à minuit à Paris. */
export function plageDuJour(jour: string, fuseau: string): { debut: string; fin: string } {
  const [a, m, j] = jour.split('-').map(Number)
  const minuit = (jj: number) => {
    const approx = Date.UTC(a, m - 1, jj)
    const premier = approx - decalageFuseau(approx, fuseau)
    return approx - decalageFuseau(premier, fuseau)
  }
  return { debut: new Date(minuit(j)).toISOString(), fin: new Date(minuit(j + 1)).toISOString() }
}

/** La zone demandée (`?zone=`), nettoyée : vide → pas de filtre. */
export function zoneProspects(brut: string | undefined): string | null {
  const z = brut?.trim().slice(0, 80)
  return z ? z : null
}
export const DEPARTEMENTS: Readonly<Record<string, string>> = {
  '01': 'Ain',
  '02': 'Aisne',
  '03': 'Allier',
  '04': 'Alpes-de-Haute-Provence',
  '05': 'Hautes-Alpes',
  '06': 'Alpes-Maritimes',
  '07': 'Ardèche',
  '08': 'Ardennes',
  '09': 'Ariège',
  '10': 'Aube',
  '11': 'Aude',
  '12': 'Aveyron',
  '13': 'Bouches-du-Rhône',
  '14': 'Calvados',
  '15': 'Cantal',
  '16': 'Charente',
  '17': 'Charente-Maritime',
  '18': 'Cher',
  '19': 'Corrèze',
  '2A': 'Corse-du-Sud',
  '2B': 'Haute-Corse',
  '21': "Côte-d'Or",
  '22': "Côtes-d'Armor",
  '23': 'Creuse',
  '24': 'Dordogne',
  '25': 'Doubs',
  '26': 'Drôme',
  '27': 'Eure',
  '28': 'Eure-et-Loir',
  '29': 'Finistère',
  '30': 'Gard',
  '31': 'Haute-Garonne',
  '32': 'Gers',
  '33': 'Gironde',
  '34': 'Hérault',
  '35': 'Ille-et-Vilaine',
  '36': 'Indre',
  '37': 'Indre-et-Loire',
  '38': 'Isère',
  '39': 'Jura',
  '40': 'Landes',
  '41': 'Loir-et-Cher',
  '42': 'Loire',
  '43': 'Haute-Loire',
  '44': 'Loire-Atlantique',
  '45': 'Loiret',
  '46': 'Lot',
  '47': 'Lot-et-Garonne',
  '48': 'Lozère',
  '49': 'Maine-et-Loire',
  '50': 'Manche',
  '51': 'Marne',
  '52': 'Haute-Marne',
  '53': 'Mayenne',
  '54': 'Meurthe-et-Moselle',
  '55': 'Meuse',
  '56': 'Morbihan',
  '57': 'Moselle',
  '58': 'Nièvre',
  '59': 'Nord',
  '60': 'Oise',
  '61': 'Orne',
  '62': 'Pas-de-Calais',
  '63': 'Puy-de-Dôme',
  '64': 'Pyrénées-Atlantiques',
  '65': 'Hautes-Pyrénées',
  '66': 'Pyrénées-Orientales',
  '67': 'Bas-Rhin',
  '68': 'Haut-Rhin',
  '69': 'Rhône',
  '70': 'Haute-Saône',
  '71': 'Saône-et-Loire',
  '72': 'Sarthe',
  '73': 'Savoie',
  '74': 'Haute-Savoie',
  '75': 'Paris',
  '76': 'Seine-Maritime',
  '77': 'Seine-et-Marne',
  '78': 'Yvelines',
  '79': 'Deux-Sèvres',
  '80': 'Somme',
  '81': 'Tarn',
  '82': 'Tarn-et-Garonne',
  '83': 'Var',
  '84': 'Vaucluse',
  '85': 'Vendée',
  '86': 'Vienne',
  '87': 'Haute-Vienne',
  '88': 'Vosges',
  '89': 'Yonne',
  '90': 'Territoire de Belfort',
  '91': 'Essonne',
  '92': 'Hauts-de-Seine',
  '93': 'Seine-Saint-Denis',
  '94': 'Val-de-Marne',
  '95': "Val-d'Oise",
  '971': 'Guadeloupe',
  '972': 'Martinique',
  '973': 'Guyane',
  '974': 'La Réunion',
  '976': 'Mayotte',
}

/** Le jour `AAAA-MM-JJ` d'un instant, DANS le fuseau du laveur. */
export function jourLocal(iso: string, fuseau: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: fuseau, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso))
}

export type FacettesProspects = { jours: { jour: string; n: number }[]; zones: { nom: string; n: number }[] }

/** Les choix de filtre à proposer, avec leur nombre de prospects : les jours (récents d'abord) et les départements.
 *  Chaque liste tient compte de l'autre filtre — avec « 92 » choisi, les jours ne comptent que les prospects du 92 —
 *  pour qu'un choix ne mène jamais à une liste vide. */
export function facettesProspects(lignes: { maj: string; departement: string | null }[], fuseau: string, jour: string | null, zone: string | null): FacettesProspects {
  const jours = new Map<string, number>()
  const zones = new Map<string, number>()
  for (const l of lignes) {
    const j = jourLocal(l.maj, fuseau)
    const z = l.departement || ZONE_INCONNUE
    if (!zone || z === zone) jours.set(j, (jours.get(j) ?? 0) + 1)
    if (!jour || j === jour) zones.set(z, (zones.get(z) ?? 0) + 1)
  }
  return {
    jours: [...jours].map(([j, n]) => ({ jour: j, n })).sort((a, b) => b.jour.localeCompare(a.jour)),
    zones: [...zones].map(([nom, n]) => ({ nom, n })).sort((a, b) => (a.nom === ZONE_INCONNUE ? 1 : b.nom === ZONE_INCONNUE ? -1 : b.n - a.n || a.nom.localeCompare(b.nom))),
  }
}
