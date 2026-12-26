import { NextResponse } from 'next/server'
import { corpsJson } from '@/lib/corpsJson'
import { creerClientId, serviceDeLAdresse } from '@/lib/ia/regles'
import { PORTEE } from '@/lib/ia/connexions'
import { logger } from '@/lib/logger'
import { cleanupRateLimit, clientIp, rateLimit } from '@/lib/rateLimit'

// L'assistant se présente avant de demander l'accès (RFC 7591). Seules les adresses de retour officielles des trois services sont acceptées.
export async function POST(req: Request) {
  cleanupRateLimit()
  if (!rateLimit(`ia-inscription:${clientIp(req)}`, 60, 10 * 60_000).ok) return NextResponse.json({ error: 'temporarily_unavailable' }, { status: 429 })
  const corps = await corpsJson(req)
  const adresses: unknown = corps?.redirect_uris
  if (!Array.isArray(adresses) || adresses.length === 0 || adresses.length > 5 || !adresses.every(a => serviceDeLAdresse(a))) {
    // Tracé : c'est ici qu'on verra si l'un des trois services change d'adresse de retour.
    logger.warn('ia.inscription_refusee', { adresses: JSON.stringify(adresses ?? null).slice(0, 300) })
    return NextResponse.json({ error: 'invalid_redirect_uri', error_description: 'Only Claude, ChatGPT and Gemini can connect to WashBoard.' }, { status: 400 })
  }
  return NextResponse.json({
    client_id: creerClientId(adresses as string[]), client_id_issued_at: Math.floor(Date.now() / 1000), redirect_uris: adresses,
    ...(typeof corps?.client_name === 'string' ? { client_name: corps.client_name.slice(0, 100) } : {}),
    grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none', scope: PORTEE,
  }, { status: 201, headers: { 'Cache-Control': 'no-store' } })
}
