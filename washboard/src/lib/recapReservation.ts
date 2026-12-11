// Étape « récapitulatif » avant de réserver (demande d'Alexandre, 2026-12-11).
//
// Sans elle, remplir ses coordonnées revient à réserver : celui qui hésite ne les tape pas. Avec
// elle, le formulaire de contact mène à un récapitulatif, et c'est là qu'on confirme.
//
// À l'essai sur deux comptes le matin même, puis ouverte à tous les laveurs.

export type LigneRecap = { titre: string; valeur: string }
