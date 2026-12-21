import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { chargerAgenda } from '@/lib/agendaDonnees'
import { errorResponse } from '@/lib/apiError'
import { logger } from '@/lib/logger'

// Données de l'écran « Agenda » du laveur connecté (lib/agendaDonnees.ts). Jamais mises en cache par le navigateur ni
// par Vercel : c'est l'écran qui décide de ce qu'il garde en mémoire (AgendaClient), et un agenda périmé est pire
// qu'un agenda un peu lent.
export const dynamic = 'force-dynamic'

export async function GET() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })

  const { data: washer, error } = await supabase.from('washers').select('*').eq('user_id', user.id).maybeSingle()
  if (error) return errorResponse('agenda.washer_read_failed', error)
  if (!washer) {
    logger.warn('agenda.washer_missing', { userId: user.id })
    return NextResponse.json({ error: 'Profil introuvable' }, { status: 404 })
  }

  try {
    const donnees = await chargerAgenda(supabase, createAdminClient(), washer)
    return NextResponse.json(donnees, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (e) {
    return errorResponse('agenda.chargement_failed', e, { washerId: washer.id })
  }
}
