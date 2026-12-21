import { NextRequest, NextResponse } from 'next/server'
import { refusSiQuotaMapsDepasse } from '@/lib/publicApiGuard'
import { createAdminClient } from '@/lib/supabase/admin'
import { fuseauDuLaveur } from '@/lib/fuseaux'
import { dateStrParis } from '@/lib/dateUtils'
import { BOOKING_HORIZON_DAYS } from '@/lib/bookingWindow'
import { capaciteEquipe } from '@/lib/capaciteEquipe'
import { analyserJournee, dateDuJour, verdictsCreneaux } from '@/lib/trajetsJournee'

// Verdict de trajet pour les horaires d'un jour : lesquels sont faisables depuis les
// autres rendez-vous du laveur, lesquels donnent droit à la remise « créneau avantageux ».
//
// Publique (page de réservation, sans session). Elle ne renvoie plus ni l'heure des autres
// rendez-vous, ni un temps de trajet : seulement un verdict par horaire demandé. Voir
// `lib/trajetsJournee.ts` (audit Claude Security, 2026-11-30).

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const HEURE = /^([01]\d|2[0-3]):[0-5]\d$/
const MAX_HEURES = 96

export async function GET(request: NextRequest) {
  // Chaque appel de cette route coûte de l'argent chez Google : plafond partagé, voir publicApiGuard.
  const refus = refusSiQuotaMapsDepasse(request)
  if (refus) return refus

  const params = new URL(request.url).searchParams
  const washerId = params.get('washer_id') ?? ''
  const adresse = (params.get('address') ?? '').trim()
  const date = params.get('date') ?? ''
  const duree = Number(params.get('duree'))
  const heures = [...new Set((params.get('heures') ?? '').split(',').filter(h => HEURE.test(h)))].slice(0, MAX_HEURES)

  const vide = { infaisables: [], avantageux: [], discountType: 'fixed', discountValue: 0 }
  if (!UUID.test(washerId) || adresse.length < 5 || adresse.length > 300 || !/^\d{4}-\d{2}-\d{2}$/.test(date)
    || !Number.isInteger(duree) || duree < 1 || duree > 24 * 60 || heures.length === 0) {
    return NextResponse.json(vide)
  }

  const admin = createAdminClient()
  // Une seule lecture de la fiche pour le fuseau et pour la capacité d'équipe. Son erreur est ignorée comme
  // avant : sans fiche, le fuseau retombe sur Paris (comme `lireFuseauLaveur`) et la capacité sur 1.
  const { data: fiche } = await admin.from('washers').select('*').eq('id', washerId).maybeSingle()
  const fuseau = fuseauDuLaveur(fiche)

  // Seulement les jours réservables : ni le passé, ni au-delà de l'horizon.
  const aujourdHui = dateStrParis(new Date(), fuseau)
  const horizon = new Date(`${aujourdHui}T12:00:00Z`)
  horizon.setUTCDate(horizon.getUTCDate() + BOOKING_HORIZON_DAYS + 1)
  if (date < aujourdHui || date > horizon.toISOString().slice(0, 10)) return NextResponse.json(vide)

  // Offre Business : chaque employé actif est un laveur de plus qui peut prendre un créneau chevauchant.
  // Les deux calculs sont indépendants ; `analyserJournee` (qui appelle Google) ne part qu'ici, après tous les
  // contrôles d'entrée et le filtre passé/horizon ci-dessus.
  const [laveurs, analyse] = await Promise.all([
    capaciteEquipe(admin, fiche ? { ...fiche, id: washerId } : null),
    analyserJournee(admin, washerId, adresse, date, fuseau),
  ])
  const verdicts = verdictsCreneaux(analyse, dateDuJour(date), heures, duree, fuseau, laveurs)
  return NextResponse.json(
    { ...verdicts, discountType: analyse.remise.type, discountValue: analyse.remise.value },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}
