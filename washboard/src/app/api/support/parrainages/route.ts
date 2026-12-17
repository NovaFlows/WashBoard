import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { logger } from '@/lib/logger'
import { exigerEquipeApi } from '@/lib/equipeApi'
import { uuidValide } from '@/lib/uuid'
import { chargerArbreParrainages } from '@/lib/ficheLaveurDonnees'

// Arbre « qui a parrainé qui » de l'espace équipe, avec les signaux à vérifier.
// Réservé à l'équipe : contrôle AVANT d'ouvrir le client admin.
export async function GET() {
  const garde = await exigerEquipeApi('support.parrainages.denied')
  if (!garde.ok) return garde.reponse
  const arbre = await chargerArbreParrainages()
  if (!arbre) return NextResponse.json({ error: 'Impossible de charger les parrainages.' }, { status: 503 })
  return NextResponse.json(arbre)
}

/** « C'est normal » : les signaux de ces lignes ne remontent plus. */
export async function POST(request: Request) {
  const garde = await exigerEquipeApi('support.parrainages.denied')
  if (!garde.ok) return garde.reponse
  const { user } = garde
  const corps = await request.json().catch(() => null) as { lignes?: unknown } | null
  const lignes = Array.isArray(corps?.lignes) ? corps.lignes.filter((l): l is string => typeof l === 'string' && uuidValide(l)) : []
  if (!lignes.length || lignes.length > 200) return NextResponse.json({ error: 'Lignes invalides' }, { status: 400 })
  const { error } = await createAdminClient().from('parrainages').update({ signal_ok_le: new Date().toISOString() }).in('id', lignes)
  if (error) {
    logger.error('support.parrainages.signal_ok', { userId: user.id }, error)
    return NextResponse.json({ error: 'Enregistrement impossible. Réessayez.' }, { status: 500 })
  }
  logger.info('support.parrainages.signal_ok', { userId: user.id, lignes: lignes.length })
  return NextResponse.json({ ok: true })
}
