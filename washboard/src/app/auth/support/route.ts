import { NextRequest } from 'next/server'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { logger } from '@/lib/logger'
import { signatureSupportValide } from '@/lib/lienSupport'

// Arrivée du lien d'accès support (fabriqué par `/api/support/access`). Le jeton est vérifié
// ici, côté serveur, et seulement s'il porte la signature du serveur : la session s'ouvre dans
// les cookies de cette réponse. Voir `lib/lienSupport.ts`.
export async function GET(request: NextRequest) {
  const jeton = request.nextUrl.searchParams.get('token_hash')
  const signature = request.nextUrl.searchParams.get('sig')
  if (!signatureSupportValide(jeton, signature)) {
    logger.warn('auth.support.lien_refuse', {})
    redirect('/login?lien=invalide')
  }

  const supabase = await createClient()
  const { error } = await supabase.auth.verifyOtp({ token_hash: jeton!, type: 'magiclink' })
  if (error) {
    logger.warn('auth.support.lien_invalide', { code: error.code ?? null })
    redirect('/login?lien=invalide')
  }
  redirect('/dashboard')
}
