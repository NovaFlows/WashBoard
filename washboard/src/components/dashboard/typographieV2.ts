// Constantes de police de la refonte, sans 'use client' : un composant serveur peut les
// importer (FeuilleV2.tsx et PrestationsUiV2.tsx les ré-exportent pour les écrans qui
// les prennent déjà de là).
export const police = '[font-family:var(--font-archivo)]'
export const corps = `${police} [font-weight:var(--v2-type-corps-poids)] [font-stretch:var(--v2-type-corps-largeur)]`
export const corpsFort = `${police} [font-weight:var(--v2-type-corps-fort-poids)] [font-stretch:var(--v2-type-corps-largeur)]`
export const nom = `${police} [font-weight:var(--v2-type-nom-poids)] [font-stretch:var(--v2-type-nom-largeur)]`
export const titre = `${police} [font-weight:var(--v2-type-titre-poids)] [font-stretch:var(--v2-type-titre-largeur)] tracking-[var(--v2-type-titre-tracking)]`
