import { cookies } from 'next/headers'
import { NextRequest, NextResponse } from 'next/server'
import { errorResponse } from '@/lib/apiError'
import { corpsJson, requeteInvalide } from '@/lib/corpsJson'
import { agentConnu, effacerDiscussion, garderMessages, lireDiscussions, lireMessages } from '@/lib/ia/discussionsServeur'
import { iaPermise } from '@/lib/ia/services'
import { COOKIE_ACCES_SUPPORT } from '@/lib/lienSupport'
import { migrationEnAttente } from '@/lib/migrationEnAttente'
import { rateLimit } from '@/lib/rateLimit'
import { requireWasher } from '@/lib/requireWasher'
import { createAdminClient } from '@/lib/supabase/admin'

// Les discussions de « Mon équipe » du laveur connecté : les relire, en garder la suite, en effacer une.

async function acces() {
  const auth = await requireWasher()
  if (!auth.ok) return { refus: auth.response }
  // L'équipe WashBoard en dépannage sur un compte ne lit pas les discussions du laveur.
  if ((await cookies()).get(COOKIE_ACCES_SUPPORT)) return { refus: NextResponse.json({ error: 'Discussions réservées au laveur.' }, { status: 403 }) }
  const { washerId } = auth.ctx
  const admin = createAdminClient()
  const { data: fiche, error } = await admin.from('washers').select('*').eq('id', washerId).maybeSingle()
  if (error || !fiche) return { refus: errorResponse('ia.fiche_illisible', error ?? new Error('Fiche absente'), { washerId }) }
  if (!iaPermise(fiche)) return { refus: NextResponse.json({ error: 'Cette fonction n’est pas encore ouverte sur votre compte.' }, { status: 403 }) }
  return { admin, washerId }
}
const pasEncore = () => NextResponse.json({ error: 'Pas encore disponible.' }, { status: 503 })

export async function GET() {
  const a = await acces()
  if (a.refus) return a.refus
  const fils = await lireDiscussions(a.admin, a.washerId)
  return fils ? NextResponse.json({ fils }, { headers: { 'Cache-Control': 'private, no-store' } }) : pasEncore()
}

export async function POST(req: NextRequest) {
  const a = await acces()
  if (a.refus) return a.refus
  const corps = await corpsJson(req)
  const messages = lireMessages(corps?.messages)
  if (!agentConnu(corps?.agent) || !messages) return requeteInvalide()
  const debit = rateLimit(`discussions:${a.washerId}`, 200, 10 * 60_000)
  if (!debit.ok) return NextResponse.json({ error: 'Trop de messages.' }, { status: 429, headers: { 'Retry-After': String(debit.retryAfter) } })
  try {
    await garderMessages(a.admin, a.washerId, corps.agent, messages)
    return NextResponse.json({ ok: true })
  } catch (e) { return migrationEnAttente(e) ? pasEncore() : errorResponse('ia.discussion_non_gardee', e, { washerId: a.washerId }) }
}

export async function DELETE(req: NextRequest) {
  const a = await acces()
  if (a.refus) return a.refus
  const corps = await corpsJson(req)
  if (!agentConnu(corps?.agent)) return requeteInvalide()
  try {
    await effacerDiscussion(a.admin, a.washerId, corps.agent)
    return NextResponse.json({ ok: true })
  } catch (e) { return errorResponse('ia.discussion_non_effacee', e, { washerId: a.washerId }) }
}
