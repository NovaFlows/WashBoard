import { NextResponse, type NextRequest } from 'next/server'
import { randomBytes } from 'crypto'
import { createClient } from '@/lib/supabase/server'
import { getGoogleAuthUrl } from '@/lib/google-calendar'
import { logger } from '@/lib/logger'
import { etatConnexionGoogle, etatConnexionGoogleEmploye, STATE_COOKIE } from '@/lib/googleAgendaRetour'
import { createAdminClient } from '@/lib/supabase/admin'
import { membreDuUtilisateur } from '@/lib/membres'

// Départ de la connexion Google Agenda.
//
// Le paramètre `state` valait auparavant l'identifiant du laveur : une valeur
// stable, devinable, et jamais recomparée au retour. Quelqu'un pouvait donc
// faire autoriser SON compte Google en passant l'identifiant d'un laveur, et
// voir son propre jeton écrit sur le compte de la victime — recevant ensuite
// tous les rendez-vous de celle-ci dans son agenda, avec le nom, le téléphone
// et l'adresse de ses clients. Signalé par un audit externe le 2026-09-05.
//
// Le `state` est désormais un jeton aléatoire, déposé en cookie inaccessible au
// JavaScript (`STATE_COOKIE`, dans `lib/googleAgendaRetour.ts`), et vérifié au retour.

// `?retour=agenda` : la connexion part de l'Agenda de la PWA et doit y revenir (voir
// `lib/googleAgendaRetour.ts`). Sans ce paramètre, comportement historique du site.
export async function GET(request: NextRequest) {
  const versAgenda = request.nextUrl.searchParams.get('retour') === 'agenda'
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.redirect(new URL('/login', process.env.NEXT_PUBLIC_APP_URL))

  const { data: washer, error: errWasher } = await supabase
    .from('washers').select('id').eq('user_id', user.id).single()

  if (errWasher && errWasher.code !== 'PGRST116') logger.error('auth.google-calendar.washer.read_failed', {}, errWasher)

  // Pas de fiche laveur : seul un EMPLOYÉ actif peut relier SON agenda Google (état marqué « .employe »).
  let versEmploye = false
  if (!washer) {
    const membre = await membreDuUtilisateur(createAdminClient(), user.id)
    if (!membre || !membre.active) return NextResponse.redirect(new URL('/login', process.env.NEXT_PUBLIC_APP_URL))
    versEmploye = true
  }

  const jeton = randomBytes(32).toString('hex')
  const state = versEmploye ? etatConnexionGoogleEmploye(jeton) : etatConnexionGoogle(jeton, versAgenda)
  const response = NextResponse.redirect(getGoogleAuthUrl(state))

  response.cookies.set(STATE_COOKIE, state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',   // 'strict' casserait le retour depuis Google
    path: '/',
    // Le temps d'accorder l'autorisation, pas davantage : un jeton qui traîne
    // est un jeton réutilisable.
    maxAge: 10 * 60,
  })

  return response
}
