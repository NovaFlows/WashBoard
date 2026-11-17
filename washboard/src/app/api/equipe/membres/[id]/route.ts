import { NextRequest, NextResponse } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { errorResponse } from '@/lib/apiError'
import { requireManager } from '@/lib/requireManager'
import { logger } from '@/lib/logger'
import { MOT_DE_PASSE_MIN, estUuid } from '@/lib/membres'

type Ctx = { params: Promise<{ id: string }> }

/** Le membre, SEULEMENT s'il appartient à l'entreprise du manager connecté. */
async function membreDeLEntreprise(admin: SupabaseClient, washerId: string, id: string) {
  const { data, error } = await admin.from('washer_members').select('id, user_id').eq('id', id).eq('washer_id', washerId).maybeSingle()
  // Échec de lecture : on refuse (404, rien n'est modifié), mais on le trace au lieu de le confondre en silence
  // avec « laveur d'une autre entreprise ».
  if (error) logger.error('equipe.membres.lecture_membre', { washerId, id }, error)
  return error ? null : (data as { id: string; user_id: string } | null)
}

// Désactiver / réactiver un employé, ou lui donner un nouveau mot de passe.
export async function PATCH(request: NextRequest, { params }: Ctx) {
  const garde = await requireManager({ exigerOffre: false })
  if (!garde.ok) return garde.response
  const { admin, washerId } = garde.ctx
  const { id } = await params
  if (!estUuid(id)) return NextResponse.json({ error: 'Laveur introuvable' }, { status: 404 })

  const membre = await membreDeLEntreprise(admin, washerId, id)
  if (!membre) return NextResponse.json({ error: 'Laveur introuvable' }, { status: 404 })

  const corps = await request.json().catch(() => null) as { actif?: unknown; motDePasse?: unknown } | null
  if (corps?.motDePasse !== undefined) {
    if (typeof corps.motDePasse !== 'string' || corps.motDePasse.length < MOT_DE_PASSE_MIN || corps.motDePasse.length > 72) {
      return NextResponse.json({ error: `Le mot de passe doit faire au moins ${MOT_DE_PASSE_MIN} caractères.` }, { status: 400 })
    }
    const { error } = await admin.auth.admin.updateUserById(membre.user_id, { password: corps.motDePasse })
    if (error) return errorResponse('equipe.membres.mot_de_passe', error, { washerId, id })
  }
  if (typeof corps?.actif === 'boolean') {
    const { error } = await admin.from('washer_members').update({ active: corps.actif }).eq('id', id).eq('washer_id', washerId)
    if (error) return errorResponse('equipe.membres.activation', error, { washerId, id })
  }
  return NextResponse.json({ ok: true })
}

// Supprimer un employé : son compte de connexion disparaît (la ligne `washer_members` suit en cascade).
export async function DELETE(_request: NextRequest, { params }: Ctx) {
  const garde = await requireManager({ exigerOffre: false })
  if (!garde.ok) return garde.response
  const { admin, washerId } = garde.ctx
  const { id } = await params
  if (!estUuid(id)) return NextResponse.json({ error: 'Laveur introuvable' }, { status: 404 })

  const membre = await membreDeLEntreprise(admin, washerId, id)
  if (!membre) return NextResponse.json({ error: 'Laveur introuvable' }, { status: 404 })

  const { error } = await admin.auth.admin.deleteUser(membre.user_id)
  if (error) return errorResponse('equipe.membres.suppression', error, { washerId, id })
  // Au cas où la cascade n'aurait pas joué : la ligne est retirée explicitement aussi.
  await admin.from('washer_members').delete().eq('id', id).eq('washer_id', washerId)
  return NextResponse.json({ ok: true })
}
