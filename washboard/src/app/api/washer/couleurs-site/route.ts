import { NextRequest, NextResponse } from 'next/server'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { couleursSiteOuvertes } from '@/lib/plan'
import { logger } from '@/lib/logger'
import { couleursDuSite, normaliserAdresseSite, SiteIllisible } from '@/lib/lireSiteLaveur'

// « Lire les couleurs de mon site » : propose les couleurs du site du laveur (page par défaut aux couleurs du site, offre Pro). Rien n'est
// enregistré ici : le laveur voit l'aperçu, corrige, puis enregistre par PATCH /api/washer.
// Le site est ouvert dans un vrai navigateur (lib/lireSiteNavigateur.ts) : démarrage et chargement prennent souvent 10 à 20 secondes.
export const maxDuration = 60

export async function POST(request: NextRequest) {
  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })

  const { data: profil } = await supabase.from('washers')
    .select('plan, grandfathered, slug, subscription_status, trial_ends_at, subscription_ends_at, pro_offert_jusqu_au, created_at')
    .eq('user_id', user.id).single()
  if (!profil || !couleursSiteOuvertes(profil)) {
    return NextResponse.json({ error: 'Cette option est réservée à l’offre Pro.' }, { status: 403 })
  }

  const corps = await request.json().catch(() => ({})) as { url?: unknown }
  const adresse = typeof corps.url === 'string' ? normaliserAdresseSite(corps.url) : null
  if (!adresse) return NextResponse.json({ error: 'Adresse de site invalide.' }, { status: 400 })

  try {
    return NextResponse.json({ couleurs: await couleursDuSite(adresse) })
  } catch (e) {
    if (e instanceof SiteIllisible || (e instanceof Error && (e.name === 'TimeoutError' || e.name === 'TypeError'))) {
      return NextResponse.json({ error: 'Impossible de lire ce site. Vérifiez l’adresse, ou choisissez les couleurs à la main.' }, { status: 422 })
    }
    logger.error('washer.couleurs_site.lecture', { userId: user.id }, e)
    return NextResponse.json({ error: 'Impossible de lire ce site pour le moment.' }, { status: 502 })
  }
}
