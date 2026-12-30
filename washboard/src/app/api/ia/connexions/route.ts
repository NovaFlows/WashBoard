import { cookies } from 'next/headers'
import { NextRequest, NextResponse } from 'next/server'
import { errorResponse } from '@/lib/apiError'
import { isTrustedOrigin } from '@/lib/appOrigin'
import { corpsJson } from '@/lib/corpsJson'
import { creerCode } from '@/lib/ia/connexions'
import { lireDemande, retourVers } from '@/lib/ia/regles'
import { iaOuverte, iaPermise, serviceOuvert } from '@/lib/ia/services'
import { COOKIE_ACCES_SUPPORT } from '@/lib/lienSupport'
import { logger } from '@/lib/logger'
import { requireWasher } from '@/lib/requireWasher'
import { createAdminClient } from '@/lib/supabase/admin'

// Le laveur a touché « Autoriser » ou « Refuser » sur /connecter-ia. Tout est revérifié ici : l'écran n'est pas une garantie.
export async function POST(req: NextRequest) {
  if (!isTrustedOrigin(req.headers.get('origin')) || !req.headers.get('content-type')?.includes('application/json')) {
    return NextResponse.json({ error: 'Requête refusée' }, { status: 403 })
  }
  const auth = await requireWasher()
  if (!auth.ok) return auth.response
  // L'équipe en dépannage sur un compte ne peut pas y relier un assistant à la place du laveur.
  if ((await cookies()).get(COOKIE_ACCES_SUPPORT)) return NextResponse.json({ error: 'Seul le laveur peut relier un assistant.' }, { status: 403 })

  const corps = await corpsJson(req)
  const parametres = Object.fromEntries(Object.entries((corps?.demande ?? {}) as Record<string, unknown>).filter(([, v]) => typeof v === 'string')) as Record<string, string>
  const lue = lireDemande(parametres)
  if (!lue.ok) return NextResponse.json({ error: 'Cette demande n’est plus valable. Recommencez depuis votre assistant.' }, { status: 400 })
  if (corps?.accepte !== true) return NextResponse.json({ vers: retourVers(lue.demande, { erreur: 'access_denied' }) })

  const { washerId } = auth.ctx
  const admin = createAdminClient()
  const { data: fiche, error } = await admin.from('washers').select('*').eq('id', washerId).maybeSingle()
  if (error || !fiche) return errorResponse('ia.fiche_illisible', error ?? new Error('Fiche absente'), { washerId })
  if (!iaOuverte(fiche.slug) || !serviceOuvert(lue.demande.service, fiche.slug)) return NextResponse.json({ error: 'Cette fonction n’est pas encore ouverte sur votre compte.' }, { status: 403 })
  if (!iaPermise(fiche)) return NextResponse.json({ error: 'Cette fonction commence à l’offre Starter.' }, { status: 403 })
  try {
    const code = await creerCode(admin, { washerId, userId: fiche.user_id, demande: lue.demande, peutModifier: corps?.peutModifier === true })
    logger.info('ia.autorisee', { washerId, service: lue.demande.service, peutModifier: corps?.peutModifier === true })
    return NextResponse.json({ vers: retourVers(lue.demande, { code }) })
  } catch (e) {
    return errorResponse('ia.autorisation_failed', e, { washerId })
  }
}
