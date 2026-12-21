import { NextRequest, NextResponse } from 'next/server'
import { errorResponse } from '@/lib/apiError'
import { requireWasher } from '@/lib/requireWasher'
import { uuidValide } from '@/lib/uuid'
import { introuvable } from '@/lib/corpsJson'

export async function DELETE(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!uuidValide(id)) return introuvable()
  const auth = await requireWasher()
  if (!auth.ok) return auth.response
  const { supabase, washerId } = auth.ctx

  const { error } = await supabase.from('unavailabilities').delete().eq('id', id).eq('washer_id', washerId)
  if (error) return errorResponse('unavailabilities.id.delete.db', error)
  return NextResponse.json({ success: true })
}
