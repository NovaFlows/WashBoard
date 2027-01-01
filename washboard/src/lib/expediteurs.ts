// Noms d'expéditeur SMS déjà validés chez Brevo. Information pour l'équipe seulement (écran
// Équipe › Expéditeurs SMS) : un nom de cette liste n'est plus approuvé d'office, car la liste ne
// dit pas à quel laveur il appartient. N'importe quel compte pouvait sinon envoyer des SMS sous le
// nom d'un autre (audit Claude Security, 2026-11-30, F15). Chaque demande passe par l'équipe.
// À tenir à jour avec le compte Brevo.
export const EXPEDITEURS_APPROUVES: readonly string[] = ['AutoNett', 'GLNETTOYAGE', 'HeCleanAuto', 'CleanLI', 'JuAutoRenov', 'Automaclean', 'Tsuya', 'PimpMyCar', 'CleanCar', 'Azura', 'OGClean', 'AinClean', 'cleanAuto']

/** Le nom est-il déjà validé chez Brevo ? (aide à la décision de l'équipe, jamais une approbation) */
export function estExpediteurApprouve(nom: string): boolean {
  return EXPEDITEURS_APPROUVES.includes(nom.trim())
}
