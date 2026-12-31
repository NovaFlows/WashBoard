import type { Dictionnaire } from '../../traduire'

// Ajouter ou retirer une prestation sur un rendez-vous déjà pris (fiche du rendez-vous).
export const prestationsRdv: Dictionnaire = {
  'Prestation ajoutée.': 'Service added.',
  'Prestation retirée.': 'Service removed.',
  'Le client est prévenu par email.': 'The client has been notified by email.',
  'Ajouter ou retirer une prestation': 'Add or remove a service',
  'Prestations du rendez-vous': 'Services in this appointment',
  'Ajouter « {nom} »': 'Add “{nom}”',
  'Retirer « {nom} »': 'Remove “{nom}”',
  '{max} prestations au plus par rendez-vous.': '{max} services at most per appointment.',
  'Ajouter une prestation de votre catalogue': 'Add a service from your catalogue',
  'Aucune autre prestation dans votre catalogue.': 'No other service in your catalogue.',
  'En veille': 'Paused',
  'Prix :': 'Price:',
  'Fin prévue :': 'Expected end:',
  'Attention : le rendez-vous suivant commence à {heure}.': 'Careful: the next appointment starts at {heure}.',
  // « Nouveau rendez-vous » : options et « Autre option » (lib/optionsRendezVousManuel.ts).
  'Autre option': 'Other option',
  'Ex. shampoing des sièges': 'E.g. seat shampoo',
  'Options comptées pour chacun des {n} véhicules.': 'Options counted for each of the {n} vehicles.',
  'Indiquez le nom de l’autre option': 'Enter the name of the other option',
  'Nom de l’option trop long': 'Option name too long',
  'Indiquez le prix de l’autre option': 'Enter the price of the other option',
}
