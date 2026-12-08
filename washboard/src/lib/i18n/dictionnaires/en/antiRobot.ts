import type { Dictionnaire } from '../../traduire'

// Refus anti-robots des formulaires de réservation (lib/antiRobot.ts, lib/antiRobotCompteurs.ts).
export const antiRobot: Dictionnaire = {
  'Nous n’avons pas pu vérifier votre demande. Rechargez la page puis réessayez.': 'We couldn’t verify your request. Reload the page and try again.',
  'Vous avez déjà {n} demandes en attente chez ce prestataire. Attendez sa réponse ou contactez-le au {telephone}.': 'You already have {n} pending requests with this provider. Wait for their reply or call them on {telephone}.',
  'Vous avez déjà {n} demandes en attente chez ce prestataire. Attendez sa réponse avant d’en envoyer une autre.': 'You already have {n} pending requests with this provider. Wait for their reply before sending another one.',
  'Trop de demandes de réservation depuis cette connexion. Réessayez dans une heure ou contactez le prestataire au {telephone}.': 'Too many booking requests from this connection. Try again in an hour or call the provider on {telephone}.',
  'Trop de demandes de réservation depuis cette connexion. Réessayez dans une heure.': 'Too many booking requests from this connection. Try again in an hour.',
}
