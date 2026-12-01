import { createHmac, timingSafeEqual } from 'crypto'

// Lien d'accès support : ouvre une session sur le compte d'un laveur, vérifiée côté serveur
// (`/auth/support`). Le jeton du lien magique est signé avec un secret du serveur : seul un lien
// fabriqué par `/api/support/access` est accepté. Avant, la session arrivait dans l'URL
// (`#access_token=…`) et la page la posait sans rien vérifier : n'importe qui pouvait fabriquer
// un lien qui connectait sa victime à SON propre compte, sans qu'elle s'en aperçoive
// (audit Claude Security, 2026-11-30, F19).
//
// La fin de l'accès accordé par le laveur voyage avec le lien, signée elle aussi, puis dans un
// cookie du navigateur du support : passé cette heure, la session est fermée (`proxy.ts`,
// `requireWasher`). Avant, elle continuait de se renouveler indéfiniment (F13).

export const COOKIE_ACCES_SUPPORT = 'wb_acces_support'

function secret(env: Record<string, string | undefined>): string | null {
  return env.SUPABASE_SERVICE_ROLE_KEY || null
}

function signer(texte: string, env: Record<string, string | undefined>): string | null {
  const s = secret(env)
  return s ? createHmac('sha256', s).update(texte).digest('hex') : null
}

function egales(attendue: string | null, recue: string | null): boolean {
  if (!attendue || !recue || !/^[0-9a-f]{64}$/.test(recue)) return false
  return timingSafeEqual(Buffer.from(attendue, 'hex'), Buffer.from(recue, 'hex'))
}

export function signerJetonSupport(jeton: string, fin: string, env: Record<string, string | undefined> = process.env): string | null {
  if (!jeton || !fin) return null
  return signer(`support:${jeton}|${fin}`, env)
}

export function signatureSupportValide(jeton: string | null, fin: string | null, signature: string | null, env: Record<string, string | undefined> = process.env): boolean {
  if (!jeton || !fin) return false
  return egales(signer(`support:${jeton}|${fin}`, env), signature)
}

/** Valeur du cookie posé sur le navigateur du support : la fin de l'accès, signée. */
export function valeurCookieAcces(fin: string, env: Record<string, string | undefined> = process.env): string | null {
  const sig = signer(`fin:${fin}`, env)
  return sig ? `${fin}.${sig}` : null
}

/** L'accès support porté par ce cookie est-il terminé ? Un cookie illisible ou falsifié l'est. */
export function accesSupportTermine(valeur: string, maintenant: number, env: Record<string, string | undefined> = process.env): boolean {
  const i = valeur.lastIndexOf('.')
  if (i <= 0) return true
  const fin = valeur.slice(0, i)
  if (!egales(signer(`fin:${fin}`, env), valeur.slice(i + 1))) return true
  const t = new Date(fin).getTime()
  return !Number.isFinite(t) || maintenant >= t
}
