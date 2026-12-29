// Constantes de police de la refonte, sans 'use client' : un composant serveur peut les
// importer (FeuilleV2.tsx et PrestationsUiV2.tsx les ré-exportent pour les écrans qui
// les prennent déjà de là).
export const police = '[font-family:var(--font-archivo)]'
export const corps = `${police} [font-weight:var(--v2-type-corps-poids)] [font-stretch:var(--v2-type-corps-largeur)]`
export const corpsFort = `${police} [font-weight:var(--v2-type-corps-fort-poids)] [font-stretch:var(--v2-type-corps-largeur)]`
export const nom = `${police} [font-weight:var(--v2-type-nom-poids)] [font-stretch:var(--v2-type-nom-largeur)]`
export const titre = `${police} [font-weight:var(--v2-type-titre-poids)] [font-stretch:var(--v2-type-titre-largeur)] tracking-[var(--v2-type-titre-tracking)]`

/** Un petit lien de texte sur téléphone qui devient un vrai bouton sur ordinateur (dès 880 px, le
 *  seuil de `useGrandEcran`) : plus facile à viser à la souris (demande de Yanis, 2026-12-29). */
export const LIEN_BOUTON_BUREAU = 'min-[880px]:mt-0 min-[880px]:inline-flex min-[880px]:h-10 min-[880px]:shrink-0 min-[880px]:items-center min-[880px]:justify-center min-[880px]:rounded-[10px] min-[880px]:border min-[880px]:border-[color:var(--v2-filet-fort)] min-[880px]:bg-[color:var(--v2-color-surface)] min-[880px]:px-3.5 min-[880px]:text-[13.5px] min-[880px]:no-underline min-[880px]:transition-colors min-[880px]:hover:bg-[color:var(--v2-filet)]'
