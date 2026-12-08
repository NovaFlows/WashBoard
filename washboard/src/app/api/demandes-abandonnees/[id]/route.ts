import { NextResponse } from 'next/server'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { errorResponse } from '@/lib/apiError'
import { demandesAbandonneesActives } from '@/lib/demandesAbandonnees'

// Le laveur traite une demande non terminée : « contactée » (déjà rappelée) ou « ne plus relancer » (ignorée, et le
// même contact ne reviendra plus), ou la supprime. Toujours filtré sur SON identifiant de laveur.

const Corps = z.object({ statut: z.enum(['contactee', 'ignoree', 'en_cours']) })

async function laveurConnecte() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { erreur: NextResponse.json({ error: 'Non autorisé' }, { status: 401 }) }
  const { data: washer } = await supabase.from('washers').select('*').eq('user_id', user.id).maybeSingle()
  if (!washer) return { erreur: NextResponse.json({ error: 'Profil introuvable' }, { status: 404 }) }
  if (!demandesAbandonneesActives(washer)) {
    return { erreur: NextResponse.json({ error: 'Les demandes non terminées font partie de l’offre Pro.' }, { status: 403 }) }
  }
  return { washerId: washer.id as string }
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Demande invalide' }, { status: 400 })
  const garde = await laveurConnecte()
  if (garde.erreur) return garde.erreur
  const corps = Corps.safeParse(await req.json().catch(() => null))
  if (!corps.success) return NextResponse.json({ error: 'Demande invalide' }, { status: 400 })

  const { error, data } = await createAdminClient()
    .from('demandes_abandonnees').update({ statut: corps.data.statut })
    .eq('id', id).eq('washer_id', garde.washerId).select('id')
  if (error) return errorResponse('demandes.maj', error, { washerId: garde.washerId })
  if (!data || data.length === 0) return NextResponse.json({ error: 'Demande introuvable' }, { status: 404 })
  return NextResponse.json({ ok: true })
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Demande invalide' }, { status: 400 })
  const garde = await laveurConnecte()
  if (garde.erreur) return garde.erreur
  const { error } = await createAdminClient()
    .from('demandes_abandonnees').delete().eq('id', id).eq('washer_id', garde.washerId)
  if (error) return errorResponse('demandes.suppression', error, { washerId: garde.washerId })
  return NextResponse.json({ ok: true })
}
