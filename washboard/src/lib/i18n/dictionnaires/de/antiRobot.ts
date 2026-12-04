import type { Dictionnaire } from '../../traduire'

// Refus anti-robots des formulaires de réservation (lib/antiRobot.ts, lib/antiRobotCompteurs.ts).
export const antiRobot: Dictionnaire = {
  'Nous n’avons pas pu vérifier votre demande. Rechargez la page puis réessayez.': 'Wir konnten Ihre Anfrage nicht überprüfen. Laden Sie die Seite neu und versuchen Sie es erneut.',
  'Vous avez déjà {n} demandes en attente chez ce prestataire. Attendez sa réponse ou contactez-le au {telephone}.': 'Sie haben bereits {n} offene Anfragen bei diesem Anbieter. Warten Sie auf seine Antwort oder rufen Sie ihn unter {telephone} an.',
  'Vous avez déjà {n} demandes en attente chez ce prestataire. Attendez sa réponse avant d’en envoyer une autre.': 'Sie haben bereits {n} offene Anfragen bei diesem Anbieter. Warten Sie auf seine Antwort, bevor Sie eine weitere senden.',
  'Trop de demandes de réservation depuis cette connexion. Réessayez dans une heure ou contactez le prestataire au {telephone}.': 'Zu viele Buchungsanfragen über diese Verbindung. Versuchen Sie es in einer Stunde erneut oder rufen Sie den Anbieter unter {telephone} an.',
  'Trop de demandes de réservation depuis cette connexion. Réessayez dans une heure.': 'Zu viele Buchungsanfragen über diese Verbindung. Versuchen Sie es in einer Stunde erneut.',
}
