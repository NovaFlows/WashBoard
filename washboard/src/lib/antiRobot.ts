import { createHmac, timingSafeEqual } from 'crypto'
import { logger } from '@/lib/logger'

// Anti-robots des formulaires publics de réservation (`/api/bookings` hors saisie du laveur,
// `/api/booking/book`). Deux preuves envoyées par le navigateur :
//   - `preuve_ouverture` : l'heure d'ouverture de la page, signée par le serveur. Une demande
//     envoyée moins de 3 s après est refusée (aucun humain ne remplit le parcours aussi vite).
//   - `preuve_humain` : le jeton Cloudflare Turnstile, vérifié auprès de Cloudflare. Actif
//     seulement si les deux clés sont configurées ; si Cloudflare ne répond pas, on laisse
//     passer (perdre une vraie réservation coûte plus cher qu'un spam).

export const DELAI_MIN_MS = 3_000
const VERIFICATION_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'

type Env = Record<string, string | undefined>

function signer(horodatage: string, env: Env): string | null {
  const secret = env.SUPABASE_SERVICE_ROLE_KEY
  return secret ? createHmac('sha256', secret).update(`ouverture:${horodatage}`).digest('hex') : null
}

/** Jeton remis à l'ouverture du formulaire : `<ms>.<signature>`. */
export function jetonOuverture(maintenant: number = Date.now(), env: Env = process.env): string | null {
  const sig = signer(String(maintenant), env)
  return sig ? `${maintenant}.${sig}` : null
}

export type VerdictOuverture = 'ok' | 'absent' | 'trop_rapide'

export function verifierOuverture(jeton: unknown, maintenant: number = Date.now(), env: Env = process.env): VerdictOuverture {
  // Sans secret, aucun jeton n'a pu être signé : on ne bloque personne sur une erreur de config.
  if (!env.SUPABASE_SERVICE_ROLE_KEY) return 'ok'
  if (typeof jeton !== 'string') return 'absent'
  const m = /^(\d{13})\.([0-9a-f]{64})$/.exec(jeton)
  if (!m) return 'absent'
  const attendue = signer(m[1], env)
  if (!attendue || !timingSafeEqual(Buffer.from(attendue, 'hex'), Buffer.from(m[2], 'hex'))) return 'absent'
  return maintenant - Number(m[1]) >= DELAI_MIN_MS ? 'ok' : 'trop_rapide'
}

/** Les deux clés sont nécessaires : sans la clé publique, le navigateur n'envoie aucun jeton. */
export function turnstileActif(env: Env = process.env): boolean {
  return !!env.TURNSTILE_SECRET_KEY && !!env.NEXT_PUBLIC_TURNSTILE_SITE_KEY
}

export type VerdictHumain = 'ok' | 'refuse' | 'inactif' | 'indisponible'

export async function verifierHumain(
  jeton: unknown, ip: string | null, env: Env = process.env, appel: typeof fetch = fetch,
): Promise<VerdictHumain> {
  if (!turnstileActif(env)) return 'inactif'
  if (typeof jeton !== 'string' || !jeton || jeton.length > 2048) return 'refuse'
  try {
    const corps = new URLSearchParams({ secret: env.TURNSTILE_SECRET_KEY!, response: jeton })
    if (ip && ip !== 'unknown') corps.set('remoteip', ip)
    const reponse = await appel(VERIFICATION_URL, { method: 'POST', body: corps, signal: AbortSignal.timeout(5_000) })
    if (!reponse.ok) return 'indisponible'
    const resultat = await reponse.json() as { success?: boolean; 'error-codes'?: string[] }
    if (resultat.success === true) return 'ok'
    return resultat['error-codes']?.includes('internal-error') ? 'indisponible' : 'refuse'
  } catch {
    return 'indisponible'
  }
}

export type Preuves = { preuve_ouverture?: unknown; preuve_humain?: unknown }

/** `null` si la demande passe, sinon la raison du refus (déjà tracée). */
export async function refusAntiRobot(
  preuves: Preuves, ip: string, contexte: { route: string; washerId?: string },
): Promise<'ouverture_absente' | 'trop_rapide' | 'humain_refuse' | null> {
  const ouverture = verifierOuverture(preuves.preuve_ouverture)
  if (ouverture !== 'ok') {
    const raison = ouverture === 'absent' ? 'ouverture_absente' : 'trop_rapide'
    logger.warn('antirobot.refus', { ...contexte, ip, raison })
    return raison
  }
  const humain = await verifierHumain(preuves.preuve_humain, ip)
  if (humain === 'indisponible') logger.error('antirobot.cloudflare_indisponible', contexte)
  if (humain === 'refuse') {
    logger.warn('antirobot.refus', { ...contexte, ip, raison: 'humain_refuse' })
    return 'humain_refuse'
  }
  return null
}

export const MESSAGE_REFUS_ROBOT = 'Nous n’avons pas pu vérifier votre demande. Rechargez la page puis réessayez.'
