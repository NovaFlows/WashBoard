// Étiquettes automatiques posées sur chaque client (« gros client », « absent depuis 4 mois »…).
//
// Du calcul pur, sans requête : la liste des clients (`listeClients`) est déjà en mémoire, on la
// lit seulement autrement. Le laveur n'a rien à régler et rien à poser à la main — c'est le but :
// voir d'un coup d'œil QUI appeler, QUI chouchouter, QUI est nouveau, sans lire des lignes de texte.
//
// Une étiquette de PARCOURS au plus par client (nouveau / régulier / absent / perdu : ils
// s'excluent), plus des étiquettes de NATURE qui s'ajoutent (gros client, entreprise, rendez-vous
// à venir). Un client qui ne remplit aucune règle n'a simplement pas d'étiquette.

import type { ResumeClient } from './listeClients'

export type EtiquetteCle = 'gros' | 'regulier' | 'nouveau' | 'absent' | 'perdu' | 'pro' | 'rdv'

export type Etiquette = {
  cle: EtiquetteCle
  /** Seulement pour « absent » : nombre de mois écoulés depuis la dernière prestation. */
  mois?: number
}

const JOUR = 86_400_000

/** Une première visite récente : « nouveau » tant que le client n'a pas dépassé ce délai. */
export const NOUVEAU_JOURS = 45
/** Pas revenu depuis au moins ce délai : « absent » (c'est aussi le délai de relance par défaut). */
export const ABSENT_JOURS = 90
/** Pas revenu depuis un an : « perdu de vue », il ne s'agit plus d'un oubli. */
export const PERDU_JOURS = 365
/** Un client « régulier » : au moins ce nombre de prestations, la dernière il y a moins de 90 jours. */
export const REGULIER_PRESTATIONS = 3
/** Sous ce nombre de clients ayant déjà plusieurs prestations, aucun n'est « gros » : le mot
 *  n'aurait aucun sens avec quatre clients. */
export const GROS_MIN_CLIENTS = 5
/** Les « gros clients » sont les 10 % qui ont le plus dépensé. */
export const GROS_PART = 0.1

/** Montant à atteindre pour être « gros client » dans CE fichier, ou `Infinity` s'il est trop petit.
 *  Relatif au laveur : 300 € est énorme pour l'un, banal pour l'autre. Seuls comptent les clients
 *  qui sont déjà revenus (au moins 2 prestations) : un unique gros chantier ne fait pas un « gros
 *  client », c'est la fidélité qui compte. */
export function seuilGrosClient(clients: ResumeClient[]): number {
  const eligibles = clients
    .filter(c => c.honoredCount >= 2 && c.totalRevenue > 0)
    .map(c => c.totalRevenue)
    .sort((a, b) => b - a)
  if (eligibles.length < GROS_MIN_CLIENTS) return Infinity
  return eligibles[Math.ceil(eligibles.length * GROS_PART) - 1]
}

/** Jours écoulés depuis la dernière prestation réellement faite, `null` s'il n'y en a aucune. */
export function joursDepuisDerniere(c: ResumeClient, now: Date): number | null {
  if (!c.derniere) return null
  return Math.max(0, Math.floor((now.getTime() - new Date(c.derniere.date).getTime()) / JOUR))
}

/** Les étiquettes d'un client, dans l'ordre où elles s'affichent (la plus utile d'abord). */
export function etiquettesClient(c: ResumeClient, now: Date, seuilGros: number): Etiquette[] {
  const res: Etiquette[] = []

  if (c.honoredCount >= 2 && c.totalRevenue >= seuilGros) res.push({ cle: 'gros' })

  const jours = joursDepuisDerniere(c, now)
  if (jours === null) {
    // Jamais servi : s'il a un rendez-vous prévu, c'est un nouveau client, sinon rien à dire.
    if (c.prochain) res.push({ cle: 'nouveau' })
  } else if (c.prochain) {
    // Il va revenir : ni « absent » ni « perdu », même si la dernière fois est ancienne.
    if (c.honoredCount >= REGULIER_PRESTATIONS) res.push({ cle: 'regulier' })
  } else if (jours >= PERDU_JOURS) {
    res.push({ cle: 'perdu' })
  } else if (jours >= ABSENT_JOURS) {
    res.push({ cle: 'absent', mois: Math.floor(jours / 30) })
  } else if (c.honoredCount <= 1 && jours <= NOUVEAU_JOURS) {
    res.push({ cle: 'nouveau' })
  } else if (c.honoredCount >= REGULIER_PRESTATIONS) {
    res.push({ cle: 'regulier' })
  }

  if (c.isProfessional) res.push({ cle: 'pro' })
  if (c.prochain) res.push({ cle: 'rdv' })
  return res
}

/** Filtres proposés au laveur (« perdu de vue » est regroupé avec « absent » : même action — relancer). */
export type FiltreEtiquette = 'gros' | 'regulier' | 'nouveau' | 'absent' | 'pro'

export const FILTRES_ETIQUETTE: readonly FiltreEtiquette[] = ['gros', 'regulier', 'nouveau', 'absent', 'pro']

/** Vrai si ce client doit apparaître sous ce filtre. */
export function correspondAuFiltre(etiquettes: Etiquette[], f: FiltreEtiquette): boolean {
  return etiquettes.some(e => e.cle === f || (f === 'absent' && e.cle === 'perdu'))
}

/** Calcule d'un coup les étiquettes de tous les clients (le seuil des gros clients se calcule une seule fois). */
export function etiquettesParClient(clients: ResumeClient[], now: Date): Map<string, Etiquette[]> {
  const seuil = seuilGrosClient(clients)
  return new Map(clients.map(c => [c.cle, etiquettesClient(c, now, seuil)]))
}
