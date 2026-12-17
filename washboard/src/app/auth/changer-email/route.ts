import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { createAdminClient } from '@/lib/supabase/admin'
import { logger } from '@/lib/logger'
import { isTrustedOrigin } from '@/lib/appOrigin'
import { CLE_ANCIENNE_ADRESSE, jetonValide, masquerAdresse } from '@/lib/changerEmail'
import { rateLimit, cleanupRateLimit, clientIp } from '@/lib/rateLimit'
import { sendAlerteChangementEmail } from '@/lib/email'

// Application du changement d'adresse e-mail (lien envoyé par `POST /api/washer/email`).
//
// Le lien de l'e-mail ouvre la page `/changer-email`, qui ne change rien : son bouton envoie CE
// formulaire. Seul un POST applique le changement, parce que les analyseurs de liens des messageries
// (Safe Links…) ouvrent les liens en GET avant le laveur et auraient consommé les jetons. Pas de GET
// ici : Next.js répond 405, et HEAD aussi.
//
// Les deux jetons de Supabase sont ceux de la nouvelle ET de l'ancienne adresse. Le projet exige les
// deux confirmations ; celle de l'ancienne boîte, le laveur ne l'a souvent plus. On les présente donc
// ensemble, côté serveur : la preuve de possession est l'accès à la NOUVELLE boîte, et le mot de passe
// a déjà été vérifié à la demande. Chaque jeton ne sert qu'une fois (Supabase).
//
// Après le changement, toutes les sessions du compte sont fermées (celle que verifyOtp vient d'ouvrir
// comprise) : l'ancienne adresse reste dans les sessions déjà ouvertes, et la personne qui avait la
// session ouverte au moment d'un détournement ne doit pas la garder. Le laveur se reconnecte avec sa
// nouvelle adresse. L'ancienne adresse est prévenue, sans lien.

const QUINZE_MIN_MS = 15 * 60 * 1000

/** 303 : le navigateur rejoue la redirection en GET (un 307 renverrait le formulaire à la page de résultat). */
function vers(request: NextRequest, resultat: 'ok' | 'invalide') {
  const cible = request.nextUrl.clone()
  cible.pathname = '/changer-email'
  cible.search = `?resultat=${resultat}`
  return NextResponse.redirect(cible, 303)
}

/** Second avis à l'ancienne adresse, sans lien. Supabase ne rend plus cette adresse une fois le
 *  changement appliqué : `POST /api/washer/email` l'a notée dans `app_metadata` (écriture réservée au
 *  serveur), elle est lue ici puis effacée. Rien d'ici ne doit empêcher le changement : un échec est
 *  journalisé. */
async function prevenirAncienneAdresse(user: { id: string; email?: string; app_metadata?: Record<string, unknown> }) {
  const ancienne = user.app_metadata?.[CLE_ANCIENNE_ADRESSE]
  if (typeof ancienne !== 'string' || !ancienne) {
    logger.warn('auth.changer_email.ancienne_adresse_inconnue', { userId: user.id })
    return
  }
  try {
    const alerte = await sendAlerteChangementEmail({ to: ancienne, adresseMasquee: masquerAdresse(user.email ?? ''), appliquee: true })
    if (alerte.error) logger.warn('auth.changer_email.alerte_ancienne_failed', { userId: user.id, erreur: alerte.error.name })
  } catch (e) {
    logger.warn('auth.changer_email.alerte_ancienne_failed', { userId: user.id, erreur: e instanceof Error ? e.name : 'inconnue' })
  }
  try {
    const { error } = await createAdminClient().auth.admin.updateUserById(user.id, { app_metadata: { [CLE_ANCIENNE_ADRESSE]: null } })
    if (error) logger.warn('auth.changer_email.nettoyage_failed', { userId: user.id, code: error.code ?? null })
  } catch (e) {
    logger.warn('auth.changer_email.nettoyage_failed', { userId: user.id, erreur: e instanceof Error ? e.name : 'inconnue' })
  }
}

export async function POST(request: NextRequest) {
  if (!isTrustedOrigin(request.headers.get('origin'))) {
    logger.warn('auth.changer_email.origine_refusee', {})
    return vers(request, 'invalide')
  }

  const formulaire = await request.formData().catch(() => null)
  const ancienne = formulaire?.get('a')
  const nouvelle = formulaire?.get('n')
  if (!jetonValide(ancienne) || !jetonValide(nouvelle)) return vers(request, 'invalide')

  cleanupRateLimit()
  if (!rateLimit(`changer-email-ip:${clientIp(request)}`, 30, QUINZE_MIN_MS).ok) {
    logger.warn('auth.changer_email.rate_limited', {})
    return vers(request, 'invalide')
  }

  const anonyme = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  )

  // Avec le « changement sécurisé » (réglage actuel), la 1re confirmation n'applique rien et la 2e
  // applique : la session n'apparaît qu'à ce moment-là. Sans ce réglage, la 1re applique déjà.
  for (const jeton of [nouvelle, ancienne]) {
    const { data, error } = await anonyme.auth.verifyOtp({ token_hash: jeton, type: 'email_change' })
    if (error) {
      // Cas courant et sans gravité (lien déjà utilisé, expiré, ou déjà ouvert une première fois).
      logger.warn('auth.changer_email.lien_invalide', { code: error.code ?? null })
      return vers(request, 'invalide')
    }
    if (data.session && data.user) {
      logger.info('auth.changer_email.adresse_changee', { userId: data.user.id })

      // Ferme TOUTES les sessions du compte, celle-ci comprise. Un échec laisserait des sessions
      // ouvertes sans que rien ne le dise : journalisé en erreur.
      const { error: erreurSession } = await anonyme.auth.signOut({ scope: 'global' })
      if (erreurSession) logger.error('auth.changer_email.deconnexion_failed', { userId: data.user.id, code: erreurSession.code ?? null })

      await prevenirAncienneAdresse(data.user)
      return vers(request, 'ok')
    }
  }

  // Les deux jetons acceptés, mais rien n'a été appliqué : Supabase attend autre chose que ce qu'on
  // sait lui donner. À signaler plutôt qu'à laisser passer pour un succès.
  logger.error('auth.changer_email.non_applique', {})
  return vers(request, 'invalide')
}
