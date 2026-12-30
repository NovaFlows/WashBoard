import { createHash, createHmac, randomBytes, timingSafeEqual } from 'crypto'
import { SITE_URL_FALLBACK } from '@/lib/plan'
import { SERVICES_IA, type ServiceIA } from './services'

// Connexion de WashBoard à l'assistant du laveur (Claude, ChatGPT, Gemini) : règles pures de l'autorisation (OAuth 2.1 + PKCE).
//
// L'assistant ne reçoit jamais le mot de passe ni la session du laveur : il reçoit un jeton propre à cette connexion, dont la base ne garde que
// l'empreinte, et que le laveur coupe quand il veut. Le code d'autorisation ne part que vers les adresses de retour officielles des trois services.

export const DUREE_CODE_MS = 5 * 60_000
export const DUREE_ACCES_S = 3600
/** Sans usage pendant ce temps, la connexion est à refaire. */
export const INACTIVITE_MAX_MS = 90 * 86_400_000
/** Le jeton de renouvellement précédent reste accepté un instant : une réponse perdue en route ne doit pas couper la connexion. */
export const TOLERANCE_RENOUVELLEMENT_MS = 2 * 60_000

export function baseSite(env: Record<string, string | undefined> = process.env): string {
  if (env.NODE_ENV === 'production') return SITE_URL_FALLBACK
  return (env.NEXT_PUBLIC_APP_URL || SITE_URL_FALLBACK).replace(/\/+$/, '')
}
export const adresseMcp = (base: string = baseSite()) => `${base}/api/mcp`

/** Le service auquel appartient cette adresse de retour, ou `null` si elle n'est pas officielle. C'est elle qui dit QUI se connecte, jamais le nom annoncé. */
export function serviceDeLAdresse(adresse: unknown): ServiceIA | null {
  if (typeof adresse !== 'string' || adresse.length > 500) return null
  let u: URL
  try { u = new URL(adresse) } catch { return null }
  if (u.protocol !== 'https:' || u.username || u.password || u.port || u.hash || u.search) return null
  if ((u.hostname === 'claude.ai' || u.hostname === 'claude.com') && u.pathname === '/api/mcp/auth_callback') return 'claude'
  if (u.hostname === 'chatgpt.com' && (u.pathname === '/connector_platform_oauth_redirect' || /^\/connector\/oauth\/[\w-]+$/.test(u.pathname))) return 'chatgpt'
  // Relevée dans nos journaux lors du premier essai réel (2026-12-30) : la même pour tous les utilisateurs de Muse.
  if (u.hostname === 'agent.meta.ai' && u.pathname === '/api/hatch/oauth/callback') return 'muse'
  // Ce domaine de Google sert à tous les projets : seul le préfixe des serveurs ajoutés dans l'appli Gemini est accepté.
  if (SERVICES_IA.includes('gemini') && u.hostname === 'oauth-redirect.googleusercontent.com' && /^\/r\/user_bound_custom-mcp-[\w-]+$/.test(u.pathname)) return 'gemini'
  return null
}

function signer(texte: string, env: Record<string, string | undefined>): string {
  const secret = env.SUPABASE_SERVICE_ROLE_KEY
  if (!secret) throw new Error('Secret de signature absent')
  return createHmac('sha256', secret).update(`client-ia:${texte}`).digest('base64url')
}

function egales(a: string, b: string): boolean {
  const x = Buffer.from(a), y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

/** Identifiant remis à l'assistant quand il s'inscrit : ses adresses de retour, signées. Rien à garder en base, donc rien à remplir pour un robot. */
export function creerClientId(adresses: string[], env: Record<string, string | undefined> = process.env): string {
  const corps = Buffer.from(JSON.stringify({ r: adresses })).toString('base64url')
  return `${corps}.${signer(corps, env)}`
}

export function adressesDuClient(clientId: unknown, env: Record<string, string | undefined> = process.env): string[] | null {
  if (typeof clientId !== 'string' || clientId.length > 4000) return null
  const [corps, signature, reste] = clientId.split('.')
  if (!corps || !signature || reste !== undefined || !egales(signer(corps, env), signature)) return null
  try {
    const lu = JSON.parse(Buffer.from(corps, 'base64url').toString()) as { r?: unknown }
    return Array.isArray(lu.r) && lu.r.every(x => typeof x === 'string') ? lu.r as string[] : null
  } catch { return null }
}

export type DemandeAutorisation = {
  service: ServiceIA; clientId: string; adresseRetour: string; defi: string; etat: string | null
}
type Parametres = Record<string, string | undefined>

/** `erreur` : la demande est refusée sur place, sans renvoyer personne vers une adresse non vérifiée. */
export function lireDemande(p: Parametres, env: Record<string, string | undefined> = process.env): { ok: true; demande: DemandeAutorisation } | { ok: false; erreur: string } {
  const adresses = adressesDuClient(p.client_id, env)
  const service = serviceDeLAdresse(p.redirect_uri)
  if (!adresses || !service || !adresses.includes(p.redirect_uri!)) return { ok: false, erreur: 'client' }
  if (p.response_type !== 'code') return { ok: false, erreur: 'type' }
  if (p.code_challenge_method !== 'S256' || !/^[\w-]{43}$/.test(p.code_challenge ?? '')) return { ok: false, erreur: 'pkce' }
  if (p.resource && !ressourceAcceptee(p.resource, env)) return { ok: false, erreur: 'ressource' }
  if ((p.state ?? '').length > 4000) return { ok: false, erreur: 'etat' }
  return { ok: true, demande: { service, clientId: p.client_id!, adresseRetour: p.redirect_uri!, defi: p.code_challenge!, etat: p.state ?? null } }
}

export function ressourceAcceptee(ressource: string, env: Record<string, string | undefined> = process.env): boolean {
  const base = baseSite(env)
  return [adresseMcp(base), base].includes(ressource.replace(/\/+$/, ''))
}

/** L'adresse de retour complétée. `iss` : exigé par ChatGPT (RFC 9207), il prouve que la réponse vient bien de nous. */
export function retourVers(d: DemandeAutorisation, reponse: { code: string } | { erreur: string }, env: Record<string, string | undefined> = process.env): string {
  const u = new URL(d.adresseRetour)
  if ('code' in reponse) u.searchParams.set('code', reponse.code)
  else u.searchParams.set('error', reponse.erreur)
  if (d.etat !== null) u.searchParams.set('state', d.etat)
  u.searchParams.set('iss', baseSite(env))
  return u.toString()
}

export const nouveauJeton = (prefixe: string) => `${prefixe}_${randomBytes(32).toString('base64url')}`
export const empreinte = (jeton: string) => createHash('sha256').update(jeton).digest('hex')

export function defiRespecte(verificateur: unknown, defi: string | null | undefined): boolean {
  if (typeof verificateur !== 'string' || !/^[\w.~-]{43,128}$/.test(verificateur) || !defi) return false
  return egales(createHash('sha256').update(verificateur).digest('base64url'), defi)
}
