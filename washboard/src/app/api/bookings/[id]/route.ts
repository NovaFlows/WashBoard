import { NextRequest, NextResponse } from 'next/server'
import { capaciteEquipe } from '@/lib/capaciteEquipe'
import { createClient } from '@/lib/supabase/server'
import { createCalendarEvent, patchCalendarEvent, deleteCalendarEvent } from '@/lib/google-calendar'
import { evenementApresConfirmation, evenementApresAnnulation, evenementApresDeplacement } from '@/lib/agendaEmploye'
import { sendBookingConfirmation, sendFacture } from '@/lib/email'
import { logger } from '@/lib/logger'
import { apresReponse } from '@/lib/apresReponse'
import { nomsPrestations } from '@/lib/detailRendezVous'
import { prevenirOutil } from '@/lib/liaisonServeur'
import { createAdminClient } from '@/lib/supabase/admin'
import { emettreFacture } from '@/lib/emettreFacture'
import { doitEnvoyerFactureAuClient } from '@/lib/facture'
import { quotaReservations, SITE_URL_FALLBACK } from '@/lib/plan'
import { estVerrouillee, seuilsVerrouillage } from '@/lib/reservationsVerrouillees'
import { genererJetonReservation, lienAnnulation } from '@/lib/bookingToken'
import { colonnesMontantEncaisse, lireMontant, montantPrevu } from '@/lib/cloture'
import { prevenirTampon } from '@/lib/fideliteServeur'
import { avisJoignable } from '@/lib/messagesAutomatiques'
import { dureeRdv } from '@/lib/pricing'
import { lireFuseauLaveur } from '@/lib/fuseauLaveur'
import { libellePrestations } from '@/lib/detailRendezVous'
import { PROLONGATIONS_ACOMPTE, echeanceProlongee } from '@/lib/acompte'
import { corpsJson, requeteInvalide } from '@/lib/corpsJson'

const VALID_STATUSES = ['pending', 'confirmed', 'done', 'cancelled']

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })

  const { data: washer, error: errWasher } = await supabase
    .from('washers').select('*').eq('user_id', user.id).single()

  if (errWasher) logger.error('bookings.id.washer.read_failed', {}, errWasher)
  if (!washer) return NextResponse.json({ error: 'Profil introuvable' }, { status: 404 })

  const body = await corpsJson(request)
  if (!body) return requeteInvalide()
  const { status, notes, closed_late, scheduled_at, montant_encaisse, acompte_recu, prolonger_acompte_heures } = body as { status?: string; notes?: string; closed_late?: boolean; scheduled_at?: string; montant_encaisse?: unknown; acompte_recu?: unknown; prolonger_acompte_heures?: unknown }

  if (acompte_recu !== undefined && typeof acompte_recu !== 'boolean')
    return NextResponse.json({ error: 'Valeur invalide' }, { status: 400 })

  if (prolonger_acompte_heures !== undefined && !(typeof prolonger_acompte_heures === 'number' && (PROLONGATIONS_ACOMPTE as readonly number[]).includes(prolonger_acompte_heures)))
    return NextResponse.json({ error: 'Délai invalide' }, { status: 400 })

  if (status && !VALID_STATUSES.includes(status))
    return NextResponse.json({ error: 'Statut invalide' }, { status: 400 })

  if (scheduled_at !== undefined && isNaN(new Date(scheduled_at).getTime()))
    return NextResponse.json({ error: 'Date invalide' }, { status: 400 })

  // La session a servi à savoir QUI écrit. La réservation, elle, se lit et
  // s'écrit par l'admin : `authenticated` n'a plus de droit direct sur
  // `bookings` (un laveur y écrivait `saisie_par_laveur` pour déverrouiller une
  // réservation hors quota). Chaque requête ci-dessous porte donc son filtre
  // `washer_id` — sans RLS, c'est la seule barrière entre laveurs.
  const admin = createAdminClient()

  // Récupérer la réservation courante + service
  const { data: booking, error: errBooking } = await admin
    .from('bookings')
    .select('*, services(name, price, duration_minutes)')
    .eq('id', id)
    .eq('washer_id', washer.id)
    .single()
  if (errBooking) logger.error('bookings.id.booking.read_failed', {}, errBooking)

  if (!booking) return NextResponse.json({ error: 'Réservation introuvable' }, { status: 404 })

  // Une réservation annulée l'est pour de bon : aucun écran ne propose de
  // revenir en arrière (vérifié dans tout le dashboard, 2026-10-04). Sans ce
  // garde-fou, annuler une réservation DANS le quota puis la repasser en
  // "pending" la sortait un instant du compte de la période — assez pour
  // déverrouiller en clair la réservation suivante, la confirmer, et annuler
  // l'opération une fois fait : deux appels, aucune trace. Trouvé par `cyber`
  // le 2026-10-02, tranché par Ryan le 2026-10-04 (rendre `cancelled`
  // définitif plutôt que de compter les annulations dans le quota, qui
  // pénaliserait un laveur pour une annulation faite par son CLIENT).
  if (booking.status === 'cancelled' && status !== undefined && status !== 'cancelled') {
    return NextResponse.json({ error: 'Une réservation annulée ne peut plus changer de statut.' }, { status: 409 })
  }

  // Une réservation verrouillée (au-delà du quota de l'offre) ne peut pas être
  // modifiée par ce chemin : la réponse renvoie la ligne complète en clair, et
  // confirmer créerait l'événement Google Agenda avec le vrai nom — deux fuites
  // qui videraient `masquerVerrouillees` de son sens. Aucun écran ne mène ici
  // pour une réservation verrouillée (les cartes de `ReservationVerrouilleeV2`
  // n'ont pas de bouton d'action) : n'importe quelle requête qui l'atteint
  // quand même n'a rien de légitime à y faire.
  const seuils = await seuilsVerrouillage(admin, washer, quotaReservations(washer))
  if (estVerrouillee(booking, seuils)) {
    return NextResponse.json(
      { error: 'Cette réservation dépasse le quota de votre offre. Changez d’offre pour la débloquer.' },
      { status: 403 },
    )
  }

  // Montant encaissé : seulement au passage en « Terminé » — c'est là que la facture est
  // émise, et une fois émise elle ne se réécrit plus.
  let montant: number | null = null
  if (montant_encaisse !== undefined) {
    if (status !== 'done' || booking.status === 'done') {
      return NextResponse.json({ error: 'Le montant encaissé se donne en clôturant le rendez-vous.' }, { status: 400 })
    }
    montant = lireMontant(montant_encaisse)
    if (montant === null) return NextResponse.json({ error: 'Montant encaissé invalide' }, { status: 400 })
  }

  // Durée réellement bloquée, même règle qu'à la création (POST /api/bookings) : options et
  // nombre de véhicules compris.
  const svcDuree = booking.services as { duration_minutes: number | null } | null
  // La durée figée à la réservation (`ends_at`, type de véhicule compris) est conservée au déplacement.
  const dureeMinutes = dureeRdv(booking, svcDuree?.duration_minutes ?? 60)

  // Mettre à jour le statut / les notes / l'horaire
  const updates: Record<string, unknown> = {}
  if (montant !== null && montant !== montantPrevu(booking)) {
    Object.assign(updates, colonnesMontantEncaisse(montant))
    // Le montant encaissé remplace tout : une remise du laveur posée avant ne s'y ajoute pas.
    if (Number(booking.remise_laveur ?? 0) > 0) updates.remise_laveur = 0
  }
  if (status       !== undefined) updates.status       = status
  // Une annulation faite par le laveur compte dans son quota ; celle du client, non (voir /annuler).
  if (status === 'cancelled' && booking.status !== 'cancelled') updates.annulee_par = 'laveur'
  if (notes        !== undefined) updates.notes        = notes
  if (closed_late  !== undefined) updates.closed_late  = closed_late
  if (scheduled_at !== undefined) {
    updates.scheduled_at = scheduled_at
    // La fin suit le début : sans elle, `ends_at` gardait l'ancien horaire après un déplacement
    // (constaté le 2026-11-04), et la réservation atomique, qui compte les chevauchements sur
    // `ends_at`, comparait le mauvais créneau.
    updates.ends_at = new Date(new Date(scheduled_at).getTime() + dureeMinutes * 60_000).toISOString()
  }
  // Acompte payé par le lien du laveur (lib/acompte.ts) : c'est lui qui confirme l'avoir reçu.
  // Seulement sur une réservation qui en demande un : sinon la colonne peut ne pas exister.
  if (typeof acompte_recu === 'boolean') {
    if (booking.acompte_statut == null) return NextResponse.json({ error: 'Cette réservation ne demande pas d’acompte.' }, { status: 400 })
    updates.acompte_statut = acompte_recu ? 'recu' : 'en_attente'
    updates.acompte_recu_le = acompte_recu ? new Date().toISOString() : null
  }
  // Rallonge accordée à un client qui n'a pas encore payé. Si le cron l'a déjà annulée faute
  // d'acompte (échéance dépassée), la réservation est rétablie « en attente » — c'est le seul
  // retour en arrière permis sur une annulation (voir le garde-fou plus haut), et il ne vaut
  // que pour ce cas : acompte jamais reçu, échéance passée, rendez-vous à venir, créneau libre.
  if (typeof prolonger_acompte_heures === 'number') {
    const maintenant = new Date()
    if (booking.acompte_statut !== 'en_attente') return NextResponse.json({ error: 'Cette réservation n’attend pas d’acompte.' }, { status: 400 })
    if (booking.status === 'cancelled') {
      const echue = booking.acompte_echeance && new Date(booking.acompte_echeance).getTime() < maintenant.getTime()
      if (!echue) return NextResponse.json({ error: 'Une réservation annulée ne peut plus changer de statut.' }, { status: 409 })
      if (new Date(booking.scheduled_at).getTime() <= maintenant.getTime()) return NextResponse.json({ error: 'Ce rendez-vous est déjà passé.' }, { status: 409 })
      const fin = booking.ends_at ?? new Date(new Date(booking.scheduled_at).getTime() + dureeMinutes * 60_000).toISOString()
      const { count, error: errCreneau } = await admin
        .from('bookings')
        .select('id', { count: 'exact', head: true })
        .eq('washer_id', washer.id)
        .neq('status', 'cancelled')
        .neq('id', id)
        .lt('scheduled_at', fin)
        .gt('ends_at', booking.scheduled_at)
      if (errCreneau) {
        logger.error('bookings.id.prolonger_acompte.creneau_failed', { bookingId: id }, errCreneau)
        return NextResponse.json({ error: 'Impossible de vérifier le créneau. Réessayez dans un instant.' }, { status: 503 })
      }
      if ((count ?? 0) >= await capaciteEquipe(admin, washer)) {
        return NextResponse.json({ error: 'Ce créneau a été repris par un autre rendez-vous : impossible de rétablir cette réservation.' }, { status: 409 })
      }
      updates.status = 'pending'
    } else if (booking.status !== 'pending') {
      return NextResponse.json({ error: 'Le rendez-vous est déjà confirmé : il n’y a plus de délai à prolonger.' }, { status: 400 })
    }
    updates.acompte_echeance = echeanceProlongee(booking.acompte_echeance, prolonger_acompte_heures, maintenant)
    // Un nouveau rappel part avant la nouvelle échéance.
    updates.acompte_rappel_le = null
  }

  const { data: updated, error } = await admin
    .from('bookings')
    .update(updates)
    .eq('id', id)
    .eq('washer_id', washer.id)
    .select()
    .single()

  if (error) {
    // Le message de Postgres décrivait la contrainte ou la colonne fautive :
    // utile dans les journaux, pas dans une réponse HTTP.
    logger.error('bookings.id.update.db', { bookingId: id, washerId: washer.id }, error)
    return NextResponse.json({ error: 'La modification a échoué.' }, { status: 400 })
  }

  const vehicleCount = Math.max(1, booking.vehicle_count ?? 1)

  // Déplacement d'horaire : l'événement de l'employé auquel il est attribué suit (Google Agenda de l'employé).
  if (scheduled_at !== undefined && scheduled_at !== booking.scheduled_at && booking.assigned_member_id) {
    await evenementApresDeplacement(admin, washer.id, id, scheduled_at, updates.ends_at as string)
  }

  // ── Déplacement d'horaire : mettre à jour l'événement Google Calendar ────
  if (scheduled_at !== undefined && scheduled_at !== booking.scheduled_at
      && booking.google_calendar_event_id && washer.google_refresh_token) {
    // Même fin que celle enregistrée en base.
    await patchCalendarEvent(washer.google_refresh_token, booking.google_calendar_event_id, {
      startIso: scheduled_at,
      endIso:   updates.ends_at as string,
    })
  }

  // ── Opérations asynchrones (Google Calendar + email) ────────────────────
  if (status && status !== booking.status) {
    const svc = booking.services as { name: string; price: number; duration_minutes: number } | null
    // La fin enregistrée compte les prestations et options ajoutées ; à défaut, l'ancien calcul.
    const endIso = booking.ends_at ?? new Date(
      new Date(booking.scheduled_at).getTime() + (svc?.duration_minutes ?? 60) * vehicleCount * 60_000
    ).toISOString()
    const prestations = libellePrestations(booking)

    const eventTitle = `${prestations} — ${booking.client_name}`

    if (status === 'confirmed') {
      // 0. Événement dans l'agenda Google de l'employé attribué, s'il en a relié un
      await evenementApresConfirmation(admin, washer.id, id)

      // 1. Créer l'événement Google Calendar
      if (washer.google_refresh_token) {
        const eventId = await createCalendarEvent(washer.google_refresh_token, {
          summary: eventTitle,
          description: [
            `Client : ${booking.client_name}`,
            `Tél : ${booking.client_phone}`,
            `Email : ${booking.client_email}`,
            `Prix : ${Number(booking.booked_price ?? svc?.price ?? 0)} €`,
          ].filter(Boolean).join('\n'),
          location: booking.address,
          startIso: booking.scheduled_at,
          endIso,
        }, washer.id)
        if (eventId) {
          // Sans cet id, l'annulation ne retrouvera pas l'événement à supprimer.
          const { error: errEvent } = await admin
            .from('bookings')
            .update({ google_calendar_event_id: eventId })
            .eq('id', id)
            .eq('washer_id', washer.id)
          if (errEvent) logger.error('bookings.id.calendar_event_id.write_failed', { bookingId: id }, errEvent)
        }
      }

      // 2. Email « Rendez-vous confirmé » — sans adresse (rendez-vous pris par téléphone), rien à envoyer.
      if (booking.client_email?.trim()) await apresReponse('bookings.update.email_failed', async () => sendBookingConfirmation({
        to:            booking.client_email,
        clientName:    booking.client_name,
        clientEmail:   booking.client_email,
        washerName:    washer.name,
        washerPhone:   washer.phone ?? null,
        serviceName:   prestations,
        vehicleType:    booking.vehicle_type ?? undefined,
        vehicleCount:   booking.vehicle_count ?? undefined,
        vehiclesDetail: (booking.vehicles_detail as import('@/types').VehicleItem[] | null) ?? undefined,
        notes:          booking.notes ?? undefined,
        servicePrice:  Number(booking.booked_price ?? svc?.price ?? 0),
        isSmartSlot:   booking.is_smart_slot,
        smartDiscount: Number(booking.smart_discount ?? 0),
        acompteRegle:  booking.acompte_statut === 'recu' ? Number(booking.acompte_montant ?? 0) : 0,
        address:       booking.address,
        lieu:          booking.lieu ?? null,
        scheduledAt:   booking.scheduled_at,
        fuseau:        await lireFuseauLaveur(admin, washer.id),
        bookingId:     booking.id,
        jeton:         genererJetonReservation(booking.id),
        lienAnnulation: lienAnnulation(booking.id, SITE_URL_FALLBACK),
      }).catch(e => logger.error('bookings.update.email_failed', { bookingId: id }, e)))
    }

    if (status === 'done' && booking.google_calendar_event_id && washer.google_refresh_token) {
      await patchCalendarEvent(washer.google_refresh_token, booking.google_calendar_event_id, {
        summary: `Terminé — ${eventTitle}`,
      })
    }

    // Suivi client : planifier la demande d'avis Google (envoi différé par le cron)
    if (status === 'done' && washer.review_enabled && washer.google_review_url
        && avisJoignable(booking, washer.review_channel) && !booking.review_request_sent_at) {
      const delayMs = Math.max(0, Number(washer.review_delay_hours ?? 3)) * 3_600_000
      // Sans cette date, le cron ne demandera jamais l'avis.
      const { error: errAvis } = await admin
        .from('bookings')
        .update({ review_request_at: new Date(Date.now() + delayMs).toISOString() })
        .eq('id', id)
        .eq('washer_id', washer.id)
      if (errAvis) logger.error('bookings.id.review_request_at.write_failed', { bookingId: id }, errAvis)
    }

    if (status === 'cancelled') await evenementApresAnnulation(admin, washer.id, id)
    if (status === 'cancelled') {
      await apresReponse('bookings.id.outil.failed', () => prevenirOutil(admin, washer.id, 'reservation.annulee', {
        id, debut: booking.scheduled_at, prix: booking.booked_price ?? null, adresse: booking.address, prestation: nomsPrestations(booking).join(' + '),
        nom: booking.client_name, telephone: booking.client_phone, email: booking.client_email,
      }))
    }

    if (status === 'cancelled' && booking.google_calendar_event_id && washer.google_refresh_token) {
      await deleteCalendarEvent(washer.google_refresh_token, booking.google_calendar_event_id)
    }
  }

  // ── Facture : émise dès que la prestation est terminée ──────────────────
  //
  // Seulement si le laveur a rempli ses informations de facturation. Jamais
  // bloquant pour le changement de statut : sans facture, il l'émet plus tard
  // depuis le détail du rendez-vous (POST /api/bookings/[id]/facture).
  let factureNumero: string | null = null
  if (status === 'done' && booking.status !== 'done') {
    const facture = await emettreFacture(admin, id)
    if (facture.ok) {
      factureNumero = facture.numero
      // Même règle que l'émission à la demande (POST .../facture) : elle vit
      // dans `doitEnvoyerFactureAuClient`, pour que les deux chemins ne
      // puissent plus diverger.
      if (doitEnvoyerFactureAuClient(booking, facture)) {
        await sendFacture({
          to: booking.client_email,
          clientName: booking.client_name,
          washerName: washer.name,
          numero: facture.numero,
          bookingId: id,
          jeton: genererJetonReservation(id),
        }).catch(e => logger.error('facture.email_failed', { bookingId: id }, e))
      }
    }
  }

  // ── Carte de fidélité : « Votre tampon est arrivé » (lib/fideliteServeur.ts) ──
  if (status === 'done' && booking.status !== 'done') {
    await prevenirTampon(admin, washer, booking)
  }

  return NextResponse.json({ ...updated, ...(factureNumero ? { facture_numero: factureNumero } : {}) })
}

