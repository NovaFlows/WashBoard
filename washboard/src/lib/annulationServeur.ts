import type { SupabaseClient } from '@supabase/supabase-js'
import { acompteActif } from '@/lib/acompteSchema'
import { verdictAnnulation, situationAcompte } from '@/lib/annulationClient'
import { libellePrestations } from '@/lib/detailRendezVous'
import { fuseauDuLaveur } from '@/lib/fuseaux'
import { logger } from '@/lib/logger'

// Lecture d'une réservation pour l'annuler depuis le lien de l'email (page /annuler et route POST) : la même lecture
// et le même verdict des deux côtés, pour que la page ne propose jamais ce que la route refuserait.

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Admin = SupabaseClient<any, any, any>

export async function chargerAnnulation(admin: Admin, id: string, maintenant: Date = new Date()) {
  const { data: booking, error } = await admin
    .from('bookings')
    .select('*, services(name)')
    .eq('id', id)
    .maybeSingle()
  if (error) { logger.error('annulation.booking.read_failed', { bookingId: id }, error); return null }
  if (!booking) return null

  const { data: laveur, error: errLaveur } = await admin
    .from('washers')
    .select('id, user_id, name, phone, slug, base_address, acompte, google_refresh_token, plan, grandfathered, created_at, subscription_status, trial_ends_at, subscription_ends_at')
    .eq('id', booking.washer_id)
    .maybeSingle()
  if (errLaveur) logger.error('annulation.washer.read_failed', { bookingId: id }, errLaveur)
  if (!laveur) return null

  return {
    booking,
    laveur,
    fuseau: fuseauDuLaveur(laveur),
    prestation: libellePrestations(booking),
    verdict: verdictAnnulation(booking, maintenant),
    acompte: situationAcompte(booking, acompteActif(laveur.acompte), maintenant),
  }
}
