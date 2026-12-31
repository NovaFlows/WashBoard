import type { Dictionnaire } from '../../traduire'

// Ajouter ou retirer une prestation sur un rendez-vous déjà pris (fiche du rendez-vous).
export const prestationsRdv: Dictionnaire = {
  'Prestation ajoutée.': 'Leistung hinzugefügt.',
  'Prestation retirée.': 'Leistung entfernt.',
  'Le client est prévenu par email.': 'Der Kunde wurde per E-Mail benachrichtigt.',
  'Ajouter ou retirer une prestation': 'Leistung hinzufügen oder entfernen',
  'Prestations du rendez-vous': 'Leistungen dieses Termins',
  'Ajouter « {nom} »': '„{nom}“ hinzufügen',
  'Retirer « {nom} »': '„{nom}“ entfernen',
  '{max} prestations au plus par rendez-vous.': 'Höchstens {max} Leistungen pro Termin.',
  'Ajouter une prestation de votre catalogue': 'Eine Leistung aus Ihrem Katalog hinzufügen',
  'Aucune autre prestation dans votre catalogue.': 'Keine weitere Leistung in Ihrem Katalog.',
  'En veille': 'Pausiert',
  'Prix :': 'Preis:',
  'Fin prévue :': 'Voraussichtliches Ende:',
  'Attention : le rendez-vous suivant commence à {heure}.': 'Achtung: Der nächste Termin beginnt um {heure}.',
  // « Nouveau rendez-vous » : options et « Autre option » (lib/optionsRendezVousManuel.ts).
  'Autre option': 'Andere Option',
  'Ex. shampoing des sièges': 'z. B. Sitzreinigung mit Shampoo',
  'Options comptées pour chacun des {n} véhicules.': 'Optionen werden für jedes der {n} Fahrzeuge berechnet.',
  'Indiquez le nom de l’autre option': 'Geben Sie den Namen der anderen Option ein',
  'Nom de l’option trop long': 'Name der Option zu lang',
  'Indiquez le prix de l’autre option': 'Geben Sie den Preis der anderen Option ein',
}
