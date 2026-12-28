import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { jetonAnnulationValide } from '@/lib/bookingToken'
import { uuidValide } from '@/lib/uuid'
import { chargerAnnulation } from '@/lib/annulationServeur'
import { deleteCalendarEvent } from '@/lib/google-calendar'
import { evenementApresAnnulation } from '@/lib/agendaEmploye'
import { sendAnnulationParClient, sendLaveurAnnulationParClient } from '@/lib/email'
import { notifierLaveur } from '@/lib/push'
import { quotaReservations, SITE_URL_FALLBACK } from '@/lib/plan'
import { estVerrouillee, seuilsVerrouillage } from '@/lib/reservationsVerrouillees'
import { rateLimit, clientIp } from '@/lib/rateLimit'
import { logger } from '@/lib/logger'
import { errorResponse } from '@/lib/apiError'
import { apresReponse } from '@/lib/apresReponse'
import { prevenirOutil } from '@/lib/liaisonServeur'

// Annulation d'une réservation par le client, depuis le lien de son email (lib/annulationClient.ts pour les règles).
// Publique : le jeton signé dans l'adresse (lib/bookingToken.ts) tient lieu de connexion. Rien n'est supprimé : la
// réservation passe « annulée », comme quand le laveur l'annule lui-même, et le créneau se libère.

const MESSAGES_REFUS = {
  annulee: 'Cette réservation est déjà annulée.',
  terminee: 'Cette réservation ne peut plus être annulée.',
  passee: 'Ce rendez-vous est déjà passé.',
  trop_tard: 'Il reste moins de 24 h avant le rendez-vous : il ne peut plus être annulé ici.',
} as const

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!uuidValide(id)) return NextResponse.json({ error: 'Lien invalide' }, { status: 404 })

  // Garde-fou contre les essais de jetons (best-effort, par instance : voir lib/rateLimit.ts).
  const limite = rateLimit(`annuler:${clientIp(req)}`, 30, 10 * 60 * 1000)
  if (!limite.ok) return NextResponse.json({ error: 'Trop de requêtes. Réessayez dans quelques minutes.' }, { status: 429, headers: { 'Retry-After': String(limite.retryAfter) } })

  if (!jetonAnnulationValide(id, new URL(req.url).searchParams.get('j'))) {
    return NextResponse.json({ error: 'Lien invalide' }, { status: 403 })
  }

  const admin = createAdminClient()
  const ctx = await chargerAnnulation(admin, id)
  if (!ctx) return NextResponse.json({ error: 'Réservation introuvable' }, { status: 404 })
  const { booking, laveur, fuseau, prestation, verdict, acompte } = ctx
  if (!verdict.ok) return NextResponse.json({ error: MESSAGES_REFUS[verdict.raison], raison: verdict.raison }, { status: 409 })

  // Le statut est redit à l'écriture : deux clics, ou un laveur qui annule au même instant, ne comptent qu'une fois.
  const { data: maj, error } = await admin
    .from('bookings')
    .update({ status: 'cancelled', annulee_par: 'client' })
    .eq('id', id)
    .in('status', ['pending', 'confirmed'])
    .select('id')
  if (error) return errorResponse('bookings.annuler.update', error)
  if (!maj?.length) return NextResponse.json({ error: MESSAGES_REFUS.annulee, raison: 'annulee' }, { status: 409 })

  logger.info('bookings.annulee_par_client', { bookingId: id, washerId: laveur.id })

  // Le créneau se libère aussi dans les agendas Google (laveur et employé attribué). Rien de bloquant.
  await evenementApresAnnulation(admin, laveur.id, id)
  if (booking.google_calendar_event_id && laveur.google_refresh_token) {
    await deleteCalendarEvent(laveur.google_refresh_token, booking.google_calendar_event_id)
      .catch(e => logger.error('bookings.annuler.calendar_failed', { bookingId: id }, e))
  }

  // Une réservation au-delà du quota reste masquée au laveur : ni nom ni heure dans ce qu'on lui envoie.
  let masquee = false
  try {
    const seuils = await seuilsVerrouillage(admin, laveur, quotaReservations(laveur))
    masquee = estVerrouillee(booking, seuils)
  } catch (e) {
    logger.error('bookings.annuler.verrou_failed', { bookingId: id }, e)
  }

  const quand = new Date(booking.scheduled_at)
  const jour = quand.toLocaleDateString('fr-FR', { timeZone: fuseau, weekday: 'long', day: 'numeric', month: 'long' })
  const heure = quand.toLocaleTimeString('fr-FR', { timeZone: fuseau, hour: '2-digit', minute: '2-digit' })
  const aRegler = acompte.cas === 'perdu' ? ' Son acompte est conservé.' : acompte.cas === 'rembourse' ? ' Son acompte est à lui rembourser.' : ''

  const envois: Promise<unknown>[] = []
  envois.push(notifierLaveur(laveur.id, masquee
    ? { title: '🔒 Réservation annulée', body: `📅 ${jour}\nUn client a annulé son rendez-vous.`, url: '/dashboard/calendrier', tag: `annulation-${id}` }
    : { title: '❌ Réservation annulée', body: `👤 ${booking.client_name}\n📅 ${jour} à ${heure}\nLe client a annulé.${aRegler}`, url: '/dashboard/calendrier', tag: `annulation-${id}` },
  ).catch(e => logger.error('bookings.annuler.push_failed', { bookingId: id }, e)))

  if (!masquee && laveur.user_id) {
    envois.push((async () => {
      const { data: { user } } = await admin.auth.admin.getUserById(laveur.user_id)
      if (!user?.email) return
      await sendLaveurAnnulationParClient({
        to: user.email, washerName: laveur.name, clientName: booking.client_name, clientPhone: booking.client_phone ?? null,
        serviceName: prestation, scheduledAt: booking.scheduled_at, fuseau, acompte,
      })
    })().catch(e => logger.error('bookings.annuler.email_laveur_failed', { bookingId: id }, e)))
  }

  if (booking.client_email?.trim()) {
    envois.push(sendAnnulationParClient({
      to: booking.client_email, clientName: booking.client_name, washerName: laveur.name, washerPhone: laveur.phone ?? null,
      serviceName: prestation, scheduledAt: booking.scheduled_at, fuseau, acompte,
      lienReservation: laveur.slug ? `${SITE_URL_FALLBACK}/${encodeURIComponent(laveur.slug)}` : null,
    }).catch(e => logger.error('bookings.annuler.email_client_failed', { bookingId: id }, e)))
  }
  await Promise.all(envois)
  if (!masquee) await apresReponse('bookings.annuler.outil_failed', () => prevenirOutil(admin, laveur.id, 'reservation.annulee', {
    id, debut: booking.scheduled_at, prix: booking.booked_price ?? null, adresse: booking.address, prestation,
    nom: booking.client_name, telephone: booking.client_phone, email: booking.client_email,
  }))

  return NextResponse.json({ ok: true })
}
