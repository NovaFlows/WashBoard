import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { errorResponse } from '@/lib/apiError'
import { promosOuvertes } from '@/lib/plan'
import { CodePromoSaisieSchema } from '@/lib/codesPromoSchema'

// Codes promo du laveur (offre Pro) : création. La liste se lit dans la page Promos, l'arrêt d'un code dans
// `[id]`. Toujours filtré sur SON identifiant de laveur.

export async function POST(req: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })
  const { data: washer } = await supabase.from('washers').select('*').eq('user_id', user.id).maybeSingle()
  if (!washer) return NextResponse.json({ error: 'Profil introuvable' }, { status: 404 })
  if (!promosOuvertes(washer)) return NextResponse.json({ error: 'Les codes promo font partie de l’offre Pro.' }, { status: 403 })

  const corps = CodePromoSaisieSchema.safeParse(await req.json().catch(() => null))
  if (!corps.success) return NextResponse.json({ error: corps.error.issues[0]?.message ?? 'Demande invalide' }, { status: 400 })
  if (Date.parse(corps.data.fin) <= Date.now()) return NextResponse.json({ error: 'La date de fin doit être dans le futur.' }, { status: 400 })

  const admin = createAdminClient()
  const { data, error } = await admin.from('codes_promo').insert({
    washer_id: washer.id, code: corps.data.code, type_remise: corps.data.type_remise, valeur: corps.data.valeur,
    fin: corps.data.fin, service_ids: corps.data.service_ids?.length ? corps.data.service_ids : null, actif: true,
  }).select('id, code, type_remise, valeur, fin, actif').single()
  if (error) {
    // Un code est unique PAR laveur (index unique washer_id + code).
    if ((error as { code?: string }).code === '23505') return NextResponse.json({ error: 'Vous avez déjà un code avec ce nom.' }, { status: 409 })
    return errorResponse('codes_promo.creation', error, { washerId: washer.id })
  }
  return NextResponse.json({ ok: true, code: data })
}
