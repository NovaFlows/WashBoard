import { NextResponse } from 'next/server'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { errorResponse } from '@/lib/apiError'
import { demandesAbandonneesActives, MODELE_RELANCE_MAX } from '@/lib/demandesAbandonnees'

// Le laveur écrit son propre message de relance pour ses prospects (« Clients › Prospects »). Seul le texte modifiable
// est stocké (`washers.prospect_message`) : la mention STOP est ajoutée à chaque envoi par `messageRelance`, elle ne
// peut donc pas être retirée. `null` ou texte vide = retour au message par défaut.

const Corps = z.object({ modele: z.string().max(MODELE_RELANCE_MAX).nullable() })

export async function PUT(req: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })
  const { data: washer } = await supabase.from('washers').select('*').eq('user_id', user.id).maybeSingle()
  if (!washer) return NextResponse.json({ error: 'Profil introuvable' }, { status: 404 })
  if (!demandesAbandonneesActives(washer)) {
    return NextResponse.json({ error: 'Les demandes non terminées font partie de l’offre Pro.' }, { status: 403 })
  }
  const corps = Corps.safeParse(await req.json().catch(() => null))
  if (!corps.success) return NextResponse.json({ error: `Message trop long (${MODELE_RELANCE_MAX} caractères au plus).` }, { status: 400 })

  const modele = corps.data.modele?.trim() || null
  const { error } = await createAdminClient().from('washers').update({ prospect_message: modele }).eq('id', washer.id)
  if (error) return errorResponse('demandes.message', error, { washerId: washer.id })
  return NextResponse.json({ ok: true })
}
