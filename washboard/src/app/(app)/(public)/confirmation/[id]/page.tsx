import { createAdminClient } from '@/lib/supabase/admin'
import { notFound } from 'next/navigation'
import { logger } from '@/lib/logger'
import { quotaReservations } from '@/lib/plan'
import { estVerrouillee, seuilsVerrouillage } from '@/lib/reservationsVerrouillees'
import './recu.css'
import { adresseAvecLieu } from '@/lib/centreAuto'
import { libellePrestations } from '@/lib/detailRendezVous'
import { fuseauDuLaveur } from '@/lib/fuseaux'
import { VEHICLE_LABELS } from '@/lib/vehicle-labels'
import { getLangue } from '@/lib/i18n/serveur'
import { LOCALES_INTL } from '@/lib/i18n/langues'
import { getT } from '@/lib/i18n/serveur'

type Props = { params: Promise<{ id: string }> }

export default async function ConfirmationPage({ params }: Props) {
  const t = await getT()
  const loc = LOCALES_INTL[await getLangue()]
  const { id } = await params

  // Le client qui vient de réserver n'est PAS authentifié, or la RLS interdit la
  // lecture de `bookings` aux non-propriétaires (client anon → permission denied →
  // page introuvable). On lit donc via le service-role, en se limitant à l'id exact
  // (UUID imprévisible = jeton d'accès), jamais une liste.
  const supabase = createAdminClient()

  const { data: booking } = await supabase
    .from('bookings')
    .select('*, services(name, duration_minutes), washers(name, phone, logo_url, base_address)')
    .eq('id', id)
    .single()

  if (!booking) notFound()

  // L'id seul ouvre cette page, et le laveur le voit dans son tableau de bord
  // même pour une réservation au-delà du quota : sans ce contrôle, elle lui
  // rendait nom, téléphone, adresse, heure et prix en clair. Aucun lien
  // distribué ne mène ici (le client passe par l'écran de fin de réservation
  // et les emails, qui pointent vers /pdf) : refuser ne prive aucun client.
  const { data: laveur, error: errLaveur } = await supabase
    .from('washers')
    .select('id, plan, grandfathered, created_at, subscription_status, trial_ends_at, subscription_ends_at, pro_offert_jusqu_au, slug')
    .eq('id', booking.washer_id)
    .single()
  if (errLaveur || !laveur) {
    logger.error('confirmation.washer.read_failed', { bookingId: id }, errLaveur)
    notFound()
  }
  const seuils = await seuilsVerrouillage(supabase, laveur, quotaReservations(laveur))
  if (estVerrouillee(booking, seuils)) notFound()

  const washer  = booking.washers as { name: string; phone: string | null; logo_url: string | null; base_address: string | null }
  const service = booking.services as { name: string; duration_minutes: number } | null

  const fuseau       = fuseauDuLaveur(washer)
  const date         = new Date(booking.scheduled_at)
  const formattedDate = date.toLocaleDateString(loc, { timeZone: fuseau, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  const time          = date.toLocaleTimeString(loc, { timeZone: fuseau, hour: '2-digit', minute: '2-digit' })
  const today         = new Date().toLocaleDateString(loc, { timeZone: fuseau, day: 'numeric', month: 'long', year: 'numeric' })
  const ref           = booking.id.slice(0, 8).toUpperCase()

  const discount   = Number(booking.smart_discount ?? 0)
  const basePrice  = Number(booking.booked_price ?? 0)
  const finalPrice = booking.is_smart_slot && discount > 0 ? Math.max(0, basePrice - discount) : basePrice
  const montant    = (n: number) => Number.isInteger(n) ? String(n) : n.toLocaleString(loc, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  const finalStr   = montant(finalPrice)
  const baseStr    = montant(basePrice)

  // Mêmes règles que le PDF (components/pdf/BookingPDF.tsx) : pas de somme à régler sur un rendez-vous annulé ou
  // terminé, acompte déjà versé déduit.
  const statut  = booking.status as 'pending' | 'confirmed' | 'cancelled' | 'done'
  const titre   = { pending: t('Demande de rendez-vous'), confirmed: t('Rendez-vous confirmé'), cancelled: t('Rendez-vous annulé'), done: t('Récapitulatif du rendez-vous') }[statut] ?? t('Récapitulatif du rendez-vous')
  const actif   = statut === 'pending' || statut === 'confirmed'
  const verse   = Math.min(finalPrice, Math.max(0, Number(booking.acompte_montant ?? 0)))
  const acompte = actif && booking.acompte_statut === 'recu' ? verse : 0
  const attendu = actif && booking.acompte_statut === 'en_attente' ? verse : 0

  return (
    <div className="wb-recu">
      <div className="wb-recu-col">

        {/* Barre d'actions */}
        <div className="no-print wb-recu-barre">
          <p>{titre} · {t('Réf.')} <b>{ref}</b></p>
          <a
            href={`/api/bookings/${booking.id}/pdf`}
            download={`confirmation-${ref}.pdf`}
            className="wb-recu-bouton"
          >
            <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 10v6m0 0l-3-3m3 3l3-3M3 17V7a2 2 0 012-2h6l2 2h6a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z" />
            </svg>
            {t('Télécharger PDF')}
          </a>
        </div>

        {/* Document */}
        <div className="wb-recu-doc">
          <div className="wb-recu-kicker">
            <span>{titre}</span>
            <b>{t('Réf. {ref}', { ref })}</b>
          </div>

          {/* En-tête */}
          <div className="wb-recu-tete">
            <div>
              {washer.logo_url && (
                // eslint-disable-next-line @next/next/no-img-element -- logo laveur, URL libre
                <img src={washer.logo_url} alt={washer.name} className="wb-recu-logo" />
              )}
              <h1>{washer.name}</h1>
              <p className="wb-recu-doux">{t('Prestataire de nettoyage et d’entretien à domicile')}</p>
              {washer.phone && <p className="wb-recu-doux">{washer.phone}</p>}
            </div>
            <div className="wb-recu-droite">
              <p className="lib">{t('Date d’émission')}</p>
              <p className="val">{today}</p>
              <p className="lib" style={{ marginTop: 12 }}>{t('Référence')}</p>
              <p className="wb-recu-ref">{ref}</p>
            </div>
          </div>

          {/* Prestataire / Client */}
          <div className="wb-recu-parties">
            <div className="wb-recu-partie">
              <p className="lib">{t('Prestataire')}</p>
              <p className="nom">{washer.name}</p>
              {washer.phone && <p className="wb-recu-doux">{washer.phone}</p>}
            </div>
            <div className="wb-recu-partie">
              <p className="lib">{t('Client')}</p>
              <p className="nom">{booking.client_name}</p>
              <p className="wb-recu-doux">{booking.client_email}</p>
              {booking.client_phone && <p className="wb-recu-doux">{booking.client_phone}</p>}
            </div>
          </div>

          {/* Prestation */}
          <div className="wb-recu-lignes">
            <div className="wb-recu-ligne">
              <div>
                <p className="titre">
                  {libellePrestations({ services: service, vehicles_detail: booking.vehicles_detail, selected_addons: booking.selected_addons }, 'Lavage automobile')}
                  {booking.vehicle_type && <span> — {VEHICLE_LABELS[booking.vehicle_type] ? t(VEHICLE_LABELS[booking.vehicle_type]) : booking.vehicle_type}</span>}
                </p>
                <p className="petit">{t('{date} à {heure}', { date: formattedDate, heure: time })}</p>
                <p className="petit">{adresseAvecLieu(booking.address, booking.lieu)}</p>
                {booking.is_smart_slot && discount > 0 && (
                  <p className="promo">{t('Créneau optimisé')} (−{montant(discount)}€)</p>
                )}
              </div>
              <div className="prix">
                <span className="vh">{t('Montant')} </span>
                {booking.is_smart_slot && discount > 0 ? (
                  <>
                    <s>{baseStr}€</s>
                    <span className="promo">{finalStr}€</span>
                  </>
                ) : (
                  <>{finalStr}€</>
                )}
              </div>
            </div>
            {acompte > 0 && (
              <>
                <div className="wb-recu-sous"><span>{t('Total')}</span><b>{finalStr}€</b></div>
                <div className="wb-recu-sous"><span>{t('Acompte réglé')}</span><b>−{montant(acompte)}€</b></div>
              </>
            )}
          </div>

          <div className="wb-recu-total">
            <span className="lib">{!actif || attendu > 0 ? t('Total') : acompte > 0 ? t('Reste à régler sur place') : t('Total à régler sur place')}</span>
            <span className="montant">{montant(finalPrice - acompte)}€</span>
          </div>
          {attendu > 0 && <p className="wb-recu-reglement">{t('Acompte de {montant} en attente de règlement', { montant: `${montant(attendu)} €` })}</p>}

          <div className="wb-recu-just">
            {statut === 'cancelled'
              ? t('Ce document n’est pas une facture.')
              : t('Ce document n’est pas une facture. Votre prestataire établit la facture une fois la prestation réalisée.')}
          </div>

          <div className="wb-recu-pied">{t('Ce récapitulatif a été généré automatiquement par WashBoard · Plateforme de réservation de prestations à domicile')}</div>
        </div>
      </div>
    </div>
  )
}
