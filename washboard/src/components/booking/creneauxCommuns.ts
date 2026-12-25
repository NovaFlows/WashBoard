// Types et fonctions pures STRICTEMENT identiques entre la page de réservation actuelle (StepSlot) et
// l'ancienne (LegacyStepSlot), gardée pour les laveurs en mode `custom`. Un seul endroit où les corriger.
// Ni composant, ni hook : seulement ce qui ne dépend de rien. Ce qui diffère entre les deux (DAY_NAMES, le
// calcul des créneaux avantageux, matin/après-midi) reste dans chacun des fichiers.

// Supabase peut renvoyer l'embed `services` en objet OU en tableau → on gère les deux
export type EmbedService = { duration_minutes: number } | { duration_minutes: number }[] | null
export type ExistingBooking  = { scheduled_at: string; ends_at?: string | null; vehicle_count: number | null; selected_addons?: { duration_minutes?: number }[] | null; services: EmbedService }

export function embedDuration(services: EmbedService): number {
  const dm = Array.isArray(services) ? services[0]?.duration_minutes : services?.duration_minutes
  return dm ?? 60
}

export type UnavailabilityItem = { id: string; start_date: string; end_date: string; team_members_off?: number | null; start_time?: string | null; end_time?: string | null }

export const MONTH_NAMES = ['jan', 'fév', 'mar', 'avr', 'mai', 'juin', 'juil', 'aoû', 'sep', 'oct', 'nov', 'déc']

/** En-têtes de la grille, semaine commençant le lundi (usage français). */
export const ENTETES_SEMAINE = ['L', 'M', 'M', 'J', 'V', 'S', 'D']
export const MOIS_LONGS = [
  'janvier', 'février', 'mars', 'avril', 'mai', 'juin',
  'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre',
]

/** Les cases d'un mois : d'abord les vides qui décalent le 1er sur son jour de
 *  semaine, puis chaque jour. Une grille de calendrier, pas une liste. */
export function grilleDuMois(mois: Date): (Date | null)[] {
  const premier = new Date(mois.getFullYear(), mois.getMonth(), 1)
  // getDay() rend 0 pour dimanche ; on décale pour que lundi vaille 0.
  const decalage = (premier.getDay() + 6) % 7
  const nbJours = new Date(mois.getFullYear(), mois.getMonth() + 1, 0).getDate()
  const cases: (Date | null)[] = Array.from({ length: decalage }, () => null)
  for (let j = 1; j <= nbJours; j++) {
    cases.push(new Date(mois.getFullYear(), mois.getMonth(), j))
  }
  return cases
}

export const memeJour = (a: Date, b: Date) => a.toDateString() === b.toDateString()
