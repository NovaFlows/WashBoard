// Horaires propres à un centre auto (demande du 2026-12-23) : `availabilities.centre_id`.
//
// Vide = horaire « général » (celui de tout le monde : à domicile, et chaque centre qui n'a
// pas ses propres horaires). Rempli = identifiant d'un centre (`Centre.id`) : ces plages ne
// valent que pour lui.
//
// Règle : dès qu'un centre a au moins une plage à lui, ce sont SES plages qui font foi (un
// jour sans plage y est fermé) ; sinon il suit les horaires généraux. Sans aucune plage
// rattachée à un centre (cas de tous les comptes avant la colonne), rien ne change.

type AvecCentre = { centre_id?: string | null }

/** Les plages générales : celles qui ne sont rattachées à aucun centre. */
export function plagesGenerales<T extends AvecCentre>(plages: T[]): T[] {
  return plages.filter(p => !p.centre_id)
}

/** Les plages rattachées à ce centre seulement. */
export function plagesPropres<T extends AvecCentre>(plages: T[], centreId: string): T[] {
  return plages.filter(p => p.centre_id === centreId)
}

/** Ce centre a-t-il ses propres horaires ? */
export function aSesHoraires(plages: AvecCentre[], centreId: string | null | undefined): boolean {
  return !!centreId && plages.some(p => p.centre_id === centreId)
}

/** Les plages qui valent pour ce lieu : `centreId` = le centre choisi (rendez-vous au centre),
 *  `null` = à domicile. Un centre sans horaires propres, ou sans identifiant, suit les généraux. */
export function plagesPourLieu<T extends AvecCentre>(plages: T[], centreId: string | null | undefined): T[] {
  if (centreId && aSesHoraires(plages, centreId)) return plagesPropres(plages, centreId)
  return plagesGenerales(plages)
}
