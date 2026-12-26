import { NextResponse } from 'next/server'
import { echangerCode, renouveler } from '@/lib/ia/connexions'
import { ressourceAcceptee } from '@/lib/ia/regles'
import { logger } from '@/lib/logger'
import { cleanupRateLimit, clientIp, rateLimit } from '@/lib/rateLimit'
import { createAdminClient } from '@/lib/supabase/admin'

// Échange du code d'autorisation, puis renouvellement (RFC 6749). Appelé par les serveurs de l'assistant, sans cookie.
const repondre = (corps: object, status = 200) => NextResponse.json(corps, { status, headers: { 'Cache-Control': 'no-store', Pragma: 'no-cache' } })

export async function POST(req: Request) {
  cleanupRateLimit()
  if (!rateLimit(`ia-jeton:${clientIp(req)}`, 300, 10 * 60_000).ok) return repondre({ error: 'temporarily_unavailable' }, 429)
  const p = new URLSearchParams(await req.text().catch(() => ''))
  const lire = (nom: string) => p.get(nom) ?? ''
  if (p.has('resource') && !ressourceAcceptee(lire('resource'))) return repondre({ error: 'invalid_target' }, 400)
  const type = lire('grant_type')
  if (type !== 'authorization_code' && type !== 'refresh_token') return repondre({ error: 'unsupported_grant_type' }, 400)
  try {
    const admin = createAdminClient()
    const jetons = type === 'authorization_code'
      ? await echangerCode(admin, { code: lire('code'), clientId: lire('client_id'), adresseRetour: lire('redirect_uri'), verificateur: lire('code_verifier') })
      : await renouveler(admin, { jeton: lire('refresh_token'), clientId: lire('client_id') })
    return jetons ? repondre(jetons) : repondre({ error: 'invalid_grant' }, 400)
  } catch (e) {
    logger.error('ia.jeton_failed', { type }, e)
    return repondre({ error: 'server_error' }, 500)
  }
}
