import { slugValide } from '@/lib/slug'

// Wash-E, l'assistant d'aide de l'appli (nom choisi par Alexandre, 2026-12-22).
//
// Ouvert à tous les laveurs le 2026-12-23 (signal d'Alexandre), après l'essai sur AutoNett. Remettre `null` le referme aussitôt partout sauf sur AutoNett.
export const WASH_E_OUVERT_A_TOUS_A: number | null = Date.parse('2026-12-23T16:00:00Z')
/** Le compte d'essai (AutoNett) : aussi le seul destinataire de la notification d'essai. */
export const COMPTE_ESSAI_WASH_E = 'autonettoyage'
const WASH_E_COMPTES_TEST = [COMPTE_ESSAI_WASH_E]
/** La démo publique (app/(app)/demo) : personne n'y est connecté, Wash-E ne pourrait ni répondre ni écrire à l'équipe. */
const SLUG_DEMO = 'demo-eclat-mobile'

export function washEOuvert(slug: string | null | undefined, maintenant: number = Date.now()): boolean {
  if (!slug || !slugValide(slug) || slug === SLUG_DEMO) return false
  if (WASH_E_OUVERT_A_TOUS_A !== null && maintenant >= WASH_E_OUVERT_A_TOUS_A) return true
  return WASH_E_COMPTES_TEST.includes(slug)
}

/** Colonnes de `washers` (une par type d'écran) où l'on retient que la présentation a été vue : elle suit le COMPTE, pas le navigateur,
 *  donc passer du site à l'appli installée sur le même téléphone ne la relance pas. L'ordinateur en a une à part, voulu ainsi (Alexandre, 2026-12-23). */
export const COLONNE_INTRO_WASH_E = {
  mobile: 'wash_e_intro_mobile_vu_le',
  ordinateur: 'wash_e_intro_ordinateur_vu_le',
} as const

/** Clé de l'appareil : la présentation animée de Wash-E a été vue. */
export const CLE_INTRO_WASH_E = 'wb-wash-e-intro-vue'
/** Événement lancé quand la présentation se termine, pour que les autres fiches d'accueil passent après. */
export const EVENEMENT_FIN_INTRO_WASH_E = 'wash-e:intro-finie'
