import { NextResponse } from 'next/server'
import { z } from 'zod'
import { createAdminClient } from '@/lib/supabase/admin'
import { clientIp, rateLimit } from '@/lib/rateLimit'
import { normalizePhone, paysDuTelephone } from '@/lib/phone'
import { verifierCode } from '@/lib/codesPromoServeur'
import { hasFeature } from '@/lib/plan'

// Aperçu d'un code promo sur la page de réservation PUBLIQUE : dit au client si son code vaut, et de combien.
// Ne réserve rien et ne consomme rien : le prix est recalculé à l'enregistrement (api/bookings). Limité par adresse IP,
// puisque n'importe qui peut essayer des codes ici.

const Corps = z.object({
  washer_id: z.string().uuid(),
  code: z.string().min(1).max(60),
  telephone: z.string().min(6).max(30),
  service_id: z.string().uuid().nullable().optional(),
  prix: z.number().min(0).max(100000),
})

export async function POST(req: Request) {
  const limite = rateLimit(`codes-promo:${clientIp(req)}`, 15, 10 * 60_000)
  if (!limite.ok) return NextResponse.json({ valide: false, raison: 'Trop d’essais. Réessayez dans quelques minutes.' }, { status: 429, headers: { 'Retry-After': String(limite.retryAfter) } })

  const corps = Corps.safeParse(await req.json().catch(() => null))
  if (!corps.success) return NextResponse.json({ valide: false, raison: 'Demande invalide.' }, { status: 400 })
  const { washer_id, code, telephone, service_id, prix } = corps.data

  const admin = createAdminClient()
  const { data: washer } = await admin.from('washers').select('id, phone, plan, grandfathered, subscription_status, trial_ends_at, subscription_ends_at, pro_offert_jusqu_au, slug, created_at').eq('id', washer_id).maybeSingle()
  // Un laveur qui n'a plus l'offre Pro n'applique plus de code, comme pour les promos.
  if (!washer || !hasFeature(washer, 'promos')) return NextResponse.json({ valide: false, raison: 'Ce code n’existe pas.' })

  const tel = normalizePhone(telephone, paysDuTelephone(washer.phone))
  if (!tel) return NextResponse.json({ valide: false, raison: 'Indiquez d’abord votre numéro de téléphone.' })

  const r = await verifierCode(admin, { washerId: washer_id, code, telephone: tel, serviceId: service_id ?? null, prix })
  if (!r.ok) return NextResponse.json({ valide: false, raison: r.raison })
  return NextResponse.json({
    valide: true, code: r.code.code, type_remise: r.code.type_remise, valeur: r.code.valeur, service_ids: r.code.service_ids, remise: r.remise,
  })
}
