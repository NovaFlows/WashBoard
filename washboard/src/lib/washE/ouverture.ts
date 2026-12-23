import { slugValide } from '@/lib/slug'

// Wash-E, l'assistant d'aide de l'appli (nom choisi par Alexandre, 2026-12-22).
//
// Pas encore ouvert : AutoNett seulement, pour l'essayer, comme les autres nouveautés. `WASH_E_OUVERT_A_TOUS_A` reste à `null` tant qu'Alexandre n'a pas
// donné le signal ; ce jour-là on y met la date (voir `lienCourt.ts` pour le même schéma).
export const WASH_E_OUVERT_A_TOUS_A: number | null = null
/** Le compte d'essai (AutoNett) : aussi le seul destinataire de la notification d'essai. */
export const COMPTE_ESSAI_WASH_E = 'autonettoyage'
const WASH_E_COMPTES_TEST = [COMPTE_ESSAI_WASH_E]

export function washEOuvert(slug: string | null | undefined, maintenant: number = Date.now()): boolean {
  if (!slug || !slugValide(slug)) return false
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
