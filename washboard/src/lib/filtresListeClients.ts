// Tri et filtres de la liste des clients, à l'intérieur d'un groupe (« absents », « gros clients »…).
//
// Du calcul pur, sans requête, comme `etiquettesClient.ts` : avec 500 clients, le laveur ne fait
// pas défiler, il restreint (une période, un montant, une prestation) et il trie (les plus gros
// d'abord pour savoir qui appeler en premier).

import { joursDepuisDerniere } from './etiquettesClient'
import { sansAccents, type ResumeClient } from './listeClients'

export type TriClients = 'gros' | 'recent' | 'az'
export type PeriodeClients = 'toutes' | 'moins3' | '3a6' | '6a12' | 'plus12'
export type MontantClients = 'tous' | 'moins100' | '100a300' | 'plus300'

export type OptionsListe = {
  tri: TriClients
  periode: PeriodeClients
  montant: MontantClients
  /** Libellé exact de la dernière prestation, ou `null` pour toutes. */
  prestation: string | null
}

export const OPTIONS_PAR_DEFAUT: OptionsListe = { tri: 'gros', periode: 'toutes', montant: 'tous', prestation: null }

export function nomClient(c: ResumeClient): string {
  return c.isProfessional && c.companyName ? c.companyName : c.name
}

/** Vrai si au moins un filtre (hors tri) est posé : sert à proposer « Réinitialiser ». */
export function aDesFiltres(o: OptionsListe): boolean {
  return o.periode !== 'toutes' || o.montant !== 'tous' || o.prestation !== null
}

function dansPeriode(jours: number | null, p: PeriodeClients): boolean {
  if (p === 'toutes') return true
  // Jamais servi : pas de « dernière visite », il ne rentre dans aucune période.
  if (jours === null) return false
  if (p === 'moins3') return jours < 90
  if (p === '3a6') return jours >= 90 && jours < 180
  if (p === '6a12') return jours >= 180 && jours < 365
  return jours >= 365
}

function dansMontant(euros: number, m: MontantClients): boolean {
  if (m === 'tous') return true
  if (m === 'moins100') return euros < 100
  if (m === '100a300') return euros >= 100 && euros <= 300
  return euros > 300
}

export function filtrerClients(clients: ResumeClient[], o: OptionsListe, now: Date): ResumeClient[] {
  if (o.periode === 'toutes' && o.montant === 'tous' && o.prestation === null) return clients
  return clients.filter(c =>
    dansPeriode(joursDepuisDerniere(c, now), o.periode)
    && dansMontant(c.totalRevenue, o.montant)
    && (o.prestation === null || c.derniere?.service === o.prestation))
}

const compareNoms = (a: ResumeClient, b: ResumeClient) =>
  sansAccents(nomClient(a)).localeCompare(sansAccents(nomClient(b)), 'fr')

export function trierClients(clients: ResumeClient[], tri: TriClients): ResumeClient[] {
  const copie = [...clients]
  if (tri === 'az') return copie.sort(compareNoms)
  if (tri === 'recent') {
    return copie.sort((a, b) => new Date(b.activite).getTime() - new Date(a.activite).getTime())
  }
  // Les plus gros d'abord ; à montant égal, celui qui a le plus de prestations, puis l'ordre alphabétique.
  return copie.sort((a, b) => b.totalRevenue - a.totalRevenue || b.honoredCount - a.honoredCount || compareNoms(a, b))
}

/** Les prestations réellement présentes dans ce groupe, de la plus fréquente à la plus rare. */
export function prestationsPresentes(clients: ResumeClient[]): string[] {
  const n = new Map<string, number>()
  for (const c of clients) if (c.derniere) n.set(c.derniere.service, (n.get(c.derniere.service) ?? 0) + 1)
  return [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'fr')).map(([s]) => s)
}

/** Première lettre (A–Z) sous laquelle ranger un client ; `#` pour un nom qui ne commence pas par une lettre. */
export function lettreClient(c: ResumeClient): string {
  const l = sansAccents(nomClient(c)).trim().charAt(0).toUpperCase()
  return /[A-Z]/.test(l) ? l : '#'
}

/** Clients déjà triés de A à Z, rangés par lettre (`#` en dernier). */
export function parLettre(clients: ResumeClient[]): { lettre: string; clients: ResumeClient[] }[] {
  const groupes = new Map<string, ResumeClient[]>()
  for (const c of trierClients(clients, 'az')) {
    const l = lettreClient(c)
    const g = groupes.get(l)
    if (g) g.push(c)
    else groupes.set(l, [c])
  }
  return [...groupes.entries()]
    .sort(([a], [b]) => (a === '#' ? 1 : b === '#' ? -1 : a.localeCompare(b)))
    .map(([lettre, liste]) => ({ lettre, clients: liste }))
}
