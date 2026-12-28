import { z } from 'zod'
import { HEX } from './couleursSite'

// Tout ce qui exécute zod pour « page aux couleurs de mon site » : le schéma, `lireCouleursSite` et
// `couleursSiteAppliquees`. À importer par les routes et les pages serveur : zod ne doit pas partir vers
// les écrans (voir `couleursSite.ts`).

const Hex = z.string().regex(HEX).transform(v => v.toLowerCase())

export const CouleursSiteSchema = z.object({
  fond: Hex,
  carte: Hex,
  principale: Hex,
  secondaire: Hex,
  texte: Hex,
  /** Bouton et en-tête en dégradé de `principale` vers `secondaire`. Absent (couleurs enregistrées avant le 2026-12-28) = dégradé. */
  degrade: z.boolean().optional(),
})
export type CouleursSite = z.infer<typeof CouleursSiteSchema>

/** Valeur lue en base ou reçue d'un formulaire → couleurs valides, ou `null` (jamais d'exception : une valeur abîmée ne casse pas la page). */
export function lireCouleursSite(valeur: unknown): CouleursSite | null {
  const r = CouleursSiteSchema.safeParse(valeur)
  return r.success ? r.data : null
}

type FicheCouleursSite = {
  booking_page_mode?: unknown
  couleurs_site?: unknown
  couleurs_site_actives?: unknown
}

/** Les couleurs à appliquer sur la page de réservation par défaut, ou `null`. `autorise` = l'offre du laveur le permet (Pro). */
export function couleursSiteAppliquees(w: FicheCouleursSite, autorise: boolean): CouleursSite | null {
  if (!autorise || w.booking_page_mode === 'custom' || w.couleurs_site_actives !== true) return null
  return lireCouleursSite(w.couleurs_site)
}
