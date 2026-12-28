import { cookies } from 'next/headers'
import { NextRequest, NextResponse } from 'next/server'
import { errorResponse, withErrorHandling } from '@/lib/apiError'
import { isTrustedOrigin } from '@/lib/appOrigin'
import { corpsJson } from '@/lib/corpsJson'
import { liaisonOuverte, MESSAGE_LIAISON_EN_ATTENTE } from '@/lib/liaison'
import { adresseAlerteValide, envoyerEssai, etatPourEcran, lireLiaison, TABLE_LIAISONS } from '@/lib/liaisonServeur'
import { COOKIE_ACCES_SUPPORT } from '@/lib/lienSupport'
import { logger } from '@/lib/logger'
import { migrationEnAttente } from '@/lib/migrationEnAttente'
import { hasFeature } from '@/lib/plan'
import { rateLimit } from '@/lib/rateLimit'
import { requireWasher } from '@/lib/requireWasher'
import { createAdminClient } from '@/lib/supabase/admin'

// Réglages de « Relier mes outils » : `reception` (allumer ou couper), `renouveler` (nouvelles clés), `alerte` (adresse à prévenir,
// vide pour arrêter), `essayer` (envoyer un faux rendez-vous à cette adresse).
async function ouvrir() {
  const auth = await requireWasher()
  if (!auth.ok) return { refus: auth.response }
  // Les clés d'un laveur ne se montrent pas à l'équipe en dépannage sur son compte.
  if ((await cookies()).get(COOKIE_ACCES_SUPPORT)) return { refus: NextResponse.json({ error: 'Seul le laveur peut relier ses outils.' }, { status: 403 }) }

  const { washerId } = auth.ctx
  const admin = createAdminClient()
  const { data: fiche, error: errFiche } = await admin.from('washers').select('*').eq('id', washerId).maybeSingle()
  if (errFiche || !fiche) return { refus: errorResponse('liaison.fiche', errFiche ?? new Error('Fiche absente'), { washerId }) }
  if (!liaisonOuverte(fiche.slug) || !hasFeature(fiche, 'facturation')) return { refus: NextResponse.json({ error: 'Cette fonction n’est pas encore ouverte sur votre compte.' }, { status: 403 }) }
  return { refus: null, washerId, admin }
}

/** L'écran se relit quand le laveur revient de Google ou de Make : il voit tout de suite si son essai est arrivé. */
export const GET = withErrorHandling('liaison.get', async () => {
  const o = await ouvrir()
  return o.refus ?? NextResponse.json({ etat: etatPourEcran(await lireLiaison(o.admin, o.washerId)) })
})

export const POST = withErrorHandling('liaison.post', async (req: NextRequest) => {
  if (!isTrustedOrigin(req.headers.get('origin'))) return NextResponse.json({ error: 'Requête refusée' }, { status: 403 })
  const o = await ouvrir()
  if (o.refus) return o.refus
  const { washerId, admin } = o

  const corps = await corpsJson(req)
  const actuelle = await lireLiaison(admin, washerId)

  if (corps?.action === 'essayer') {
    if (!actuelle?.adresse_alerte) return NextResponse.json({ error: 'Enregistrez d’abord une adresse.' }, { status: 400 })
    if (!rateLimit(`liaison-essai:${washerId}`, 10, 10 * 60_000).ok) return NextResponse.json({ error: 'Trop d’essais. Réessayez dans quelques minutes.' }, { status: 429 })
    await envoyerEssai(admin, actuelle)
    return NextResponse.json({ etat: etatPourEcran(await lireLiaison(admin, washerId)) })
  }

  const valeurs: Record<string, unknown> = {}
  if (corps?.action === 'reception' && typeof corps.active === 'boolean') valeurs.reception = corps.active
  else if (corps?.action === 'renouveler') valeurs.version = (actuelle?.version ?? 0) + 1
  else if (corps?.action === 'alerte') {
    const adresse = corps.adresse ? await adresseAlerteValide(corps.adresse) : null
    if (corps.adresse && !adresse) return NextResponse.json({ error: 'Cette adresse n’est pas joignable. Elle doit commencer par https://.' }, { status: 400 })
    Object.assign(valeurs, { adresse_alerte: adresse, derniere_alerte: null, derniere_alerte_ok: null })
  } else return NextResponse.json({ error: 'Action inconnue' }, { status: 400 })

  const { error } = await admin.from(TABLE_LIAISONS).upsert({ washer_id: washerId, ...valeurs, modifie_le: new Date().toISOString() }, { onConflict: 'washer_id' })
  if (error) {
    if (migrationEnAttente(error)) return NextResponse.json({ error: MESSAGE_LIAISON_EN_ATTENTE }, { status: 503 })
    return errorResponse('liaison.write', error, { washerId })
  }
  logger.info('liaison.modifiee', { washerId, action: corps.action })
  return NextResponse.json({ etat: etatPourEcran(await lireLiaison(admin, washerId)) })
})
