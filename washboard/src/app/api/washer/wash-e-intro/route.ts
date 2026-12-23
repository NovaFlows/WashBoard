import { NextRequest, NextResponse } from 'next/server'
import { errorResponse } from '@/lib/apiError'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { marquerUneFois } from '@/lib/marquerUneFois'
import { estAppareil } from '@/lib/visiteGuidee'
import { COLONNE_INTRO_WASH_E } from '@/lib/washE/ouverture'

// La présentation de Wash-E a-t-elle déjà été vue, sur ce type d'écran (`?appareil=mobile|ordinateur`) ? Retenu sur le compte : le site et l'appli installée
// d'un même téléphone ne la montrent pas deux fois. Tant que le SQL n'a pas tourné (colonne absente), GET répond `vue: null` et l'écran retombe sur la mémoire
// du navigateur : la présentation ne disparaît pas, elle n'est juste pas partagée entre navigateur et appli.
function appareilDe(request: NextRequest) {
  const appareil = request.nextUrl.searchParams.get('appareil')
  return estAppareil(appareil) ? appareil : null
}

export async function GET(request: NextRequest) {
  const appareil = appareilDe(request)
  if (!appareil) return NextResponse.json({ error: 'Appareil inconnu' }, { status: 400 })

  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })

  const colonne = COLONNE_INTRO_WASH_E[appareil]
  const { data, error } = await supabase.from('washers').select(colonne).eq('user_id', user.id).maybeSingle()
  if (error || !data) return NextResponse.json({ vue: null })
  return NextResponse.json({ vue: !!(data as unknown as Record<string, unknown>)[colonne] })
}

export async function POST(request: NextRequest) {
  const appareil = appareilDe(request)
  if (!appareil) return NextResponse.json({ error: 'Appareil inconnu' }, { status: 400 })

  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })

  const r = await marquerUneFois(supabase, user.id, COLONNE_INTRO_WASH_E[appareil])
  if (r.ok) return NextResponse.json({ success: true })
  return errorResponse(r.cause === 'ecriture' ? 'washer.wash_e_intro.db' : 'washer.wash_e_intro.non_enregistre', r.erreur, { userId: user.id, appareil })
}
