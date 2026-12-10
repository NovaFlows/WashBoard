// Qui s'affiche où, sur l'accueil : un rendez-vous n'apparaît qu'UNE fois.
//
// Avant, une demande en attente pour dimanche s'affichait trois fois — dans « Prochain
// rendez-vous », dans « À confirmer » et dans « Ensuite » — et se lisait comme trois rendez-vous.
// La règle : une demande en attente attend une réponse, elle vit dans « À confirmer » et nulle
// part ailleurs ; le rendez-vous mis en vedette n'est jamais répété dans « Ensuite ».
// (Les demandes du JOUR restent dans « La journée », elles ne passent pas par ici.)

export type AvecStatut = { status?: string | null }

/**
 * @param aVenir les rendez-vous des jours suivants, dans l'ordre (demandes en attente comprises)
 * @param duJour le prochain rendez-vous d'aujourd'hui, s'il en reste : il passe devant tout le reste
 */
export function repartirProchains<T extends AvecStatut>(aVenir: readonly T[], duJour: T | null): { prochain: T | null; ensuite: T[] } {
  const confirmes = aVenir.filter(b => b.status !== 'pending')
  const prochain = duJour ?? confirmes[0] ?? null
  return { prochain, ensuite: confirmes.filter(b => b !== prochain) }
}
