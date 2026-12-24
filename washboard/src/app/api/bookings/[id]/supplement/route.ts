import { randomUUID } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { logger } from '@/lib/logger'
import { quotaReservations } from '@/lib/plan'
import { estVerrouillee, seuilsVerrouillage } from '@/lib/reservationsVerrouillees'
import { ajouterSupplement, retirerSupplement, supplementOuvert } from '@/lib/supplement'
import { sendPrestationModifiee } from '@/lib/email'
import { estReservationDeTest } from '@/lib/e2e'
import { rateLimit } from '@/lib/rateLimit'
import { lignesDetailPrix } from '@/lib/detailRendezVous'
import { genererJetonReservation } from '@/lib/bookingToken'
import { fuseauDuLaveur } from '@/lib/fuseaux'

// POST { motif, montant } : le laveur ajoute un supplément à un rendez-vous. DELETE { id } : il le retire
// (lib/supplement.ts). Réservation prise en ligne : le client est prévenu par email. Saisie par le laveur : rien.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const HEURE_MS = 60 * 60_000

type Contexte = { params: Promise<{ id: string }> }

export async function POST(request: NextRequest, ctx: Contexte) {
  return modifier(request, ctx, true)
}

export async function DELETE(request: NextRequest, ctx: Contexte) {
  return modifier(request, ctx, false)
}

async function modifier(request: NextRequest, { params }: Contexte, ajout: boolean) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })

  const { data: washer, error: errWasher } = await supabase
    .from('washers').select('*').eq('user_id', user.id).single()
  if (errWasher) logger.error('bookings.supplement.washer.read_failed', {}, errWasher)
  if (!washer || !supplementOuvert(washer.slug)) return NextResponse.json({ error: 'Introuvable' }, { status: 404 })
  if (!UUID.test(id)) return NextResponse.json({ error: 'Réservation introuvable' }, { status: 404 })
  const body = await request.json().catch(() => null) as { motif?: unknown; montant?: unknown; id?: unknown } | null

  // Même accès que PATCH /api/bookings/[id] : admin, filtré sur le laveur.
  const admin = createAdminClient()
  const { data: booking, error: errBooking } = await admin
    .from('bookings')
    .select('*, services(name, price, duration_minutes)')
    .eq('id', id)
    .eq('washer_id', washer.id)
    .single()
  if (errBooking) logger.error('bookings.supplement.booking.read_failed', { bookingId: id }, errBooking)
  if (!booking) return NextResponse.json({ error: 'Réservation introuvable' }, { status: 404 })

  const seuils = await seuilsVerrouillage(admin, washer, quotaReservations(washer))
  if (estVerrouillee(booking, seuils)) {
    return NextResponse.json(
      { error: 'Cette réservation dépasse le quota de votre offre. Changez d’offre pour la débloquer.' },
      { status: 403 },
    )
  }

  const verdict = ajout
    ? ajouterSupplement(booking, { motif: body?.motif, montant: body?.montant }, randomUUID())
    : retirerSupplement(booking, body?.id)
  if (!verdict.ok) return NextResponse.json({ error: verdict.erreur }, { status: verdict.statut })

  // Écrit seulement si rien n'a bougé depuis la lecture : ni facture, ni annulation, ni autre changement de prix ou d'options.
  let maj = admin
    .from('bookings')
    .update(verdict.colonnes)
    .eq('id', id)
    .eq('washer_id', washer.id)
    .is('facture_numero', null)
    .neq('status', 'cancelled')
  maj = booking.booked_price == null ? maj.is('booked_price', null) : maj.eq('booked_price', booking.booked_price)
  maj = booking.selected_addons == null ? maj.is('selected_addons', null) : maj.eq('selected_addons', JSON.stringify(booking.selected_addons))
  const { data: ecrit, error } = await maj.select('id, booked_price, selected_addons').maybeSingle()
  if (error) {
    logger.error('bookings.supplement.update.db', { bookingId: id, washerId: washer.id }, error)
    return NextResponse.json({ error: 'La modification a échoué.' }, { status: 400 })
  }
  if (!ecrit) {
    return NextResponse.json({ error: 'Ce rendez-vous vient d’être modifié ailleurs. Rechargez la page et recommencez.' }, { status: 409 })
  }

  let prevenu = !booking.saisie_par_laveur && !!booking.client_email?.trim()
  // Même frein que les prestations : des ajouts et retraits en boucle n'inondent pas le client.
  if (prevenu && (!rateLimit(`supplement-mail:${id}`, 3, HEURE_MS).ok || !rateLimit(`supplement-mail:w:${washer.id}`, 20, HEURE_MS).ok)) {
    logger.warn('bookings.supplement.email_plafonne', { bookingId: id, washerId: washer.id })
    prevenu = false
  }
  if (prevenu && !estReservationDeTest(booking.client_name)) {
    try {
      const envoi = await sendPrestationModifiee({
        to: booking.client_email,
        clientName: booking.client_name,
        washerName: washer.name,
        washerPhone: washer.phone ?? null,
        fuseau: fuseauDuLaveur(washer),
        prestation: verdict.libelle,
        ajout,
        supplement: true,
        scheduledAt: booking.scheduled_at,
        address: booking.address,
        lieu: booking.lieu ?? null,
        bookingId: booking.id,
        lignes: lignesDetailPrix({ ...booking, ...verdict.colonnes }),
        ancienPrix: verdict.ancienPrix,
        nouveauPrix: verdict.nouveauPrix,
        jeton: booking.status === 'confirmed' ? genererJetonReservation(booking.id) : null,
      })
      // Resend ne lève pas : l'échec est dans la réponse.
      if (envoi?.error) throw envoi.error
    } catch (e) {
      logger.error('bookings.supplement.email_failed', { bookingId: id }, e)
      prevenu = false
    }
  }

  logger.info('bookings.supplement', { bookingId: id, washerId: washer.id, ajout, ecart: verdict.nouveauPrix - verdict.ancienPrix })
  return NextResponse.json({ ...ecrit, client_prevenu: prevenu })
}
