import { NextRequest, NextResponse } from 'next/server'
import { randomUUID } from 'crypto'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { logger } from '@/lib/logger'
import { isSupportMember } from '@/lib/supportAccess'
import { uuidValide } from '@/lib/uuid'
import { deriveSupportSubject } from '@/lib/supportSubject'
import { assistanceThreadUrl } from '@/lib/supportMapping'
import { notifierLaveur } from '@/lib/push'

// L'équipe ouvre elle-même une discussion avec un laveur, depuis sa fiche : un nouveau fil
// d'assistance dont le premier message est le nôtre, et une notification sur son téléphone
// qui l'ouvre. Sans appareil notifié, le laveur ne verrait rien avant sa prochaine visite :
// on refuse alors d'envoyer (le bouton de la fiche est grisé dans ce cas), plutôt que
// de laisser croire qu'il a été prévenu.

const MAX_MESSAGE_LENGTH = 8000

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })
  if (!isSupportMember(user.id, process.env.SUPPORT_ADMIN_USER_IDS)) {
    logger.warn('support.laveur-message.denied', { userId: user.id })
    return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })
  }

  const { id } = await params
  if (!uuidValide(id)) return NextResponse.json({ error: 'Laveur introuvable' }, { status: 404 })

  const corps = await request.json().catch(() => null)
  const text = typeof corps?.text === 'string' ? corps.text.trim() : ''
  if (!text) return NextResponse.json({ error: 'Le message ne peut pas être vide.' }, { status: 400 })
  if (text.length > MAX_MESSAGE_LENGTH) return NextResponse.json({ error: 'Message trop long.' }, { status: 400 })

  const admin = createAdminClient()

  const { data: laveur, error: errLaveur } = await admin.from('washers').select('id').eq('id', id).maybeSingle()
  if (errLaveur) {
    logger.error('support.laveur-message.washer_read_failed', { washerId: id }, errLaveur)
    return NextResponse.json({ error: 'Impossible de vérifier le laveur. Réessayez.' }, { status: 503 })
  }
  if (!laveur) return NextResponse.json({ error: 'Laveur introuvable' }, { status: 404 })

  const { count, error: errAppareils } = await admin
    .from('push_subscriptions').select('id', { count: 'exact', head: true }).eq('washer_id', id)
  if (errAppareils) {
    // Une lecture en échec n'est pas « aucun appareil » : on ne tranche pas à sa place.
    logger.error('support.laveur-message.devices_read_failed', { washerId: id }, errAppareils)
    return NextResponse.json({ error: 'Impossible de vérifier ses notifications. Réessayez.' }, { status: 503 })
  }
  if (!count) {
    return NextResponse.json({ error: 'Ce laveur n’a pas activé les notifications : il ne verrait pas le message.' }, { status: 409 })
  }

  const questionId = randomUUID()
  const maintenant = new Date().toISOString()
  const { error: errQuestion } = await admin.from('support_questions').insert({
    id: questionId,
    washer_id: id,
    subject: deriveSupportSubject(text),
    is_read_by_washer: false,
    is_read_by_team: true,
    last_read_by_team_at: maintenant,
  })
  if (errQuestion) {
    logger.error('support.laveur-message.question_failed', { washerId: id }, errQuestion)
    return NextResponse.json({ error: 'Impossible d’ouvrir la discussion. Réessayez.' }, { status: 503 })
  }

  const { error: errMessage } = await admin
    .from('support_messages')
    .insert({ question_id: questionId, author_type: 'team', created_by: user.id, body: text })
  if (errMessage) {
    logger.error('support.laveur-message.message_failed', { washerId: id, questionId }, errMessage)
    // Un fil sans message serait invisible : on le retire (même rattrapage que côté laveur).
    const { error: errNettoyage } = await admin.from('support_questions').delete().eq('id', questionId)
    if (errNettoyage) logger.error('support.laveur-message.cleanup_failed', { washerId: id, questionId }, errNettoyage)
    return NextResponse.json({ error: 'Impossible d’envoyer le message. Réessayez.' }, { status: 503 })
  }

  // Ne lève jamais : le message est déjà enregistré, il restera dans son assistance.
  await notifierLaveur(id, {
    title: 'Message de l’équipe WashBoard',
    body: text.length > 140 ? `${text.slice(0, 137)}…` : text,
    url: assistanceThreadUrl(questionId),
    tag: `support-question-${questionId}`,
  })

  logger.info('support.laveur-message.envoye', { washerId: id, questionId })
  return NextResponse.json({ questionId })
}
