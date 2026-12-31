import type { Dictionnaire } from '../../traduire'

// Ajouter ou retirer une prestation sur un rendez-vous déjà pris (fiche du rendez-vous).
export const prestationsRdv: Dictionnaire = {
  'Prestation ajoutée.': 'Servicio añadido.',
  'Prestation retirée.': 'Servicio quitado.',
  'Le client est prévenu par email.': 'El cliente ha sido avisado por email.',
  'Ajouter ou retirer une prestation': 'Añadir o quitar un servicio',
  'Prestations du rendez-vous': 'Servicios de la cita',
  'Ajouter « {nom} »': 'Añadir «{nom}»',
  'Retirer « {nom} »': 'Quitar «{nom}»',
  '{max} prestations au plus par rendez-vous.': '{max} servicios como máximo por cita.',
  'Ajouter une prestation de votre catalogue': 'Añadir un servicio de su catálogo',
  'Aucune autre prestation dans votre catalogue.': 'No hay ningún otro servicio en su catálogo.',
  'En veille': 'En pausa',
  'Prix :': 'Precio:',
  'Fin prévue :': 'Fin prevista:',
  'Attention : le rendez-vous suivant commence à {heure}.': 'Atención: la siguiente cita empieza a las {heure}.',
  // « Nouveau rendez-vous » : options et « Autre option » (lib/optionsRendezVousManuel.ts).
  'Autre option': 'Otra opción',
  'Ex. shampoing des sièges': 'Ej. champú de asientos',
  'Options comptées pour chacun des {n} véhicules.': 'Opciones contadas para cada uno de los {n} vehículos.',
  'Indiquez le nom de l’autre option': 'Indique el nombre de la otra opción',
  'Nom de l’option trop long': 'Nombre de la opción demasiado largo',
  'Indiquez le prix de l’autre option': 'Indique el precio de la otra opción',
}
