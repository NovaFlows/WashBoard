import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { logger } from '@/lib/logger'
import { exigerEquipeApi } from '@/lib/equipeApi'
import { uuidValide } from '@/lib/uuid'
import { tableAbsente } from '@/lib/suiviAppels'
import { migrationEnAttente } from '@/lib/migrationEnAttente'
import { validerTache } from '@/lib/tachesEquipe'

const INACTIF = 'Les tâches ne sont pas encore activées en base.'

// Modifier le texte d'une tâche et la personne à qui elle est attribuée, ou,
// avec `{ en_cours: boolean }` seul, indiquer que la personne a commencé.
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const garde = await exigerEquipeApi('support.taches.patch.denied')
  if (!garde.ok) return garde.reponse
  const { id } = await params
  if (!uuidValide(id)) return NextResponse.json({ error: 'Tâche introuvable' }, { status: 404 })

  const corps = await request.json().catch(() => null)
  if (corps && typeof corps === 'object' && 'en_cours' in corps) return changerEnCours(id, (corps as { en_cours: unknown }).en_cours)

  const saisie = validerTache(corps)
  if ('erreur' in saisie) return NextResponse.json({ error: saisie.erreur }, { status: 400 })

  const { data, error } = await createAdminClient().from('taches_equipe')
    .update({ titre: saisie.titre, assigne_a: saisie.assigne_a }).eq('id', id)
    .select('id, titre, assigne_a, created_at').maybeSingle()
  if (error) {
    if (tableAbsente(error)) return NextResponse.json({ error: INACTIF }, { status: 503 })
    logger.error('support.taches.patch.failed', { tacheId: id }, error)
    return NextResponse.json({ error: 'Modification impossible. Réessayez.' }, { status: 500 })
  }
  if (!data) return NextResponse.json({ error: 'Tâche introuvable' }, { status: 404 })
  logger.info('support.taches.patch', { tacheId: id })
  return NextResponse.json({ tache: data })
}

async function changerEnCours(id: string, enCours: unknown) {
  if (typeof enCours !== 'boolean') return NextResponse.json({ error: 'en_cours doit être vrai ou faux' }, { status: 400 })
  const { data, error } = await createAdminClient().from('taches_equipe')
    .update({ en_cours_depuis: enCours ? new Date().toISOString() : null }).eq('id', id)
    .select('id, en_cours_depuis').maybeSingle()
  if (error) {
    if (tableAbsente(error)) return NextResponse.json({ error: INACTIF }, { status: 503 })
    if (migrationEnAttente(error)) return NextResponse.json({ error: 'Le suivi « En cours » n’est pas encore activé en base.' }, { status: 503 })
    logger.error('support.taches.en_cours.failed', { tacheId: id }, error)
    return NextResponse.json({ error: 'Modification impossible. Réessayez.' }, { status: 500 })
  }
  if (!data) return NextResponse.json({ error: 'Tâche introuvable' }, { status: 404 })
  logger.info('support.taches.en_cours', { tacheId: id, enCours })
  return NextResponse.json({ tache: data })
}

// Supprimer une tâche une fois faite.
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const garde = await exigerEquipeApi('support.taches.delete.denied')
  if (!garde.ok) return garde.reponse
  const { id } = await params
  if (!uuidValide(id)) return NextResponse.json({ error: 'Tâche introuvable' }, { status: 404 })

  const { error } = await createAdminClient().from('taches_equipe').delete().eq('id', id)
  if (error) {
    if (tableAbsente(error)) return NextResponse.json({ error: INACTIF }, { status: 503 })
    logger.error('support.taches.delete.failed', { tacheId: id }, error)
    return NextResponse.json({ error: 'Suppression impossible. Réessayez.' }, { status: 500 })
  }
  logger.info('support.taches.delete', { tacheId: id })
  return NextResponse.json({ ok: true })
}
