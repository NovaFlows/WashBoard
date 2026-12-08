import type { Dictionnaire } from '../../traduire'

// Étiquettes automatiques des clients (gros client, absent depuis X mois…) et durées « il y a … » des tuiles.
export const etiquettesClients: Dictionnaire = {
  'Gros client': 'Top customer',
  'Régulier': 'Regular',
  'Absent depuis {mois} mois': 'Away for {mois} months',
  'Perdu de vue': 'Lost',
  'RDV à venir': 'Upcoming booking',
  'Gros clients': 'Top customers',
  'Réguliers': 'Regulars',
  'Nouveaux': 'New',
  'Absents': 'Away',
  'Filtrer par étiquette': 'Filter by label',
  'il y a {n} j': '{n} d ago',
  'il y a {n} sem.': '{n} wk ago',
  'il y a {n} mois': '{n} mo ago',
  'il y a 1 an': '1 year ago',
  'il y a {n} ans': '{n} years ago',
  'lavages': 'washes',
  'lavage': 'wash',
}
