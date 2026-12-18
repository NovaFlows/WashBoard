import { estIdentifiantEmploye } from '@/lib/membres'

// Changement d'adresse e-mail d'un laveur connecté (2026-12-17). Le navigateur appelait
// directement `supabase.auth.updateUser({ email })` : l'envoi d'e-mails de Supabase n'est pas
// fonctionnel sur ce projet (« Error sending email change email »). Comme « mot de passe oublié »,
// la route (`POST /api/washer/email`) fabrique le lien côté serveur et l'envoie avec Resend.

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
/** Caractères qui n'ont rien à faire dans une adresse saisie par un laveur (injection dans l'e-mail,
 *  plusieurs destinataires, noms d'affichage) : refusés avant d'aller plus loin. */
const CARACTERES_REFUSES = /[<>,;"()\s]/
/** Longueur maximale d'une adresse e-mail (RFC 5321). */
const ADRESSE_MAX = 254
/** Un jeton Supabase est une empreinte hexadécimale ; large pour ne pas casser si le format change. */
const JETON_RE = /^[A-Za-z0-9_-]{20,200}$/

/** Clé d'`app_metadata` où la demande note l'adresse d'avant, pour le second avis (voir `app/auth/changer-email/route.ts`). */
export const CLE_ANCIENNE_ADRESSE = 'adresse_avant_changement'

export type NouvelleAdresse = { erreur: string } | { adresse: string }

/** Ce qu'on accepte comme nouvelle adresse : bien formée, différente de l'actuelle (casse ignorée),
 *  et pas sur le domaine technique des comptes employés (il ne reçoit aucun courrier). */
export function verifierNouvelleAdresse(saisie: unknown, actuelle: string | null | undefined): NouvelleAdresse {
  const brute = typeof saisie === 'string' ? saisie.trim() : ''
  if (!brute || brute.length > ADRESSE_MAX || CARACTERES_REFUSES.test(brute) || !EMAIL_RE.test(brute) || estIdentifiantEmploye(brute)) {
    return { erreur: 'Adresse e-mail invalide.' }
  }
  const adresse = brute.toLowerCase()
  if (adresse === (actuelle ?? '').trim().toLowerCase()) return { erreur: 'C’est déjà votre adresse e-mail.' }
  return { adresse }
}

/** Un jeton reçu dans l'adresse du lien : on n'envoie à Supabase que ce qui a la forme d'un jeton. */
export function jetonValide(valeur: unknown): valeur is string {
  return typeof valeur === 'string' && JETON_RE.test(valeur)
}

/** Le jeton à présenter à Supabase, lu dans le lien que `generateLink` fabrique.
 *
 *  On lit le paramètre `token` du lien et PAS `properties.hashed_token` : pour le type
 *  `email_change_new`, Supabase renvoie dans `hashed_token` une empreinte calculée avec la mauvaise
 *  adresse, que `verifyOtp` refuse (« Token has expired or is invalid »), alors que le jeton du
 *  lien, lui, est accepté (vérifié le 2026-12-17). Pour `email_change_current` les deux sont égaux. */
export function jetonDuLien(actionLink: string | null | undefined): string | null {
  if (!actionLink) return null
  try {
    const jeton = new URL(actionLink).searchParams.get('token')
    return jetonValide(jeton) ? jeton : null
  } catch {
    return null
  }
}

/** Le lien envoyé à la NOUVELLE boîte : il ouvre une page à bouton (`/changer-email`) et ne change
 *  rien par lui-même. Il porte les deux jetons de Supabase (celui de la nouvelle adresse et celui de
 *  l'ancienne), présentés au clic du bouton par `app/auth/changer-email/route.ts`. */
export function lienChangementEmail(origine: string, jetonAncienne: string, jetonNouvelle: string): string {
  const parametres = new URLSearchParams({ a: jetonAncienne, n: jetonNouvelle })
  return `${origine}/changer-email?${parametres.toString()}`
}

/** « jean.dupont@exemple.fr » → « j***@exemple.fr » : de quoi reconnaître l'adresse sans la divulguer
 *  (elle est montrée à l'ancienne boîte, qui peut ne plus être celle du laveur). */
export function masquerAdresse(adresse: string): string {
  const arobase = adresse.lastIndexOf('@')
  if (arobase < 1) return '***'
  return `${adresse[0]}***${adresse.slice(arobase)}`
}
