// « Proposer un appel » (demande de Yanis, 2026-12-28) : depuis une question d'un laveur,
// l'équipe choisit qui prend l'appel (Yanis, Alex ou Ryan) et envoie dans la conversation
// une carte avec un bouton qui ouvre WhatsApp sur ce numéro.
//
// Pas de nouvelle colonne en base : la proposition est un message d'équipe ordinaire dont le
// texte finit par le lien wa.me du membre choisi. Les écrans qui connaissent ce format
// (`lirePropositionAppel`) le dessinent en carte ; partout ailleurs (ancien client, export),
// il reste une phrase lisible avec un lien qui marche.

export type MembreAppel = { id: 'yanis' | 'alex' | 'ryan'; prenom: string; numero: string }

/** Numéros au format national, tels que donnés par l'équipe. */
export const EQUIPE_APPEL: readonly MembreAppel[] = [
  { id: 'yanis', prenom: 'Yanis', numero: '0783825638' },
  { id: 'alex', prenom: 'Alex', numero: '0684140438' },
  { id: 'ryan', prenom: 'Ryan', numero: '0666459456' },
]

/** « 0783825638 » → « 07 83 82 56 38 ». */
export function numeroLisible(numero: string): string {
  return numero.replace(/(\d{2})(?=\d)/g, '$1 ')
}

/** wa.me attend l'indicatif sans « + » ni zéro initial : 0783825638 → 33783825638. */
export function lienWhatsapp(numero: string): string {
  return `https://wa.me/33${numero.replace(/^0/, '')}`
}

export function texteProposition(membre: MembreAppel): string {
  return `On en parle de vive voix ? Appelle ${membre.prenom} sur WhatsApp : ${lienWhatsapp(membre.numero)}`
}

/** Le membre proposé si `texte` est exactement une proposition d'appel, sinon `null`.
 *  Comparaison stricte avec les textes générés : un laveur qui colle un lien wa.me dans son
 *  propre message n'obtient jamais de carte (et l'appelant ne l'applique qu'aux messages de
 *  l'équipe). */
export function lirePropositionAppel(texte: string): MembreAppel | null {
  const t = texte.trim()
  return EQUIPE_APPEL.find(m => texteProposition(m) === t) ?? null
}

/** Texte d'aperçu (listes de conversations) : la proposition d'appel y apparaît en clair,
 *  sans le lien wa.me. */
export function apercuMessage(texte: string): string {
  const membre = lirePropositionAppel(texte)
  return membre ? `Appel WhatsApp proposé avec ${membre.prenom}` : texte
}
