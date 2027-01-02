import { NextResponse } from 'next/server'
import { fuseauDuLaveur } from '@/lib/fuseaux'
import { porteurDuJeton } from '@/lib/ia/connexions'
import { consigneEquipe } from '@/lib/ia/equipe'
import { lireEquipe } from '@/lib/ia/equipeServeur'
import { CONSIGNES, OUTILS, appelerOutil, decrireOutils, type LaveurIA } from '@/lib/ia/outils'
import { traiterMessage } from '@/lib/ia/protocole'
import { baseSite } from '@/lib/ia/regles'
import { iaPermise, terrainPourConnexion } from '@/lib/ia/services'
import { commeLeLaveur } from '@/lib/ia/session'
import { logger } from '@/lib/logger'
import { cleanupRateLimit, rateLimit } from '@/lib/rateLimit'
import { createAdminClient } from '@/lib/supabase/admin'
import { telephoneAVerifier } from '@/lib/telephoneAVerifier'

// La « prise » où se branchent Claude, ChatGPT et Gemini (protocole MCP). Chaque appel porte le jeton d'UNE connexion, donc d'UN laveur.
export const dynamic = 'force-dynamic'
export const maxDuration = 60

const nonAutorise = () => NextResponse.json({ error: 'invalid_token' }, {
  status: 401, headers: { 'WWW-Authenticate': `Bearer resource_metadata="${baseSite()}/.well-known/oauth-protected-resource/api/mcp", scope="washboard"` },
})

export async function POST(req: Request) {
  const admin = createAdminClient()
  try {
    const porteur = await porteurDuJeton(admin, req.headers.get('authorization'))
    if (!porteur) return nonAutorise()
    cleanupRateLimit()
    if (!rateLimit(`ia:${porteur.id}`, 90, 60_000).ok) return NextResponse.json({ error: 'rate_limited' }, { status: 429, headers: { 'Retry-After': '60' } })

    const { data: washer, error } = await admin.from('washers').select('*').eq('id', porteur.washer_id).eq('user_id', porteur.user_id).maybeSingle()
    if (error) throw error
    // Compte supprimé, en cours de suppression, offre redescendue en Découverte, ou fonction refermée : l'assistant perd l'accès aussitôt.
    if (!washer || !iaPermise(washer) || (washer.account_status && washer.account_status !== 'active') || telephoneAVerifier(washer)) return nonAutorise()

    const texte = await req.text()
    if (texte.length > 100_000) return NextResponse.json({ error: 'too_large' }, { status: 413 })
    let message: unknown = null
    try { message = JSON.parse(texte) } catch { /* `traiterMessage` refuse un message vide */ }

    const equipe = await lireEquipe(admin, washer.id)
    // Un branchement fait avant l'ouverture des gestes « terrain » garde ce qu'il avait accepté (sans l'adresse).
    const terrain = terrainPourConnexion(washer.slug, porteur.cree_le)
    const { statut, corps } = await traiterMessage(message, {
      nom: 'WashBoard', version: '1.0.0', consignes: `${CONSIGNES}\n${consigneEquipe(equipe)}`, outils: decrireOutils(porteur.peut_modifier, equipe, washer.slug, terrain),
      appeler: async (nom, args) => {
        const r = await appelerOutil({
          admin, washer: washer as LaveurIA, fuseau: fuseauDuLaveur(washer), peutModifier: porteur.peut_modifier, terrain, maintenant: Date.now(), equipe,
          agir: faire => commeLeLaveur(admin, porteur.user_id, faire),
        }, nom, args, e => logger.error('ia.outil_failed', { washerId: washer.id, outil: nom }, e))
        // Trace de ce que l'assistant a fait, sans aucune donnée client.
        if (r && !OUTILS[nom].lecture) logger.info('ia.action', { washerId: washer.id, service: porteur.service, outil: nom, reussie: !r.isError })
        return r
      },
    })
    return corps ? NextResponse.json(corps, { status: statut, headers: { 'Cache-Control': 'no-store' } }) : new Response(null, { status: statut })
  } catch (e) {
    logger.error('ia.mcp_failed', {}, e)
    return NextResponse.json({ jsonrpc: '2.0', id: null, error: { code: -32603, message: 'Internal error' } }, { status: 500 })
  }
}

// Pas de flux d'événements ni de session : une question, une réponse.
const refuser = () => new Response(null, { status: 405, headers: { Allow: 'POST' } })
export const GET = refuser
export const DELETE = refuser
