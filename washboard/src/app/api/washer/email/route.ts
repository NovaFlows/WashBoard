import { NextRequest, NextResponse } from 'next/server'
import { createClient as createClientSupabase } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { logger } from '@/lib/logger'
import { isTrustedOrigin, trustedOrigin } from '@/lib/appOrigin'
import { rateLimit, cleanupRateLimit, clientIp } from '@/lib/rateLimit'
import { estIdentifiantEmploye } from '@/lib/membres'
import { CLE_ANCIENNE_ADRESSE, jetonDuLien, lienChangementEmail, masquerAdresse, verifierNouvelleAdresse } from '@/lib/changerEmail'
import { sendAlerteChangementEmail, sendChangementEmail } from '@/lib/email'

// Changement d'adresse e-mail d'un laveur connecté : { email, motDePasse }.
//
// Pourquoi une route : appelé depuis le navigateur, `supabase.auth.updateUser({ email })` demande à
// Supabase d'envoyer lui-même le message, et son envoi d'e-mails ne fonctionne pas sur ce projet
// (« Error sending email change email », constaté le 2026-12-17). Comme « mot de passe oublié »,
// on fabrique le lien avec l'API d'administration et on l'envoie avec Resend, au gabarit WashBoard.
//
// Le projet impose le « changement d'e-mail sécurisé » de Supabase : l'adresse ne change qu'après
// confirmation depuis la nouvelle boîte ET depuis l'ancienne. Or le laveur n'a souvent plus accès à
// l'ancienne (c'est la raison du changement). On génère donc les deux jetons et on les met dans le
// seul lien envoyé à la NOUVELLE boîte ; `app/auth/changer-email` les présente ensemble à Supabase
// quand ce lien est ouvert. La preuve qui remplace l'ancienne boîte : le mot de passe actuel, vérifié
// ici côté serveur, et le clic depuis la nouvelle boîte. Faute de confirmation de l'ancienne boîte,
// elle reçoit un avertissement sans lien (avis cyber, 2026-12-17) : un détournement reste visible.
//
// Aucune adresse e-mail ni jeton dans les journaux.

const HEURE_MS = 60 * 60 * 1000
const ECHEC_ENVOI = 'L’envoi a échoué. Réessayez dans quelques instants.'

/** Le mot de passe est-il le bon ? Client jetable : aucune session ne doit en sortir.
 *  Même contrôle que `api/washer/telephone`. */
async function motDePasseJuste(email: string, motDePasse: string): Promise<boolean> {
  const anonyme = createClientSupabase(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  )
  const { data, error } = await anonyme.auth.signInWithPassword({ email, password: motDePasse })
  if (data?.session) {
    // Portée « local » : le défaut fermerait aussi les sessions ouvertes sur les autres appareils.
    await anonyme.auth.signOut({ scope: 'local' }).catch(() => undefined)
  }
  return !error
}

export async function POST(req: NextRequest) {
  if (!isTrustedOrigin(req.headers.get('origin')) || !req.headers.get('content-type')?.includes('application/json')) {
    return NextResponse.json({ error: 'Requête refusée' }, { status: 403 })
  }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })

  // Un employé se connecte avec un identifiant technique dont le domaine ne reçoit aucun courrier :
  // c'est son responsable qui gère ses identifiants.
  if (!user.email || estIdentifiantEmploye(user.email)) {
    return NextResponse.json({ error: 'Ce compte est un compte laveur : demandez à votre responsable de modifier votre identifiant.' }, { status: 403 })
  }

  const corps = await req.json().catch(() => null) as { email?: unknown; motDePasse?: unknown } | null

  // Chaque appel peut envoyer un vrai message depuis noreply@washboard.fr à une adresse choisie par
  // l'appelant, et chaque essai de mot de passe est une tentative de plus : un plafond par appelant,
  // un par compte, et un par adresse visée (une boîte ciblée depuis plusieurs comptes).
  cleanupRateLimit()
  const ip = clientIp(req)
  if (!rateLimit(`email-ip:${ip}`, 20, HEURE_MS).ok || !rateLimit(`email-user:${user.id}`, 5, HEURE_MS).ok) {
    logger.warn('washer.email.rate_limited', { userId: user.id })
    return NextResponse.json({ error: 'Trop de tentatives. Réessayez dans une heure.' }, { status: 429 })
  }

  const nouvelle = verifierNouvelleAdresse(corps?.email, user.email)
  if ('erreur' in nouvelle) return NextResponse.json({ error: nouvelle.erreur }, { status: 400 })

  const motDePasse = typeof corps?.motDePasse === 'string' ? corps.motDePasse : ''
  if (!motDePasse || !await motDePasseJuste(user.email, motDePasse)) {
    logger.warn('washer.email.mot_de_passe_incorrect', { userId: user.id })
    return NextResponse.json({ error: 'Mot de passe actuel incorrect.' }, { status: 400 })
  }

  // Après le mot de passe : sinon n'importe quel compte pourrait épuiser ce plafond pour une boîte
  // qu'un laveur veut légitimement utiliser.
  if (!rateLimit(`email-cible:${nouvelle.adresse}`, 3, HEURE_MS).ok) {
    logger.warn('washer.email.rate_limited_cible', { userId: user.id })
    return NextResponse.json({ error: 'Trop de tentatives. Réessayez dans une heure.' }, { status: 429 })
  }

  const admin = createAdminClient()

  // « nouvelle » d'abord : c'est elle qui refuse une adresse déjà portée par un autre compte.
  const versNouvelle = await admin.auth.admin.generateLink({ type: 'email_change_new', email: user.email, newEmail: nouvelle.adresse })
  if (versNouvelle.error) {
    if (versNouvelle.error.code === 'email_exists') {
      logger.info('washer.email.deja_utilisee', { userId: user.id })
      return NextResponse.json({ error: 'Cette adresse e-mail est déjà associée à un compte.' }, { status: 409 })
    }
    logger.error('washer.email.generate_link_failed', { userId: user.id, etape: 'nouvelle', code: versNouvelle.error.code ?? null, status: versNouvelle.error.status ?? null })
    return NextResponse.json({ error: ECHEC_ENVOI }, { status: 502 })
  }
  const versAncienne = await admin.auth.admin.generateLink({ type: 'email_change_current', email: user.email, newEmail: nouvelle.adresse })
  if (versAncienne.error) {
    logger.error('washer.email.generate_link_failed', { userId: user.id, etape: 'ancienne', code: versAncienne.error.code ?? null, status: versAncienne.error.status ?? null })
    return NextResponse.json({ error: ECHEC_ENVOI }, { status: 502 })
  }

  const jetonNouvelle = jetonDuLien(versNouvelle.data?.properties?.action_link)
  const jetonAncienne = jetonDuLien(versAncienne.data?.properties?.action_link)
  if (!jetonNouvelle || !jetonAncienne) {
    logger.error('washer.email.jeton_illisible', { userId: user.id })
    return NextResponse.json({ error: ECHEC_ENVOI }, { status: 502 })
  }

  const origine = trustedOrigin(req.headers.get('origin'))
  try {
    const envoi = await sendChangementEmail({
      to: nouvelle.adresse,
      lien: lienChangementEmail(origine, jetonAncienne, jetonNouvelle),
      appUrl: origine,
    })
    if (envoi.error) {
      // Le nom de l'erreur seulement : son texte peut citer le destinataire.
      logger.error('washer.email.envoi_failed', { userId: user.id, erreur: envoi.error.name })
      return NextResponse.json({ error: ECHEC_ENVOI }, { status: 502 })
    }
  } catch (e) {
    logger.error('washer.email.envoi_failed', { userId: user.id, erreur: e instanceof Error ? e.name : 'inconnue' })
    return NextResponse.json({ error: ECHEC_ENVOI }, { status: 502 })
  }

  logger.info('washer.email.lien_envoye', { userId: user.id })

  // Note l'adresse d'avant pour le second avis, envoyé quand le changement sera appliqué (Supabase ne
  // la rend plus à ce moment-là). Écriture réservée au serveur ; un échec prive seulement de ce
  // second avis, il est journalisé.
  try {
    const { error } = await admin.auth.admin.updateUserById(user.id, { app_metadata: { [CLE_ANCIENNE_ADRESSE]: user.email } })
    if (error) logger.warn('washer.email.adresse_avant_non_notee', { userId: user.id, code: error.code ?? null })
  } catch (e) {
    logger.warn('washer.email.adresse_avant_non_notee', { userId: user.id, erreur: e instanceof Error ? e.name : 'inconnue' })
  }

  // L'ancienne boîte n'a plus à confirmer : on la prévient, sans lien. Un échec ici ne bloque pas le
  // changement (l'ancienne boîte peut ne plus exister) mais reste visible dans les journaux.
  try {
    const alerte = await sendAlerteChangementEmail({ to: user.email, adresseMasquee: masquerAdresse(nouvelle.adresse), appUrl: origine })
    if (alerte.error) logger.warn('washer.email.alerte_ancienne_failed', { userId: user.id, erreur: alerte.error.name })
  } catch (e) {
    logger.warn('washer.email.alerte_ancienne_failed', { userId: user.id, erreur: e instanceof Error ? e.name : 'inconnue' })
  }
  return NextResponse.json({ success: true })
}
