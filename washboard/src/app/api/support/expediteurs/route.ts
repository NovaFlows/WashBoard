import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { logger } from '@/lib/logger'
import { exigerEquipeApi } from '@/lib/equipeApi'
import { estExpediteurApprouve } from '@/lib/expediteurs'

// Demandes de nom d'expéditeur SMS, à valider par l'équipe après l'approbation chez Brevo.
// Même contrôle que la boîte de réception : l'équipe n'existe pas en base, le contrôle
// applicatif passe avant toute ouverture du client admin.
export async function GET() {
  const garde = await exigerEquipeApi('support.expediteurs.get.denied')
  if (!garde.ok) return garde.reponse

  const admin = createAdminClient()
  const { data, error } = await admin
    .from('washers')
    .select('id, name, slug, sms_sender, sms_sender_statut')
    .neq('sms_sender_statut', 'aucun')
    .order('name')

  if (error) {
    logger.error('support.expediteurs.get.read_failed', {}, error)
    return NextResponse.json({ error: 'Impossible de charger les demandes. Réessayez.' }, { status: 503 })
  }
  // L'état affiché est celui de la fiche, comme pour l'envoi (`expediteurPour`). Un nom déjà
  // validé chez Brevo est seulement signalé (`connu_chez_brevo`) : l'équipe vérifie qu'il
  // appartient bien à ce laveur avant d'approuver (audit 2026-11-30, F15).
  const demandes = (data ?? []).map(d => ({ ...d, connu_chez_brevo: !!d.sms_sender && estExpediteurApprouve(d.sms_sender) }))
  return NextResponse.json({ demandes })
}
