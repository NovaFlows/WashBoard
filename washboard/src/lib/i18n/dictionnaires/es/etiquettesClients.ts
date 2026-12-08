import type { Dictionnaire } from '../../traduire'

// Étiquettes automatiques des clients (gros client, absent depuis X mois…) et durées « il y a … » des tuiles.
export const etiquettesClients: Dictionnaire = {
  'Gros client': 'Cliente estrella',
  'Régulier': 'Habitual',
  'Absent depuis {mois} mois': 'Ausente desde hace {mois} meses',
  'Perdu de vue': 'Perdido',
  'RDV à venir': 'Cita próxima',
  'Gros clients': 'Clientes estrella',
  'Réguliers': 'Habituales',
  'Nouveaux': 'Nuevos',
  'Absents': 'Ausentes',
  'Filtrer par étiquette': 'Filtrar por etiqueta',
  'il y a {n} j': 'hace {n} d',
  'il y a {n} sem.': 'hace {n} sem.',
  'il y a {n} mois': 'hace {n} meses',
  'il y a 1 an': 'hace 1 año',
  'il y a {n} ans': 'hace {n} años',
  'lavages': 'lavados',
  'lavage': 'lavado',
}
