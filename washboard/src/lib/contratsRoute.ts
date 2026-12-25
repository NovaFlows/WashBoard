import { NextResponse } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { requireWasher } from '@/lib/requireWasher'
import { createAdminClient } from '@/lib/supabase/admin'
import { contratsPermis, type LaveurContrat } from '@/lib/contratsServeur'

/** Laveur connecté dont l'offre ouvre les contrats, ou la réponse de refus à rendre telle quelle. */
export async function laveurDesContrats(): Promise<{ ok: true; admin: SupabaseClient; laveur: LaveurContrat } | { ok: false; response: NextResponse }> {
  const auth = await requireWasher()
  if (!auth.ok) return auth
  const admin = createAdminClient()
  const { data: laveur, error } = await admin.from('washers').select('*').eq('id', auth.ctx.washerId).maybeSingle()
  if (error) throw error
  if (!laveur || !contratsPermis(laveur)) return { ok: false, response: NextResponse.json({ error: 'Les contrats ne sont pas ouverts sur votre compte.' }, { status: 403 }) }
  return { ok: true, admin, laveur: laveur as LaveurContrat }
}
