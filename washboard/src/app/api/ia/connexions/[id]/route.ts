import { NextRequest, NextResponse } from 'next/server'
import { errorResponse } from '@/lib/apiError'
import { introuvable } from '@/lib/corpsJson'
import { couperConnexion } from '@/lib/ia/connexions'
import { requireWasher } from '@/lib/requireWasher'
import { createAdminClient } from '@/lib/supabase/admin'
import { uuidValide } from '@/lib/uuid'

// « Déconnecter » : le jeton de l'assistant ne vaut plus rien dès cette seconde.
export async function DELETE(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!uuidValide(id)) return introuvable()
  const auth = await requireWasher()
  if (!auth.ok) return auth.response
  try {
    await couperConnexion(createAdminClient(), auth.ctx.washerId, id)
    return NextResponse.json({ success: true })
  } catch (e) {
    return errorResponse('ia.deconnexion_failed', e, { washerId: auth.ctx.washerId })
  }
}
