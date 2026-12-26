import type { SupabaseClient } from '@supabase/supabase-js'
import type { AbonnementInfo } from '@/lib/plan'
import { capaciteEquipe } from '@/lib/capaciteEquipe'
import { lireBlocages } from '@/lib/blocagesServeur'
import { effectiveTeamSize, capaciteCreneau } from '@/lib/slots'
import { verdictDate, creneauDansOuverture, estAujourdhuiParis } from '@/lib/bookingWindow'
import { plagesPourLieu } from '@/lib/horairesCentre'
import { dateStrParis } from '@/lib/dateUtils'
import { logger } from '@/lib/logger'

export type VerdictCreneau = { ok: true; capacite: number } | { ok: false; statut: 400 | 409 | 503; erreur: string }

const ILLISIBLE = { ok: false, statut: 503, erreur: 'Impossible de vérifier les disponibilités. Merci de réessayer dans un instant.' } as const

/** Un client peut-il prendre ce créneau à domicile ? Mêmes contrôles et mêmes phrases que POST /api/bookings (date, jour même, congés,
 *  plages bloquées, horaires) ; le chevauchement reste jugé par `create_booking_atomic`, avec la capacité rendue ici. */
export async function verifierCreneau(admin: SupabaseClient, {
  washer, debut, dureeMinutes, fuseau, choisiParLaveur = false,
}: {
  washer: AbonnementInfo & { id: string; team_size?: number | null; reservation_jour_meme?: boolean | null }
  debut: string
  dureeMinutes: number
  fuseau: string
  /** L'heure vient du laveur (contrat d'entreprise) : ses horaires et le réglage « jour même » ne valent que pour les réservations
   *  en ligne. Ses congés et ses créneaux bloqués comptent toujours. */
  choisiParLaveur?: boolean
}): Promise<VerdictCreneau> {
  if (!choisiParLaveur && estAujourdhuiParis(debut, undefined, fuseau) && !washer.reservation_jour_meme) {
    return { ok: false, statut: 400, erreur: 'La réservation le jour même n\'est pas activée pour ce prestataire. Merci de choisir un autre jour.' }
  }
  const quand = verdictDate(debut)
  if (quand !== 'ok') {
    return { ok: false, statut: 400, erreur: quand === 'passe' ? 'Ce créneau est déjà passé. Merci de choisir une autre date.' : 'Cette date n\'est pas ouverte à la réservation.' }
  }

  const [blocages, plages, laveurs] = await Promise.all([
    lireBlocages(admin, washer.id),
    admin.from('availabilities').select('*').eq('washer_id', washer.id),
    capaciteEquipe(admin, washer),
  ])
  if (blocages.error || plages.error) {
    logger.error('creneau.lecture_failed', { washerId: washer.id }, blocages.error ?? plages.error)
    return ILLISIBLE
  }

  const jour = dateStrParis(new Date(debut), fuseau)
  const heure = new Date(debut).toLocaleTimeString('en-GB', { timeZone: fuseau, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  const absences = blocages.data ?? []
  if (effectiveTeamSize(laveurs, absences, jour) === 0) {
    return { ok: false, statut: 409, erreur: 'Le prestataire est absent ce jour-là. Merci de choisir une autre date.' }
  }
  const capacite = capaciteCreneau(laveurs, absences, jour, heure, dureeMinutes)
  if (capacite === 0) {
    return { ok: false, statut: 409, erreur: 'Le prestataire n\'est pas disponible sur ce créneau. Merci de choisir un autre horaire.' }
  }
  if (!choisiParLaveur && !creneauDansOuverture(debut, dureeMinutes, plagesPourLieu(plages.data ?? [], null), undefined, fuseau)) {
    return { ok: false, statut: 409, erreur: 'Ce créneau ne fait pas partie des horaires du prestataire.' }
  }
  return { ok: true, capacite }
}
