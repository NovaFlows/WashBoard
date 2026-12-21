import { NextRequest, NextResponse } from 'next/server'
import { washerConnecte } from '@/lib/washerConnecte'
import { errorResponse } from '@/lib/apiError'
import { logger } from '@/lib/logger'
import { uuidValide } from '@/lib/uuid'
import { introuvable } from '@/lib/corpsJson'

/** Coche ou décoche une tâche — `faite_le` porte QUAND, pas un simple booléen, pour rester
 *  cohérent avec `paye_le` (documents) et `masque_le` (clients) : cette forme sert déjà deux
 *  fois ailleurs dans le fichier. */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!uuidValide(id)) return introuvable()
  const ctx = await washerConnecte('taches.washer_read_failed')
  if (ctx.erreur) return ctx.erreur

  const corps = await req.json().catch(() => ({})) as { faite?: unknown }
  if (typeof corps.faite !== 'boolean') {
    return NextResponse.json({ error: 'faite doit être vrai ou faux' }, { status: 400 })
  }

  const { error } = await ctx.supabase!
    .from('client_taches')
    .update({ faite_le: corps.faite ? new Date().toISOString() : null })
    .eq('id', id)
    .eq('washer_id', ctx.washerId!)
  if (error) return errorResponse('taches.patch.db', error)

  logger.info('taches.maj', { washerId: ctx.washerId, faite: corps.faite })
  return NextResponse.json({ id, faite: corps.faite })
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!uuidValide(id)) return introuvable()
  const ctx = await washerConnecte('taches.washer_read_failed')
  if (ctx.erreur) return ctx.erreur

  const { error } = await ctx.supabase!.from('client_taches').delete().eq('id', id).eq('washer_id', ctx.washerId!)
  if (error) return errorResponse('taches.delete.db', error)

  logger.info('taches.supprimee', { washerId: ctx.washerId })
  return NextResponse.json({ success: true })
}
