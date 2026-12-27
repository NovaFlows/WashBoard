import { NextRequest, NextResponse } from 'next/server'
import { errorResponse } from '@/lib/apiError'
import { corpsJson, requeteInvalide } from '@/lib/corpsJson'
import { FICHES, equipeOuverte, prenomPris, prenomPropre } from '@/lib/ia/equipe'
import { lireEquipe, renommer } from '@/lib/ia/equipeServeur'
import { iaPermise } from '@/lib/ia/services'
import { migrationEnAttente } from '@/lib/migrationEnAttente'
import { requireWasher } from '@/lib/requireWasher'
import { createAdminClient } from '@/lib/supabase/admin'

// Le laveur change le prénom d'un collègue de « Mon équipe ».
export async function PATCH(req: NextRequest) {
  const auth = await requireWasher()
  if (!auth.ok) return auth.response
  const corps = await corpsJson(req)
  const agent = corps?.agent
  if (typeof agent !== 'string' || !Object.hasOwn(FICHES, agent)) return requeteInvalide()
  const prenom = prenomPropre(corps?.prenom)
  if (!prenom) return NextResponse.json({ error: 'Écrivez un prénom, avec des lettres seulement.' }, { status: 400 })

  const { washerId } = auth.ctx
  const admin = createAdminClient()
  const { data: fiche, error } = await admin.from('washers').select('*').eq('id', washerId).maybeSingle()
  if (error || !fiche) return errorResponse('ia.fiche_illisible', error ?? new Error('Fiche absente'), { washerId })
  if (!iaPermise(fiche) || !equipeOuverte(fiche.slug)) return NextResponse.json({ error: 'Cette fonction n’est pas encore ouverte sur votre compte.' }, { status: 403 })
  if (prenomPris(await lireEquipe(admin, washerId), agent, prenom)) return NextResponse.json({ error: 'Ce prénom est déjà pris dans votre équipe.' }, { status: 409 })
  try {
    await renommer(admin, washerId, agent, prenom)
    return NextResponse.json({ prenom })
  } catch (e) {
    if (migrationEnAttente(e)) return NextResponse.json({ error: 'Les prénoms ne peuvent pas encore être changés. Réessayez bientôt.' }, { status: 503 })
    return errorResponse('ia.prenom_failed', e, { washerId })
  }
}
