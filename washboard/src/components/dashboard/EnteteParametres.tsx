'use client'

import { useT } from '@/components/i18n/I18nProvider'
import { useGrandEcran } from '@/hooks/useGrandEcran'

// En-tête de l'écran des réglages — deux versions, comme le reste.
//
// Le site garde « Paramètres · Gérez vos informations et votre page client ». L'application,
// elle, porte le nom de son onglet : « Plus » (Alexandre, 2026-09-27 — « en haut de Plus ne
// mets pas Paramètres »). Deux mots pour la même destination, c'est un mot de trop.
//
// Rendu ici plutôt que dans ParametresFormV2 : l'en-tête précède la carte de configuration,
// qui est posée par la page. Le mettre dans le formulaire l'aurait fait passer dessous.
export function EnteteParametres() {
  const t = useT()
  // Sur ordinateur, le titre « Plus » est porté par l'en-tête à onglets (ListeReglagesV2).
  const grandEcran = useGrandEcran()
  if (grandEcran) return null
  return (
      <h1 className="text-[24px] leading-none pb-1 [font-family:var(--font-archivo)] [font-weight:var(--v2-type-titre-poids)] [font-stretch:var(--v2-type-titre-largeur)] tracking-[var(--v2-type-titre-tracking)] text-[color:var(--v2-color-encre)]">
        {t('Plus')}
      </h1>
  )
}
