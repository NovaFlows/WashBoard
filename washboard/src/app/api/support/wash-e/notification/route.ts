import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { exigerEquipeApi } from '@/lib/equipeApi'
import { logger } from '@/lib/logger'
import { notifierLaveur } from '@/lib/push'
import { COMPTE_ESSAI_WASH_E } from '@/lib/washE/ouverture'
import { TEXTE_MAX, TITRE_MAX, URL_DECOUVRIR } from '@/lib/washE/notification'

// Essai de la notification « Découvrez Wash-E » : équipe seulement, et TOUJOURS vers le compte d'essai (AutoNett). Le destinataire est écrit dans le code,
// jamais lu dans la requête : cette route ne peut pas écrire à un vrai laveur.

export async function POST(request: NextRequest) {
  const garde = await exigerEquipeApi('support.wash-e-notification.denied')
  if (!garde.ok) return garde.reponse

  const corps = await request.json().catch(() => null)
  const titre = typeof corps?.titre === 'string' ? corps.titre.trim() : ''
  const texte = typeof corps?.texte === 'string' ? corps.texte.trim() : ''
  if (!titre || !texte) return NextResponse.json({ error: 'Écrivez un titre et un texte.' }, { status: 400 })
  if (titre.length > TITRE_MAX || texte.length > TEXTE_MAX) return NextResponse.json({ error: 'Texte trop long.' }, { status: 400 })

  const admin = createAdminClient()
  const { data: washer, error } = await admin.from('washers').select('id').eq('slug', COMPTE_ESSAI_WASH_E).maybeSingle()
  if (error || !washer) {
    logger.error('support.wash-e-notification.washer_read_failed', {}, error)
    return NextResponse.json({ error: 'Compte AutoNett introuvable. Réessayez.' }, { status: 503 })
  }

  const { count, error: errAppareils } = await admin
    .from('push_subscriptions').select('id', { count: 'exact', head: true }).eq('washer_id', washer.id)
  if (errAppareils) {
    logger.error('support.wash-e-notification.devices_read_failed', {}, errAppareils)
    return NextResponse.json({ error: 'Impossible de vérifier les appareils. Réessayez.' }, { status: 503 })
  }
  if (!count) return NextResponse.json({ error: 'Aucun appareil n’a les notifications activées sur AutoNett. Activez-les dans Réglages, connecté à AutoNett.' }, { status: 409 })

  // Étiquette différente à chaque essai : la même remplacerait la précédente sans sonner.
  await notifierLaveur(washer.id, { title: titre, body: texte, url: URL_DECOUVRIR, tag: `wash-e-essai-${Date.now()}` })
  return NextResponse.json({ appareils: count })
}
