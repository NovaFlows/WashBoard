import { FICHES } from './equipe'

// L'annonce de « Mon équipe » (Alexandre, 2026-12-28 : « une notification qui a de la gueule »). Sur iPhone, une notification n'affiche que du texte :
// le spectacle est donc la présentation plein écran, à l'ouverture de l'appli (components/ia/NouvelleEquipeV2.tsx).

/** Retient, sur l'appareil, que la présentation a été vue. */
export const CLE_ANNONCE_EQUIPE = 'wb-annonce-equipe-ia'
export const URL_EQUIPE = '/dashboard/parametres/assistants/agents'
/** Une vraie question par collègue, dans l'ordre où ils se présentent. */
export const PRESENTATION = Object.entries(FICHES).map(([id, f]) => ({ id, prenom: f.prenom, metier: f.metier, question: f.idees[0] }))
/** Titre : 26 signes au plus, l'iPhone coupe au-delà. `image` : Android et ordinateur seulement. */
export const NOTIFICATION_EQUIPE = {
  title: 'Votre équipe IA est là 🚀',
  body: 'Léa gère l’agenda, Marc vos chiffres, Nina vos posts… 8 collègues IA vous répondent, à l’écrit ou au micro. C’est compris dans votre offre.',
  url: URL_EQUIPE, tag: 'annonce-equipe-ia', image: '/equipe-ia/annonce.png',
}
