// Où la connexion Google Agenda ramène l'utilisateur. Le site revient sur
// `/dashboard/admin` (comportement historique, inchangé) ; la PWA installée, elle,
// démarre la connexion depuis l'Agenda (`?retour=agenda`) et doit y revenir.
//
// Le choix voyage dans le paramètre `state`, sous forme d'un suffixe. Il n'y a
// donc rien à falsifier : le retour compare déjà `state` au cookie httpOnly déposé
// au départ, mot pour mot. Un suffixe absent du cookie fait échouer cette
// comparaison comme n'importe quel `state` inconnu.

export const SUFFIXE_RETOUR_AGENDA = '.agenda'
/** Connexion lancée par un EMPLOYÉ depuis son agenda (`/employe`) : le jeton va sur sa ligne `washer_members`. */
export const SUFFIXE_RETOUR_EMPLOYE = '.employe'

/** Cookie httpOnly qui porte le `state` attendu au retour de Google.
 *
 *  Ici et non dans la route de départ : un fichier `route.ts` ne peut exporter que ses
 *  gestionnaires et les réglages que Next connaît. Le `export const STATE_COOKIE` qui y vivait
 *  faisait échouer la vérification de types de `next build` (« Property 'STATE_COOKIE' is
 *  incompatible with index signature ») — pas `tsc`, qui ne voit pas ces contraintes. */
export const STATE_COOKIE = 'wb_gcal_state'

export function etatConnexionGoogle(jetonAleatoire: string, versAgenda: boolean): string {
  return versAgenda ? `${jetonAleatoire}${SUFFIXE_RETOUR_AGENDA}` : jetonAleatoire
}

export function retourVersAgenda(etat: string): boolean {
  return etat.endsWith(SUFFIXE_RETOUR_AGENDA)
}

export function etatConnexionGoogleEmploye(jetonAleatoire: string): string {
  return `${jetonAleatoire}${SUFFIXE_RETOUR_EMPLOYE}`
}

export function retourVersEmploye(etat: string): boolean {
  return etat.endsWith(SUFFIXE_RETOUR_EMPLOYE)
}

/** Adresse de retour d'un employé : son agenda, avec l'issue dans `?google=`. */
export function destinationRetourEmploye(base: string, issue: IssueConnexionGoogle): string {
  return `${base}/employe?google=${issue}`
}

export type IssueConnexionGoogle = 'ok' | 'erreur' | 'sans-jeton'

/** Adresse de retour, absolue. `base` : l'origine de l'application, sans « / » final. */
export function destinationRetourGoogle(base: string, versAgenda: boolean, issue: IssueConnexionGoogle): string {
  if (versAgenda) return `${base}/dashboard/calendrier?google=${issue}`
  if (issue === 'ok') return `${base}/dashboard/admin?tab=identite&success=google-calendar`
  if (issue === 'sans-jeton') return `${base}/dashboard/admin?error=google-calendar-no-token`
  return `${base}/dashboard/admin?error=google-calendar`
}
