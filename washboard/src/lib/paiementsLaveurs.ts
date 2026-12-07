// Paiements des laveurs payants et « potentiel payant » des laveurs en essai, pour l'espace équipe.
// Fonctions pures : elles ne lisent que ce qu'on leur passe.

const JOUR_MS = 864e5

export type Potentiel = 'fort' | 'moyen' | 'faible'

const jourParis = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' })

/** Jours entiers (heure de Paris) de `now` à `iso` : négatif quand c'est passé, 0 aujourd'hui. */
export function joursAvant(iso: string, now: Date): number {
  const cible = Date.parse(`${jourParis(new Date(iso))}T12:00:00Z`)
  const auj = Date.parse(`${jourParis(now)}T12:00:00Z`)
  return Math.round((cible - auj) / JOUR_MS)
}

/** « aujourd'hui », « demain », « dans 5 j », « en retard de 3 j ». */
export function echeanceEnClair(iso: string, now: Date): string {
  const n = joursAvant(iso, now)
  if (n === 0) return 'aujourd’hui'
  if (n === 1) return 'demain'
  if (n > 1) return `dans ${n} j`
  return `en retard de ${-n} j`
}

/**
 * Chances qu'un laveur en essai passe à l'abonnement, d'après ce qu'il a fait de l'outil.
 *  - faible : sa page n'est pas prête (il a juste créé un compte), ou il ne s'est pas connecté depuis 14 jours ;
 *  - fort : page prête, de l'activité (des visites ou des réservations) et connecté dans la semaine ;
 *  - moyen : le reste (page prête, mais peu d'activité ou un peu de silence).
 */
export function potentielPayant(
  l: { pagePrete: boolean; visites30: number; reservations30: number; derniereConnexion: string | null },
  now: Date,
): Potentiel {
  if (!l.pagePrete) return 'faible'
  const sans = l.derniereConnexion ? (now.getTime() - Date.parse(l.derniereConnexion)) / JOUR_MS : Infinity
  if (sans > 14) return 'faible'
  if ((l.reservations30 >= 1 || l.visites30 >= 5) && sans <= 7) return 'fort'
  return 'moyen'
}

export const POTENTIEL_LIBELLE: Record<Potentiel, string> = { fort: 'Potentiel fort', moyen: 'Potentiel moyen', faible: 'Peu probable' }
export const POTENTIEL_ORDRE: Record<Potentiel, number> = { fort: 0, moyen: 1, faible: 2 }
