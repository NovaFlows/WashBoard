// La notification « Découvrez Wash-E » (téléphone). En réglage : l'équipe ajuste le texte et se l'envoie sur AutoNett depuis Équipe › Notification Wash-E.
// Le texte retenu viendra remplacer celui-ci avant l'envoi à tous les laveurs, qui n'est PAS construit ici.

export const NOTIF_WASH_E = {
  titre: 'Découvrez Wash-E, votre nouveau robot 🤖',
  texte: 'Une question sur l’appli ? Il vous répond tout de suite.',
}
/** Au-delà, les téléphones coupent le texte sur l'écran verrouillé. */
export const TITRE_MAX = 60
export const TEXTE_MAX = 150

/** Présent dans l'adresse ouverte par la notification : la présentation se joue (même déjà vue), puis la fenêtre de Wash-E s'ouvre. */
export const PARAM_DECOUVRIR = 'decouvrir-wash-e'
export const URL_DECOUVRIR = `/dashboard?${PARAM_DECOUVRIR}=1`
