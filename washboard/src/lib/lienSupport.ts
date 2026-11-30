import { createHmac, timingSafeEqual } from 'crypto'

// Lien d'accès support : ouvre une session sur le compte d'un laveur, vérifiée côté serveur
// (`/auth/support`). Le jeton du lien magique est signé avec un secret du serveur : seul un lien
// fabriqué par `/api/support/access` est accepté. Avant, la session arrivait dans l'URL
// (`#access_token=…`) et la page la posait sans rien vérifier : n'importe qui pouvait fabriquer
// un lien qui connectait sa victime à SON propre compte, sans qu'elle s'en aperçoive
// (audit Claude Security, 2026-11-30, F19).

function secret(env: Record<string, string | undefined>): string | null {
  return env.SUPABASE_SERVICE_ROLE_KEY || null
}

export function signerJetonSupport(jeton: string, env: Record<string, string | undefined> = process.env): string | null {
  const s = secret(env)
  if (!s || !jeton) return null
  return createHmac('sha256', s).update(`support:${jeton}`).digest('hex')
}

export function signatureSupportValide(jeton: string | null, signature: string | null, env: Record<string, string | undefined> = process.env): boolean {
  if (!jeton || !signature || !/^[0-9a-f]{64}$/.test(signature)) return false
  const attendue = signerJetonSupport(jeton, env)
  if (!attendue) return false
  return timingSafeEqual(Buffer.from(attendue, 'hex'), Buffer.from(signature, 'hex'))
}
