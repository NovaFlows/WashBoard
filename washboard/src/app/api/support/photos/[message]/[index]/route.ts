import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { isSupportMember } from '@/lib/supportAccess'
import { requireWasher } from '@/lib/requireWasher'
import { lienPhoto } from '@/lib/photosSupportServeur'
import { uuidValide } from '@/lib/uuid'
import { logger } from '@/lib/logger'

// Une photo d'une conversation d'assistance : visible par le laveur du fil et par l'équipe, personne d'autre. L'adresse
// est stable et sans secret ; le droit est vérifié à chaque ouverture, puis on renvoie vers un lien d'une minute.
const introuvable = () => NextResponse.json({ error: 'Photo introuvable.' }, { status: 404 })

export async function GET(_req: NextRequest, { params }: { params: Promise<{ message: string; index: string }> }) {
  const { message, index } = await params
  if (!uuidValide(message) || !/^[0-9]$/.test(index)) return introuvable()

  const { data: { user } } = await (await createClient()).auth.getUser()
  if (!user) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })

  let washerId: string | null = null
  if (!isSupportMember(user.id, process.env.SUPPORT_ADMIN_USER_IDS)) {
    const garde = await requireWasher()
    if (!garde.ok) return garde.response
    washerId = garde.ctx.washerId
  }

  const admin = createAdminClient()
  const { data, error } = await admin.from('support_messages').select('photos, support_questions(washer_id)').eq('id', message).maybeSingle()
  if (error) {
    logger.error('support.photos.read_failed', { messageId: message }, error)
    return NextResponse.json({ error: 'Impossible d’ouvrir la photo. Réessayez.' }, { status: 503 })
  }
  const fil = (Array.isArray(data?.support_questions) ? data.support_questions[0] : data?.support_questions) as { washer_id: string } | null | undefined
  if (!fil || (washerId !== null && fil.washer_id !== washerId)) return introuvable()

  const lien = await lienPhoto(admin, fil.washer_id, (data?.photos as string[] | null)?.[Number(index)])
  if (!lien) return introuvable()
  return NextResponse.redirect(lien, { status: 302, headers: { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' } })
}
