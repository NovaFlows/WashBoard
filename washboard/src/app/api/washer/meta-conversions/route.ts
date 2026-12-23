import { NextRequest, NextResponse } from 'next/server'
import { errorResponse } from '@/lib/apiError'
import { corpsJson, requeteInvalide } from '@/lib/corpsJson'
import { pixelIdValide } from '@/lib/consentement'
import { TABLE_CLES, cleConversionsValide, verifierCle } from '@/lib/metaConversions'
import { migrationEnAttente } from '@/lib/migrationEnAttente'
import { rateLimit } from '@/lib/rateLimit'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'

// Clé de l'API Conversions du laveur connecté. Elle s'écrit et s'efface, mais ne se relit jamais : aucune réponse ne la contient.

async function laveurConnecte() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  const { data } = await supabase.from('washers').select('id, meta_pixel_id').eq('user_id', user.id).maybeSingle()
  return data as { id: string; meta_pixel_id: string | null } | null
}

export async function PUT(request: NextRequest) {
  const laveur = await laveurConnecte()
  if (!laveur) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })
  if (!rateLimit(`meta-conversions:${laveur.id}`, 10, 10 * 60_000).ok) {
    return NextResponse.json({ error: 'Trop d’essais. Réessayez dans quelques minutes.' }, { status: 429 })
  }
  const corps = await corpsJson(request)
  if (!corps) return requeteInvalide()
  const cle = typeof corps.cle === 'string' ? corps.cle.replace(/\s/g, '') : ''
  if (!cleConversionsValide(cle)) {
    return NextResponse.json({ error: 'Cette clé n’est pas complète. Copiez-la en entier depuis Meta.' }, { status: 400 })
  }
  const pixel = laveur.meta_pixel_id
  if (!pixelIdValide(pixel)) return NextResponse.json({ error: 'Enregistrez d’abord l’identifiant de votre pixel.' }, { status: 400 })

  const verdict = await verifierCle(pixel!, cle)
  if (verdict === 'refusee') {
    return NextResponse.json({ error: 'Meta refuse cette clé. Vérifiez qu’elle vient bien de ce pixel, ou créez-en une nouvelle.' }, { status: 400 })
  }
  if (verdict === 'indisponible') {
    return NextResponse.json({ error: 'Meta ne répond pas pour le moment. Réessayez dans quelques minutes.' }, { status: 503 })
  }

  const { error } = await createAdminClient().from(TABLE_CLES)
    .upsert({ washer_id: laveur.id, jeton: cle, etat: 'ok', maj_le: new Date().toISOString() }, { onConflict: 'washer_id' })
  if (error) {
    if (migrationEnAttente(error)) return NextResponse.json({ error: 'Cette option n’est pas encore activée sur WashBoard. Réessayez plus tard.' }, { status: 503 })
    // Le code seul : un message de la base peut citer la ligne refusée, donc la clé.
    return errorResponse('meta.conversions.put', new Error('Écriture refusée'), { washerId: laveur.id, codeBase: error.code })
  }
  return NextResponse.json({ etat: 'ok' })
}

export async function DELETE() {
  const laveur = await laveurConnecte()
  if (!laveur) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })
  const { error } = await createAdminClient().from(TABLE_CLES).delete().eq('washer_id', laveur.id)
  if (error && !migrationEnAttente(error)) return errorResponse('meta.conversions.delete', error, { washerId: laveur.id })
  return NextResponse.json({ etat: null })
}
