import { NextRequest, NextResponse } from 'next/server'
import { requireWasher } from '@/lib/requireWasher'
import { createAdminClient } from '@/lib/supabase/admin'
import { logger } from '@/lib/logger'
import { isTrustedOrigin } from '@/lib/appOrigin'
import { rateLimit, cleanupRateLimit, clientIp } from '@/lib/rateLimit'
import { passageDepuis } from '@/lib/espaceTest'

// Bascule entre le vrai compte d'un laveur et sa copie d'essai (lib/espaceTest). Le sens et le compte d'arrivée sont décidés
// ici, d'après le compte connecté : le navigateur n'envoie que le mot de passe, exigé pour revenir sur le vrai compte.
// La nouvelle session remplace l'ancienne dans les cookies de cette réponse.

const FENETRE_MS = 10 * 60 * 1000
const ESSAIS_MAX = 6
const INDISPONIBLE = 'Service momentanément indisponible. Réessayez dans un instant.'

export async function POST(req: NextRequest) {
  if (!isTrustedOrigin(req.headers.get('origin')) || !req.headers.get('content-type')?.includes('application/json')) {
    return NextResponse.json({ error: 'Requête refusée' }, { status: 403 })
  }
  const auth = await requireWasher()
  if (!auth.ok) return auth.response
  const { supabase, washerId } = auth.ctx

  const admin = createAdminClient()
  const { data: fiche, error: erreurFiche } = await admin.from('washers').select('slug').eq('id', washerId).maybeSingle()
  if (erreurFiche) {
    logger.error('espace_test.fiche_illisible', { washerId }, erreurFiche)
    return NextResponse.json({ error: INDISPONIBLE }, { status: 503 })
  }
  const passage = passageDepuis(fiche?.slug)
  if (!passage) return NextResponse.json({ error: 'Non autorisé' }, { status: 403 })

  const corps = await req.json().catch(() => null) as { motDePasse?: unknown } | null
  const motDePasse = typeof corps?.motDePasse === 'string' ? corps.motDePasse : ''
  if (passage.motDePasseExige && !motDePasse) return NextResponse.json({ error: 'Entrez votre mot de passe.' }, { status: 400 })

  cleanupRateLimit()
  if (!rateLimit(`espace-test:${washerId}`, ESSAIS_MAX, FENETRE_MS).ok || !rateLimit(`espace-test-ip:${clientIp(req)}`, ESSAIS_MAX, FENETRE_MS).ok) {
    logger.warn('espace_test.rate_limited', { washerId })
    return NextResponse.json({ error: 'Trop d’essais. Réessayez dans 10 minutes.' }, { status: 429 })
  }

  const { data: arrivee, error: erreurArrivee } = await admin.from('washers').select('user_id').eq('slug', passage.vers).maybeSingle()
  const { data: compte, error: erreurCompte } = arrivee?.user_id
    ? await admin.auth.admin.getUserById(arrivee.user_id as string)
    : { data: null, error: null }
  const email = compte?.user?.email
  if (!email) {
    logger.error('espace_test.compte_introuvable', { washerId }, erreurArrivee ?? erreurCompte)
    return NextResponse.json({ error: INDISPONIBLE }, { status: 503 })
  }

  if (passage.motDePasseExige) {
    const { error } = await supabase.auth.signInWithPassword({ email, password: motDePasse })
    if (error?.code === 'invalid_credentials') {
      logger.warn('espace_test.mot_de_passe_refuse', { washerId })
      return NextResponse.json({ error: 'Mot de passe incorrect.' }, { status: 400 })
    }
    if (error) {
      logger.error('espace_test.retour_failed', { washerId }, error)
      return NextResponse.json({ error: INDISPONIBLE }, { status: 503 })
    }
  } else {
    const { data: lien, error: erreurLien } = await admin.auth.admin.generateLink({ type: 'magiclink', email })
    const jeton = lien?.properties?.hashed_token
    const erreur = erreurLien || !jeton
      ? erreurLien ?? new Error('jeton absent')
      : (await supabase.auth.verifyOtp({ type: 'magiclink', token_hash: jeton })).error
    if (erreur) {
      logger.error('espace_test.ouverture_failed', { washerId }, erreur)
      return NextResponse.json({ error: INDISPONIBLE }, { status: 503 })
    }
  }
  logger.info('espace_test.bascule', { washerId, versTest: !passage.motDePasseExige })
  return NextResponse.json({ success: true })
}
