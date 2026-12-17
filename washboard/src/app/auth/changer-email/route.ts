import { NextRequest } from 'next/server'
import { redirect } from 'next/navigation'
import { createClient } from '@supabase/supabase-js'
import { logger } from '@/lib/logger'
import { jetonValide } from '@/lib/changerEmail'
import { rateLimit, cleanupRateLimit, clientIp } from '@/lib/rateLimit'

// Arrivée du lien de changement d'adresse e-mail (envoyé par `POST /api/washer/email`).
//
// Le lien porte les deux jetons de Supabase : `n` (nouvelle adresse) et `a` (ancienne). Le projet
// exige les deux confirmations ; la seconde est celle de l'ancienne boîte, que le laveur n'a plus
// forcément. On les présente donc ensemble, ici, côté serveur : la preuve de possession est le clic
// depuis la NOUVELLE boîte, et le mot de passe a déjà été vérifié à la demande. Chaque jeton ne sert
// qu'une fois (Supabase) : rouvrir le lien, ou une nouvelle demande, rend l'ancien lien invalide.
//
// Aucune session n'est ouverte : le client est jetable. Le laveur arrive sur une page de résultat
// d'où il se connecte (ou retrouve son tableau de bord s'il l'est déjà).

const QUINZE_MIN_MS = 15 * 60 * 1000

export async function GET(request: NextRequest) {
  const ancienne = request.nextUrl.searchParams.get('a')
  const nouvelle = request.nextUrl.searchParams.get('n')
  if (!jetonValide(ancienne) || !jetonValide(nouvelle)) redirect('/changer-email?resultat=invalide')

  cleanupRateLimit()
  if (!rateLimit(`changer-email-ip:${clientIp(request)}`, 30, QUINZE_MIN_MS).ok) {
    logger.warn('auth.changer_email.rate_limited', {})
    redirect('/changer-email?resultat=invalide')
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
      // Cas courant et sans gravité (lien déjà utilisé, expiré, ou ouvert par l'antivirus de la messagerie).
      logger.warn('auth.changer_email.lien_invalide', { code: error.code ?? null })
      redirect('/changer-email?resultat=invalide')
    }
    if (data.session && data.user) {
      logger.info('auth.changer_email.adresse_changee', { userId: data.user.id })
      redirect('/changer-email?resultat=ok')
    }
  }

  // Les deux jetons acceptés, mais rien n'a été appliqué : Supabase attend autre chose que ce qu'on
  // sait lui donner. À signaler plutôt qu'à laisser passer pour un succès.
  logger.error('auth.changer_email.non_applique', {})
  redirect('/changer-email?resultat=invalide')
}

// Un contrôle de lien par la messagerie ou un antivirus commence parfois par HEAD ; sans cette
// réponse, Next.js l'exécuterait comme un GET et userait les jetons avant le laveur.
export function HEAD() {
  return new Response(null, { status: 200 })
}
