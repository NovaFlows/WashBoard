import { NextRequest, NextResponse } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { errorResponse } from '@/lib/apiError'
import { requireManager } from '@/lib/requireManager'
import { logger } from '@/lib/logger'
import { MOT_DE_PASSE_MIN, estUuid } from '@/lib/membres'
import { couleurValide } from '@/lib/couleursLaveurs'
import { synchroniserAttribution } from '@/lib/agendaEmploye'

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

  const corps = await request.json().catch(() => null) as { actif?: unknown; motDePasse?: unknown; couleur?: unknown } | null
  if (corps?.motDePasse !== undefined) {
    if (typeof corps.motDePasse !== 'string' || corps.motDePasse.length < MOT_DE_PASSE_MIN || corps.motDePasse.length > 72) {
      return NextResponse.json({ error: 'Le mot de passe doit faire au moins 8 caractères.' }, { status: 400 })
    }
    const { error } = await admin.auth.admin.updateUserById(membre.user_id, { password: corps.motDePasse })
    if (error) return errorResponse('equipe.membres.mot_de_passe', error, { washerId, id })
  }
  if (typeof corps?.actif === 'boolean') {
    const { error } = await admin.from('washer_members').update({ active: corps.actif }).eq('id', id).eq('washer_id', washerId)
    if (error) return errorResponse('equipe.membres.activation', error, { washerId, id })
  }
  if (corps?.couleur !== undefined) {
    // Une couleur de la palette, ou null pour revenir à la couleur automatique.
    if (corps.couleur !== null && !couleurValide(corps.couleur)) {
      return NextResponse.json({ error: 'Couleur invalide.' }, { status: 400 })
    }
    const { error } = await admin.from('washer_members')
      .update({ couleur: corps.couleur === null ? null : (corps.couleur as string).toLowerCase() }).eq('id', id).eq('washer_id', washerId)
    // Colonne pas encore créée (SQL du code couleur).
    if (error && error.code === '42703') {
      return NextResponse.json({ error: 'Le code couleur n’est pas encore activé sur WashBoard. Réessayez plus tard.' }, { status: 503 })
    }
    if (error) return errorResponse('equipe.membres.couleur', error, { washerId, id })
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

  // Ses rendez-vous à venir repassent en « Non attribué » (le manager en a été prévenu avant de confirmer), et
  // leur événement quitte le Google Agenda du laveur tant que son jeton existe encore. L'historique (rendez-vous
  // passés ou terminés) garde son attribution : c'est la base des statistiques par laveur.
  const { data: aLiberer } = await admin
    .from('bookings').select('id')
    .eq('washer_id', washerId).eq('assigned_member_id', id)
    .not('status', 'in', '(cancelled,done)')
    .gte('scheduled_at', new Date().toISOString())
    .limit(1000)
  const ids = ((aLiberer ?? []) as Array<{ id: string }>).map(r => r.id)
  if (ids.length > 0) {
    const { error: errLiberation } = await admin.from('bookings').update({ assigned_member_id: null }).in('id', ids).eq('washer_id', washerId)
    if (errLiberation) return errorResponse('equipe.membres.liberation_rdv', errLiberation, { washerId, id })
    await Promise.allSettled(ids.map(rdvId => synchroniserAttribution(admin, washerId, rdvId, id, null)))
  }

  const { error } = await admin.auth.admin.deleteUser(membre.user_id)
  if (error) return errorResponse('equipe.membres.suppression', error, { washerId, id })
  // Au cas où la cascade n'aurait pas joué : la ligne est retirée explicitement aussi.
  await admin.from('washer_members').delete().eq('id', id).eq('washer_id', washerId)
  return NextResponse.json({ ok: true })
}
