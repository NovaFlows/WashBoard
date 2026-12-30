import { sansMarque } from '@/lib/noteLaveur'
import { NextResponse } from 'next/server'
import { randomUUID } from 'crypto'
import { createAdminClient } from '@/lib/supabase/admin'
import { genererJetonReservation, jetonDevisValide, lienAnnulation } from '@/lib/bookingToken'
import { uuidValide } from '@/lib/uuid'
import { rateLimit, clientIp } from '@/lib/rateLimit'
import { chargerDevisClient } from '@/lib/devisClient'
import { verifierCreneau } from '@/lib/creneauServeur'
import { ligneRendezVous, libelleDevis } from '@/lib/demandesDevis'
import { sendBookingRequest, sendWasherNotification } from '@/lib/email'
import { notifierLaveur } from '@/lib/push'
import { SITE_URL_FALLBACK } from '@/lib/plan'
import { formatPrice } from '@/lib/pricing'
import { formatHeure } from '@/lib/dateUtils'
import { prevenirOutil } from '@/lib/liaisonServeur'
import { getMapsApiKey } from '@/lib/googleMaps'
import { verdictZone } from '@/lib/zone'
import type { ZoneConfig } from '@/types'
import { apresReponse } from '@/lib/apresReponse'
import { errorResponse, withErrorHandling } from '@/lib/apiError'
import { logger } from '@/lib/logger'

// Réponse du client à son devis, depuis le lien signé de l'e-mail : accepter (en choisissant son créneau) ou refuser.
// Le prix, la durée, l'adresse et les coordonnées viennent de la base : le navigateur n'envoie que le créneau.

const REFUS_ETAT = {
  accepte: 'Ce devis est déjà accepté.',
  refuse: 'Ce devis a déjà été refusé.',
  expire: 'Ce devis n’est plus valable. Contactez votre prestataire pour en recevoir un nouveau.',
  indisponible: 'Ce devis n’est plus disponible. Contactez votre prestataire.',
} as const

export const POST = withErrorHandling('devis_client.post', async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params
  if (!uuidValide(id)) return NextResponse.json({ error: 'Lien invalide' }, { status: 404 })
  const limite = rateLimit(`devis-reponse:${clientIp(req)}`, 30, 10 * 60 * 1000)
  if (!limite.ok) {
    return NextResponse.json({ error: 'Trop de requêtes. Réessayez dans quelques minutes.' }, { status: 429, headers: { 'Retry-After': String(limite.retryAfter) } })
  }
  if (!jetonDevisValide(id, new URL(req.url).searchParams.get('j'))) return NextResponse.json({ error: 'Lien invalide' }, { status: 403 })

  const corps = await req.json().catch(() => null) as { action?: unknown; scheduled_at?: unknown; adresse?: unknown } | null
  const admin = createAdminClient()
  const ctx = await chargerDevisClient(admin, id)
  if (!ctx) return NextResponse.json({ error: 'Devis introuvable' }, { status: 404 })
  const { demande, laveur, document, dureeMinutes, fuseau, etat } = ctx
  if (etat !== 'ouvert' || !document) {
    const raison = etat === 'ouvert' ? 'indisponible' : etat
    return NextResponse.json({ error: REFUS_ETAT[raison], etat: raison }, { status: 409 })
  }

  /** Passe la demande d'un état à l'autre, une seule fois même si deux envois arrivent ensemble. */
  const passer = async (de: string, vers: string) => {
    const { data, error } = await admin.from('demandes_devis')
      .update({ statut: vers, updated_at: new Date().toISOString() }).eq('id', id).eq('statut', de).select('id')
    if (error) throw error
    return (data?.length ?? 0) > 0
  }
  const repondreDocument = async (statut: 'accepte' | 'refuse') => {
    const { error } = await admin.from('documents').update({ statut, repondu_le: new Date().toISOString() }).eq('id', document.id)
    if (error) logger.error('devis_client.document.write_failed', { documentId: document.id }, error)
  }

  if (corps?.action === 'refuser') {
    if (!await passer('devis_envoye', 'refusee_client')) return NextResponse.json({ error: REFUS_ETAT.indisponible }, { status: 409 })
    await repondreDocument('refuse')
    await apresReponse('devis_client.refus.push_failed', async () => {
      await notifierLaveur(laveur.id, {
        title: 'Devis refusé', body: `👤 ${demande.nom}\nDevis ${document.numero ?? ''}`.trim(),
        url: '/dashboard/chiffres/documents', tag: `devis-${id}`,
      })
    })
    return NextResponse.json({ ok: true })
  }

  const instant = typeof corps?.scheduled_at === 'string' ? new Date(corps.scheduled_at) : null
  if (corps?.action !== 'accepter' || !instant || Number.isNaN(instant.getTime())) {
    return NextResponse.json({ error: 'Choisissez un créneau.' }, { status: 400 })
  }
  const debut = instant.toISOString()

  // Demande venue d'un formulaire de publicité : souvent sans adresse, le client la donne ici. Sinon, celle du devis ne change pas.
  let adresse: string = demande.adresse
  if (!adresse) {
    adresse = typeof corps?.adresse === 'string' ? corps.adresse.trim() : ''
    if (adresse.length < 6 || adresse.length > 300) return NextResponse.json({ error: 'Indiquez l’adresse du lavage.' }, { status: 400 })
    const zone = await verdictZone(laveur.zone_config as ZoneConfig | null, adresse, getMapsApiKey(), { washerId: laveur.id })
    if (!zone.allowed) return NextResponse.json({ error: 'Cette adresse est en dehors de la zone desservie par ce prestataire.' }, { status: 409 })
  }

  const creneau = await verifierCreneau(admin, { washer: laveur, debut, dureeMinutes, fuseau })
  if (!creneau.ok) return NextResponse.json({ error: creneau.erreur }, { status: creneau.statut })

  if (!await passer('devis_envoye', 'acceptee')) return NextResponse.json({ error: REFUS_ETAT.accepte, etat: 'accepte' }, { status: 409 })

  const bookingId = randomUUID()
  const { contenu } = document
  const prix = contenu.totaux.ttc
  const prestation = libelleDevis(contenu.lignes)
  // La fonction SQL insère chaque clé reçue : une clé sans colonne dans `bookings` (comme `vehicle_type`) fait tout échouer.
  const { error } = await admin.rpc('create_booking_atomic', {
    p_booking: {
      id: bookingId, washer_id: laveur.id, service_id: null, vehicle_count: 1,
      client_name: demande.nom, client_email: demande.email, client_phone: demande.telephone, address: adresse,
      scheduled_at: debut, ends_at: new Date(instant.getTime() + dureeMinutes * 60_000).toISOString(),
      notes: [`Devis ${document.numero ?? ''} — ${prestation} (${demande.objet})`, sansMarque(demande.besoin ?? '')].filter(Boolean).join('\n'),
      booked_price: prix, travel_fee: 0, is_smart_slot: false, smart_discount: 0,
      is_professional: Boolean(contenu.client.entreprise), company_name: contenu.client.entreprise ?? null, siret: contenu.client.entreprise ? demande.siret ?? null : null, billing_address: null,
      vehicles_detail: null, selected_addons: [ligneRendezVous(document.id, prestation, prix, dureeMinutes)],
    },
    p_capacity: creneau.capacite,
  })
  if (error) {
    // Le créneau n'est pas pris : la demande redevient ouverte, le client peut en choisir un autre.
    await passer('acceptee', 'devis_envoye').catch(e => logger.error('devis_client.retour_failed', { demandeId: id }, e))
    if (error.message?.includes('SLOT_TAKEN')) {
      return NextResponse.json({ error: 'Ce créneau vient d\'être réservé. Merci de choisir un autre horaire.' }, { status: 409 })
    }
    return errorResponse('devis_client.booking.insert', error, { demandeId: id, washerId: laveur.id })
  }

  const { error: errLien } = await admin.from('demandes_devis').update({ booking_id: bookingId, ...(demande.adresse ? {} : { adresse }) }).eq('id', id)
  if (errLien) logger.error('devis_client.booking_id.write_failed', { demandeId: id, bookingId }, errLien)
  await repondreDocument('accepte')
  logger.info('devis_client.accepte', { demandeId: id, bookingId, washerId: laveur.id })

  await apresReponse('devis_client.prevenir.failed', async () => {
    const jour = instant.toLocaleDateString('fr-FR', { timeZone: fuseau, weekday: 'long', day: 'numeric', month: 'long' })
    const { data: { user } } = await admin.auth.admin.getUserById(laveur.user_id)
    await Promise.all([
      demande.email ? sendBookingRequest({
        to: demande.email, clientName: demande.nom, washerName: laveur.name, serviceName: prestation, servicePrice: prix,
        address: adresse, scheduledAt: debut, fuseau, bookingId, lienAnnulation: lienAnnulation(bookingId, SITE_URL_FALLBACK),
      }).catch(e => logger.error('devis_client.email_client_failed', { bookingId }, e)) : null,
      user?.email ? sendWasherNotification({
        to: user.email, washerName: laveur.name, clientName: demande.nom, clientEmail: demande.email, clientPhone: demande.telephone,
        serviceName: prestation, address: adresse, scheduledAt: debut, fuseau, bookedPrice: prix, bookingId, notes: demande.besoin || undefined,
      }).catch(e => logger.error('devis_client.email_laveur_failed', { bookingId }, e)) : null,
      notifierLaveur(laveur.id, {
        title: '✅ Devis accepté', body: `👤 ${demande.nom}\n✨ ${prestation} · ${formatPrice(prix)}\n📅 ${jour} à ${formatHeure(instant, fuseau)}`,
        url: `/dashboard/calendrier?rdv=${bookingId}`, tag: `booking-${bookingId}`, bookingId,
      }).catch(e => logger.error('devis_client.push_failed', { bookingId }, e)),
    ])
  })
  await apresReponse('devis_client.outil.failed', () => prevenirOutil(admin, laveur.id, 'reservation.creee', {
    id: bookingId, debut, prix, adresse, prestation, nom: demande.nom, telephone: demande.telephone, email: demande.email,
  }))
  return NextResponse.json({ ok: true, bookingId, jeton: genererJetonReservation(bookingId) }, { status: 201 })
})
