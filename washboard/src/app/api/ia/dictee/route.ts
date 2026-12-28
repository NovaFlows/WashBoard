import { NextRequest, NextResponse } from 'next/server'
import { errorResponse } from '@/lib/apiError'
import { requeteInvalide } from '@/lib/corpsJson'
import { fuseauDuLaveur } from '@/lib/fuseaux'
import { getLangue } from '@/lib/i18n/serveur'
import { MAX_OCTETS, coutDictee, formatAudio, formulaireDictee } from '@/lib/ia/dictee'
import { lireEquipe } from '@/lib/ia/equipeServeur'
import { iaPermise } from '@/lib/ia/services'
import { ajouterUsage, jourUsage, lireUsage, usagePourEcran } from '@/lib/ia/usage'
import { logger } from '@/lib/logger'
import { rateLimit } from '@/lib/rateLimit'
import { requireWasher } from '@/lib/requireWasher'
import { createAdminClient } from '@/lib/supabase/admin'

// Un message parlé à « Mon équipe » → son texte (règles : lib/ia/dictee.ts). Ni l'enregistrement ni le texte ne sont gardés ou journalisés ici.
export const maxDuration = 45
const ECHEC = 'Je n’ai pas réussi à écouter votre message. Réessayez.'

export async function POST(req: NextRequest) {
  const auth = await requireWasher()
  if (!auth.ok) return auth.response
  const { washerId } = auth.ctx
  const format = formatAudio(req.headers.get('content-type'))
  if (!format) return requeteInvalide()
  const tropLong = () => NextResponse.json({ error: 'Votre message est trop long. Parlez moins de deux minutes.' }, { status: 413 })
  if (Number(req.headers.get('content-length') ?? 0) > MAX_OCTETS) return tropLong()

  const admin = createAdminClient()
  const { data: washer, error } = await admin.from('washers').select('*').eq('id', washerId).maybeSingle()
  if (error || !washer) return errorResponse('ia.fiche_illisible', error ?? new Error('Fiche absente'), { washerId })
  if (!iaPermise(washer) || (washer.account_status && washer.account_status !== 'active')) {
    return NextResponse.json({ error: 'Cette fonction n’est pas encore ouverte sur votre compte.' }, { status: 403 })
  }
  const cle = process.env.OPENAI_API_KEY
  if (!cle) return NextResponse.json({ error: ECHEC }, { status: 503 })
  const debit = rateLimit(`dictee:${washerId}`, 200, 10 * 60_000)
  if (!debit.ok) {
    return NextResponse.json({ error: 'Vous avez envoyé beaucoup de messages. Réessayez dans quelques minutes.' }, { status: 429, headers: { 'Retry-After': String(debit.retryAfter) } })
  }
  const jour = jourUsage(Date.now(), fuseauDuLaveur(washer))
  const depense = await lireUsage(admin, washer, jour)
  const usage = usagePourEcran(depense, washer, jour)
  if (usage.pourcent >= 100) return NextResponse.json({ error: 'Votre équipe a atteint sa limite du jour. Elle revient demain.', usage }, { status: 429 })

  let avant = ''
  try { avant = decodeURIComponent(req.headers.get('x-avant') ?? '').slice(-200) } catch { /* en-tête abîmé : on s'en passe */ }
  const audio = await req.arrayBuffer()
  if (!audio.byteLength) return requeteInvalide()
  if (audio.byteLength > MAX_OCTETS) return tropLong()
  try {
    const [langue, equipe] = await Promise.all([getLangue(), lireEquipe(admin, washerId)])
    const r = await fetch('https://api.openai.com/v1/audio/transcriptions', {
      method: 'POST', headers: { Authorization: `Bearer ${cle}` }, body: formulaireDictee(audio, format, langue, equipe, avant), signal: AbortSignal.timeout(35_000),
    })
    if (!r.ok) {
      const code = ((await r.json().catch(() => null)) as { error?: { code?: string; type?: string } } | null)?.error
      logger.error('ia.dictee_refusee', { washerId, statut: r.status, code: code?.code ?? code?.type, format: format.type, octets: audio.byteLength })
      return NextResponse.json({ error: ECHEC }, { status: 502 })
    }
    const lu = await r.json() as { text?: unknown; usage?: { seconds?: unknown } }
    const cout = coutDictee(lu.usage?.seconds, audio.byteLength)
    const apres = usagePourEcran(await ajouterUsage(admin, washer, jour, cout), washer, jour)
    logger.info('ia.dictee', { washerId, cout, octets: audio.byteLength })
    return NextResponse.json({ texte: typeof lu.text === 'string' ? lu.text.trim() : '', usage: apres })
  } catch (e) {
    logger.error('ia.dictee_failed', { washerId }, e)
    return NextResponse.json({ error: ECHEC }, { status: 502 })
  }
}
