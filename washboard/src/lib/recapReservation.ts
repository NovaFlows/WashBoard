// Étape « récapitulatif » avant de réserver (demande d'Alexandre, 2026-12-11).
//
// Sans elle, remplir ses coordonnées revient à réserver : celui qui hésite ne les tape pas. Avec
// elle, le formulaire de contact mène à un récapitulatif, et c'est là qu'on confirme.
//
// À l'essai sur le compte de test de l'équipe et sur AutoNett. Liste vide = ouverte à tous les laveurs.

export const SLUGS_ESSAI_RECAP: readonly string[] = ['kookiclean-1f09', 'autonettoyage']

export function recapAvantReservation(slug: string | null | undefined): boolean {
  return SLUGS_ESSAI_RECAP.length === 0 || SLUGS_ESSAI_RECAP.includes(slug ?? '')
}

export type LigneRecap = { titre: string; valeur: string }
