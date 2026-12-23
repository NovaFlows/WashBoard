import { NextRequest, NextResponse } from 'next/server'
import { errorResponse } from '@/lib/apiError'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { logger } from '@/lib/logger'
import { horaireAligne } from '@/lib/bookingWindow'
import { corpsJson, requeteInvalide } from '@/lib/corpsJson'
import { ReglagesCentreAutoSchema } from '@/lib/centreAutoSchema'
import { centresDeReglages } from '@/lib/centreAuto'

export async function POST(request: NextRequest) {
  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })

  const { data: washer, error: errWasher } = await supabase
    .from('washers').select('id').eq('user_id', user.id).single()

  if (errWasher) logger.error('availabilities.washer.read_failed', {}, errWasher)
  if (!washer) return NextResponse.json({ error: 'Profil introuvable' }, { status: 404 })

  const corps = await corpsJson(request)
  if (!corps) return requeteInvalide()
  const { day_of_week, start_time, end_time } = corps
  if (day_of_week === undefined || !start_time || !end_time) {
    return NextResponse.json({ error: 'Champs requis manquants' }, { status: 400 })
  }
  if (Number(day_of_week) < 0 || Number(day_of_week) > 6) {
    return NextResponse.json({ error: 'Jour invalide' }, { status: 400 })
  }
  if (String(start_time) >= String(end_time)) {
    return NextResponse.json({ error: "L'heure de fin doit être après l'heure de début" }, { status: 400 })
  }
  // Le formulaire pose déjà step="1800", mais un appel direct à cette route
  // (ou un navigateur qui ignore l'attribut) peut encore envoyer une minute
  // bâtarde — elle romprait silencieusement l'alignement sur le pas de 30 min
  // que suppose `generateSlots` côté réservation publique.
  if (!horaireAligne(String(start_time)) || !horaireAligne(String(end_time))) {
    return NextResponse.json({ error: 'Les horaires doivent être alignés sur 30 minutes' }, { status: 400 })
  }

  // Horaires propres à un centre auto : `centre_id` doit être l'identifiant d'un centre de CE
  // laveur. Sans lui, la plage est générale (comportement d'avant).
  let centreId: string | null = null
  if (corps.centre_id !== undefined && corps.centre_id !== null && corps.centre_id !== '') {
    const brut = String(corps.centre_id)
    const { data: fiche, error: errCentre } = await supabase
      .from('washers').select('centre_auto').eq('id', washer.id).maybeSingle()
    if (errCentre) return errorResponse('availabilities.post.centre', errCentre)
    const reglages = ReglagesCentreAutoSchema.safeParse(fiche?.centre_auto)
    const centres = reglages.success ? centresDeReglages(reglages.data) : []
    if (!centres.some(c => c.id === brut)) {
      return NextResponse.json({ error: 'Centre auto introuvable' }, { status: 400 })
    }
    centreId = brut
  }

  const { data, error } = await supabase
    .from('availabilities')
    .insert({
      washer_id: washer.id,
      day_of_week: Number(day_of_week),
      start_time,
      end_time,
      // Absent du corps tant que le laveur n'en règle pas : la colonne peut ne pas exister encore.
      ...(centreId ? { centre_id: centreId } : {}),
    })
    .select()
    .single()

  if (error) return errorResponse('availabilities.post.db', error)
  return NextResponse.json({ data })
}
