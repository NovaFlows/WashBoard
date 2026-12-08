import type { Dictionnaire } from '../../traduire'

// Étiquettes automatiques des clients (gros client, absent depuis X mois…) et durées « il y a … » des tuiles.
export const etiquettesClients: Dictionnaire = {
  'Gros client': 'Top-Kunde',
  'Régulier': 'Stammkunde',
  'Absent depuis {mois} mois': 'Seit {mois} Monaten nicht da',
  'Perdu de vue': 'Verloren',
  'RDV à venir': 'Termin bevorstehend',
  'Gros clients': 'Top-Kunden',
  'Réguliers': 'Stammkunden',
  'Nouveaux': 'Neue',
  'Absents': 'Abwesend',
  'Filtrer par étiquette': 'Nach Label filtern',
  'il y a {n} j': 'vor {n} T.',
  'il y a {n} sem.': 'vor {n} Wo.',
  'il y a {n} mois': 'vor {n} Mon.',
  'il y a 1 an': 'vor 1 Jahr',
  'il y a {n} ans': 'vor {n} Jahren',
  'lavages': 'Wäschen',
  'lavage': 'Wäsche',
}
