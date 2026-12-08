// Glisser un rendez-vous dans la grille de l'agenda pour en changer l'heure de début, comme dans l'agenda d'Apple :
// on appuie longtemps sur le rendez-vous, puis on le fait glisser vers le haut ou vers le bas. La durée ne change pas,
// l'heure se cale sur le quart d'heure, et le rendez-vous reste dans la plage d'heures affichée.
// Tout le calcul est ici, sans écran, pour être vérifié ligne à ligne ; le geste lui-même est dans `useGlisserRendezVous`.

/** Pas de l'heure : on se cale sur le quart d'heure. */
export const PAS_MIN = 15
/** Durée d'appui avant que le rendez-vous « se détache » : plus court, un simple défilement le déclencherait. */
export const DELAI_APPUI_MS = 400
/** Un doigt qui bouge de plus que ça avant la fin de l'appui long fait défiler la page : ce n'est pas un glissement. */
export const TOLERANCE_PX = 8
/** En dessous de ce déplacement (en minutes), on ne change rien : un doigt qui tremble n'est pas un déplacement. */
export const SEUIL_MIN = 8

type Entree = {
  /** Début actuel, en minutes depuis minuit. */
  debutMin: number
  /** Durée du rendez-vous, en minutes. */
  dureeMin: number
  /** Distance parcourue par le doigt (ou la souris) depuis l'appui, en pixels (positive vers le bas). */
  deltaPx: number
  /** Minutes représentées par un pixel de la grille. */
  minParPx: number
  /** Début et fin de la plage affichée, en minutes depuis minuit. */
  plageDebutMin: number
  plageFinMin: number
  pas?: number
}

/** Le nouveau début (minutes depuis minuit) : calé sur le pas, jamais hors de la plage, inchangé pour un tout petit geste. */
export function nouveauDebutMin({ debutMin, dureeMin, deltaPx, minParPx, plageDebutMin, plageFinMin, pas = PAS_MIN }: Entree): number {
  const deplacement = deltaPx * minParPx
  if (Math.abs(deplacement) < SEUIL_MIN) return debutMin
  const plafond = Math.max(plageDebutMin, plageFinMin - dureeMin)
  const cale = Math.round((debutMin + deplacement) / pas) * pas
  return Math.min(Math.max(cale, plageDebutMin), plafond)
}

/** Le jour `jour` à `minutes` minutes après minuit, en heure locale. */
export function dateDepuisMinutes(jour: Date, minutes: number): Date {
  const d = new Date(jour.getFullYear(), jour.getMonth(), jour.getDate(), 0, 0, 0, 0)
  d.setMinutes(minutes)
  return d
}

/** Minutes depuis minuit d'un instant, en heure locale. */
export const minutesDepuisMinuitDe = (d: Date): number => d.getHours() * 60 + d.getMinutes()
