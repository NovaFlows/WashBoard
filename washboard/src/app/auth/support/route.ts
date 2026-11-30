import { NextRequest } from 'next/server'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { logger } from '@/lib/logger'
import { COOKIE_ACCES_SUPPORT, signatureSupportValide, valeurCookieAcces } from '@/lib/lienSupport'

// Arrivée du lien d'accès support (fabriqué par `/api/support/access`). Le jeton est vérifié
// ici, côté serveur, et seulement s'il porte la signature du serveur : la session s'ouvre dans
// les cookies de cette réponse. La fin de l'accès part dans un cookie : passé cette heure, la
// session est fermée. Voir `lib/lienSupport.ts`.
export async function GET(request: NextRequest) {
  const jeton = request.nextUrl.searchParams.get('token_hash')
  const fin = request.nextUrl.searchParams.get('fin')
  const signature = request.nextUrl.searchParams.get('sig')
  const cookieFin = fin ? valeurCookieAcces(fin) : null
  if (!signatureSupportValide(jeton, fin, signature) || !cookieFin || Date.now() >= new Date(fin!).getTime()) {
    logger.warn('auth.support.lien_refuse', {})
    redirect('/login?lien=invalide')
  }

  const supabase = await createClient()
  const { error } = await supabase.auth.verifyOtp({ token_hash: jeton!, type: 'magiclink' })
  if (error) {
    logger.warn('auth.support.lien_invalide', { code: error.code ?? null })
    redirect('/login?lien=invalide')
  }
  ;(await cookies()).set(COOKIE_ACCES_SUPPORT, cookieFin, {
    httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: 7 * 24 * 60 * 60,
  })
  redirect('/dashboard')
}
