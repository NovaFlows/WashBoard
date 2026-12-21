import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { logger } from '@/lib/logger'
import { exigerEquipeApi } from '@/lib/equipeApi'
import { uuidValide } from '@/lib/uuid'
import { validerModificationRelance } from '@/lib/suiviAppels'

// Change la relance d'une ligne du suivi : sa date et son motif (fiche laveur, espace équipe).
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const garde = await exigerEquipeApi('support.appels.patch.denied')
  if (!garde.ok) return garde.reponse

  const { id } = await params
  if (!uuidValide(id)) return NextResponse.json({ error: 'Appel introuvable' }, { status: 404 })

  const admin = createAdminClient()
  const { data: ligne, error: errLecture } = await admin.from('suivi_appels').select('resultat').eq('id', id).maybeSingle()
  if (errLecture) {
    logger.error('support.appels.patch.read_failed', { appelId: id }, errLecture)
    return NextResponse.json({ error: 'Modification impossible. Réessayez.' }, { status: 500 })
  }
  if (!ligne) return NextResponse.json({ error: 'Appel introuvable' }, { status: 404 })

  const saisie = validerModificationRelance(await request.json().catch(() => null), ligne.resultat)
  if ('erreur' in saisie) return NextResponse.json({ error: saisie.erreur }, { status: 400 })

  const { error } = await admin.from('suivi_appels').update(saisie.modif).eq('id', id)
  if (error) {
    logger.error('support.appels.patch.failed', { appelId: id }, error)
    return NextResponse.json({ error: 'Modification impossible. Réessayez.' }, { status: 500 })
  }
  return NextResponse.json({ ok: true })
}

// Supprime un appel saisi par erreur (fiche laveur, espace équipe).
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const garde = await exigerEquipeApi('support.appels.delete.denied')
  if (!garde.ok) return garde.reponse

  const { id } = await params
  if (!uuidValide(id)) return NextResponse.json({ error: 'Appel introuvable' }, { status: 404 })

  const { error } = await createAdminClient().from('suivi_appels').delete().eq('id', id)
  if (error) {
    logger.error('support.appels.delete.failed', { appelId: id }, error)
    return NextResponse.json({ error: 'Suppression impossible. Réessayez.' }, { status: 500 })
  }
  return NextResponse.json({ ok: true })
}
