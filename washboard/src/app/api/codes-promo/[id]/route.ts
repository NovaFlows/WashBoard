import { NextResponse } from 'next/server'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { errorResponse } from '@/lib/apiError'

// Arrêter (ou remettre en route) un code promo. Un code n'est jamais supprimé : les réservations déjà prises avec lui
// gardent leur référence. Toujours filtré sur SON identifiant de laveur.

const Corps = z.object({ actif: z.boolean() })

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Code invalide' }, { status: 400 })
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })
  const { data: washer } = await supabase.from('washers').select('id').eq('user_id', user.id).maybeSingle()
  if (!washer) return NextResponse.json({ error: 'Profil introuvable' }, { status: 404 })
  const corps = Corps.safeParse(await req.json().catch(() => null))
  if (!corps.success) return NextResponse.json({ error: 'Demande invalide' }, { status: 400 })

  const { data, error } = await createAdminClient().from('codes_promo').update({ actif: corps.data.actif }).eq('id', id).eq('washer_id', washer.id).select('id')
  if (error) return errorResponse('codes_promo.maj', error, { washerId: washer.id })
  if (!data || data.length === 0) return NextResponse.json({ error: 'Code introuvable' }, { status: 404 })
  return NextResponse.json({ ok: true })
}
