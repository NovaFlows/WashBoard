// Constantes des promos lues aussi par l'écran (PromosV2) : volontairement à part de lib/promos.ts,
// qui importe `crypto` et ferait embarquer ses copies navigateur (~130 Ko) dans la page Promos.

export const PROMO_SUJET_MAX = 100
export const PROMO_MESSAGE_MAX = 1500

export type AudiencePromo = 'tous' | 'inactifs'
export const MOIS_INACTIFS_CHOIX = [3, 6, 12] as const
