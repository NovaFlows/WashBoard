import type { Dictionnaire } from '../../traduire'

// Refus anti-robots des formulaires de réservation (lib/antiRobot.ts, lib/antiRobotCompteurs.ts).
export const antiRobot: Dictionnaire = {
  'Nous n’avons pas pu vérifier votre demande. Rechargez la page puis réessayez.': 'No hemos podido verificar su solicitud. Recargue la página e inténtelo de nuevo.',
  'Vous avez déjà {n} demandes en attente chez ce prestataire. Attendez sa réponse ou contactez-le au {telephone}.': 'Ya tiene {n} solicitudes pendientes con este profesional. Espere su respuesta o llámelo al {telephone}.',
  'Vous avez déjà {n} demandes en attente chez ce prestataire. Attendez sa réponse avant d’en envoyer une autre.': 'Ya tiene {n} solicitudes pendientes con este profesional. Espere su respuesta antes de enviar otra.',
  'Trop de demandes de réservation depuis cette connexion. Réessayez dans une heure ou contactez le prestataire au {telephone}.': 'Demasiadas solicitudes de reserva desde esta conexión. Inténtelo de nuevo dentro de una hora o llame al profesional al {telephone}.',
  'Trop de demandes de réservation depuis cette connexion. Réessayez dans une heure.': 'Demasiadas solicitudes de reserva desde esta conexión. Inténtelo de nuevo dentro de una hora.',
}
