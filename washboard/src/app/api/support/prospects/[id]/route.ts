import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { logger } from '@/lib/logger'
import { exigerEquipeApi } from '@/lib/equipeApi'
import { uuidValide } from '@/lib/uuid'
import { tableAbsente } from '@/lib/suiviAppels'
import { validerSaisie } from '@/lib/prospects'

// Modifier (étape, rappel, notes, coordonnées) ou supprimer un prospect.

const INACTIF = 'La zone Prospects n’est pas encore activée en base.'

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const garde = await exigerEquipeApi('support.prospects.patch.denied')
  if (!garde.ok) return garde.reponse
  const { id } = await params
  if (!uuidValide(id)) return NextResponse.json({ error: 'Prospect introuvable' }, { status: 404 })

  const saisie = validerSaisie(await request.json().catch(() => null), false)
  if ('erreur' in saisie) return NextResponse.json({ error: saisie.erreur }, { status: 400 })
  if (Object.keys(saisie.champs).length === 0) return NextResponse.json({ error: 'Rien à modifier' }, { status: 400 })

  const admin = createAdminClient()
  const { data, error } = await admin.from('prospects').update({ ...saisie.champs, updated_at: new Date().toISOString() }).eq('id', id).select('id')
  if (error) {
    if (tableAbsente(error)) return NextResponse.json({ error: INACTIF }, { status: 503 })
    if ((error as { code?: string }).code === '42703') return NextResponse.json({ error: 'Le suivi des prospects par membre n’est pas encore activé en base.' }, { status: 503 })
    if ((error as { code?: string }).code === '23505') return NextResponse.json({ error: 'Ce compte Instagram est déjà dans les prospects.' }, { status: 409 })
    logger.error('support.prospects.patch.failed', { prospectId: id }, error)
    return NextResponse.json({ error: 'Enregistrement impossible. Réessayez.' }, { status: 500 })
  }
  if (!data?.length) return NextResponse.json({ error: 'Prospect introuvable' }, { status: 404 })
  logger.info('support.prospects.update', { prospectId: id, champs: Object.keys(saisie.champs) })
  return NextResponse.json({ ok: true })
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const garde = await exigerEquipeApi('support.prospects.delete.denied')
  if (!garde.ok) return garde.reponse
  const { id } = await params
  if (!uuidValide(id)) return NextResponse.json({ error: 'Prospect introuvable' }, { status: 404 })

  const admin = createAdminClient()
  const { error } = await admin.from('prospects').delete().eq('id', id)
  if (error) {
    if (tableAbsente(error)) return NextResponse.json({ error: INACTIF }, { status: 503 })
    logger.error('support.prospects.delete.failed', { prospectId: id }, error)
    return NextResponse.json({ error: 'Suppression impossible. Réessayez.' }, { status: 500 })
  }
  logger.info('support.prospects.delete', { prospectId: id })
  return NextResponse.json({ ok: true })
}
