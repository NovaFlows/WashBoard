'use client'

import { useCallback, useEffect, useState } from 'react'
import type { Availability } from '@/types'
import type { EtatDevisClient } from '@/lib/demandesDevis'
import { formatDureeFr, formatPrice } from '@/lib/pricing'
import { useLocale, useT } from '@/components/i18n/I18nProvider'
import BookingAction from './BookingAction'
import SectionCard, { allerALaCarte } from './SectionCard'
import StepSlot from './StepSlot'
import EncartAbonnement from '@/components/contrats/EncartAbonnement'
import PhotosDemande from './PhotosDemande'
import { Coche } from './DemandeDevis'
import type { ExistingBooking, UnavailabilityItem } from './creneauxCommuns'
import './booking.css'

// Page « Votre devis » : le client lit le prix, puis accepte en choisissant son créneau, ou refuse.

type Props = {
  id: string
  jeton: string
  etat: EtatDevisClient
  accent: string
  laveur: { id: string; name: string; telephone: string | null; slug: string | null; reservationJourMeme: boolean; equipe: number; fuseau: string }
  devis: { numero: string; lignes: { designation: string; quantite: number; total: number }[]; remise: number; total: number; note: string | null; valable: string | null; entreprise?: { nom: string; numero: string | null } | null } | null
  adresse: string
  /** Le client n'a pas laissé d'e-mail : aucun récapitulatif ne part. */
  sansEmail?: boolean
  dureeMinutes: number
  photos: string[]
  availabilities: Availability[]
}
type Dispos = { bookings: ExistingBooking[]; unavailabilities: UnavailabilityItem[] }

const CARTE = 'rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5'

export default function ReponseDevis({ id, jeton, etat: etatInitial, accent, laveur, devis, adresse: adresseDevis, sansEmail = false, dureeMinutes, photos, availabilities }: Props) {
  const t = useT()
  const loc = useLocale()
  const [etat, setEtat] = useState<EtatDevisClient>(etatInitial)
  const [creneau, setCreneau] = useState(false)
  // Vide pour une demande venue d'une publicité : le client la donne en choisissant son créneau.
  const [adresse, setAdresse] = useState(adresseDevis)
  const [confirme, setConfirme] = useState<string | null>(null)
  const [rdv, setRdv] = useState<{ bookingId: string; jeton: string | null } | null>(null)
  const [refus, setRefus] = useState(false)
  const [cible, setCible] = useState<HTMLDivElement | null>(null)
  const [dispos, setDispos] = useState<Dispos | null>(null)
  const [disposEnEchec, setDisposEnEchec] = useState(false)
  const [version, setVersion] = useState(0)
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const ignorerBrouillon = useCallback(() => {}, [])

  // Relu après un créneau refusé : il vient sans doute d'être pris.
  useEffect(() => {
    if (!creneau) return
    let abandonne = false
    fetch(`/api/booking-availability?washer_id=${laveur.id}`)
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: Partial<Dispos>) => { if (!abandonne) setDispos({ bookings: d.bookings ?? [], unavailabilities: d.unavailabilities ?? [] }) })
      // Jamais de listes vides à la place : tous les créneaux sembleraient libres.
      .catch(() => { if (!abandonne) setDisposEnEchec(true) })
    return () => { abandonne = true }
  }, [creneau, laveur.id, version])

  async function repondre(corps: { action: 'refuser' } | { action: 'accepter'; scheduled_at: string; adresse?: string }) {
    if (envoi) return
    setEnvoi(true)
    setErreur(null)
    try {
      const res = await fetch(`/api/devis/${id}?j=${encodeURIComponent(jeton)}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) })
      const json = await res.json().catch(() => null) as { error?: string; etat?: EtatDevisClient; bookingId?: string; jeton?: string | null } | null
      if (!res.ok) {
        if (json?.etat) setEtat(json.etat)
        else if (corps.action === 'accepter') setVersion(v => v + 1)
        throw new Error(json?.error)
      }
      if (corps.action === 'accepter') {
        if (corps.adresse) setAdresse(corps.adresse)
        setConfirme(corps.scheduled_at)
        if (json?.bookingId) setRdv({ bookingId: json.bookingId, jeton: json.jeton ?? null })
      }
      else setEtat('refuse')
      window.scrollTo({ top: 0 })
    } catch (e) {
      setErreur(e instanceof Error && e.message && !(e instanceof TypeError) ? t(e.message) : t('L’envoi n’a pas abouti. Vérifiez votre connexion et réessayez.'))
    } finally {
      setEnvoi(false)
    }
  }

  const contact = laveur.telephone
    ? t('Contactez {name} au {phone}.', { name: laveur.name, phone: laveur.telephone })
    : t('Contactez directement {name}.', { name: laveur.name })

  if (confirme && devis) {
    const quand = new Date(confirme)
    return <div className={`wb-booking text-center ${CARTE}`}>
      <Coche />
      <h2 className="text-xl font-bold mb-1" role="status">{t('Devis accepté, créneau réservé')}</h2>
      <p className="text-slate-500 dark:text-slate-400 text-sm mb-6">{sansEmail ? t('{name} a reçu votre réponse.', { name: laveur.name }) : t('{name} a reçu votre réponse. Un récapitulatif vous est envoyé par e-mail.', { name: laveur.name })}</p>
      <dl className="bg-slate-50 dark:bg-slate-800 rounded-xl p-4 text-left space-y-3 text-sm">
        {[
          [t('Date'), quand.toLocaleDateString(loc, { timeZone: laveur.fuseau, weekday: 'long', day: 'numeric', month: 'long' })],
          [t('Heure'), quand.toLocaleTimeString(loc, { timeZone: laveur.fuseau, hour: '2-digit', minute: '2-digit' })],
          [t('Adresse'), adresse], [t('Total'), formatPrice(devis.total)],
        ].map(([a, b]) => <div key={a} className="flex justify-between gap-3"><dt className="text-slate-500 dark:text-slate-400 shrink-0">{a}</dt><dd className="font-medium text-right">{b}</dd></div>)}
      </dl>
      <p className="my-4 text-sm text-zinc-500 dark:text-zinc-400">{t('Rien à payer maintenant')}</p>
      {rdv && <EncartAbonnement bookingId={rdv.bookingId} jeton={rdv.jeton} accent={accent} />}
    </div>
  }

  if (etat !== 'ouvert' || !devis) {
    const [titre, texte] = etat === 'accepte' ? [t('Ce devis est déjà accepté'), t('Votre rendez-vous est pris : les détails sont dans votre e-mail de réservation.')]
      : etat === 'refuse' ? [t('Vous avez refusé ce devis'), t('{name} est prévenu. Vous avez changé d’avis ?', { name: laveur.name })]
        : etat === 'expire' ? [t('Ce devis n’est plus valable'), t('Sa date de validité est passée.')]
          : [t('Ce devis n’est plus disponible'), t('Il a été retiré ou remplacé.')]
    return <div className={`wb-booking text-center ${CARTE}`}>
      <h2 className="text-xl font-bold" role="status">{titre}</h2>
      <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">{texte}</p>
      <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{contact}</p>
    </div>
  }

  return <div className="wb-booking flex flex-col gap-2.5" style={{ '--booking-accent': accent } as React.CSSProperties}>
    <SectionCard id="wb-reponse-1" numero={1} titre={t('Votre devis')} etat={creneau ? 'done' : 'open'}
      resume={`${devis.lignes[0]?.designation ?? ''} · ${formatPrice(devis.total)}`} onModifier={() => { setCreneau(false); setErreur(null); allerALaCarte('wb-reponse-1') }}>
      <h2 className="wb-booking-title mb-1!">{t('Votre devis est prêt')}</h2>
      <p className="text-sm text-zinc-500 dark:text-zinc-400 mb-5">
        {devis.valable ? t('Devis {numero}, valable jusqu’au {date}', { numero: devis.numero, date: devis.valable }) : t('Devis {numero}', { numero: devis.numero })}
      </p>
      {devis.entreprise && <div className="mb-5 rounded-xl bg-zinc-100 p-3.5 text-sm dark:bg-zinc-800">
        <p className="text-xs text-zinc-500 dark:text-zinc-400">{t('Client professionnel')}</p>
        <p className="font-semibold">{devis.entreprise.nom}</p>
        {devis.entreprise.numero && <p className="text-zinc-600 dark:text-zinc-300">{devis.entreprise.numero}</p>}
      </div>}
      <ul className="space-y-2.5">
        {devis.lignes.map((l, i) => <li key={i} className="flex justify-between gap-3 text-sm font-semibold"><span>{l.quantite > 1 ? `${l.quantite} × ` : ''}{l.designation}</span><span className="shrink-0">{formatPrice(l.total)}</span></li>)}
        {devis.remise > 0 && <li className="flex justify-between gap-3 text-sm text-emerald-700 dark:text-emerald-400"><span>{t('Remise')}</span><span>−{formatPrice(devis.remise)}</span></li>}
      </ul>
      {devis.note && <p className="mt-3 whitespace-pre-line text-sm text-zinc-500 dark:text-zinc-400">{devis.note}</p>}
      <p className="text-xs text-zinc-500 mt-3">{t('Environ {duree} sur place', { duree: formatDureeFr(dureeMinutes) })}{adresseDevis && ` · ${adresseDevis}`}</p>
      {photos.length > 0 && <div className="mt-5"><PhotosDemande photos={photos} /></div>}
      <div className="mt-5 pt-4 border-t border-zinc-200 dark:border-zinc-700 text-sm leading-relaxed">
        <p className="font-semibold">{t('Rien à payer maintenant')}</p>
        <p className="text-zinc-500 dark:text-zinc-400 mt-1">{t('Vous réglez {formatPrice} sur place, une fois le lavage terminé.', { formatPrice: formatPrice(devis.total) })}</p>
      </div>
      <BookingAction target={creneau ? null : cible} accent={accent} onClick={() => { setErreur(null); setCreneau(true); allerALaCarte('wb-reponse-2') }}>
        {t('Accepter et choisir un créneau')}
      </BookingAction>
    </SectionCard>

    <SectionCard id="wb-reponse-2" numero={2} titre={t('Votre créneau')} etat={creneau ? 'open' : 'locked'} resume="" onModifier={() => {}}>
      {dispos ? <StepSlot key={version} adresseFixe={!!adresseDevis} prixConvenu initialAddress={adresseDevis} active={creneau} actionTarget={creneau && !envoi ? cible : null} onDraft={ignorerBrouillon}
        availabilities={availabilities} existingBookings={dispos.bookings} unavailabilities={dispos.unavailabilities} teamSize={laveur.equipe}
        serviceDuration={dureeMinutes} servicePrice={devis.total} washerId={laveur.id} reservationJourMeme={laveur.reservationJourMeme} fuseau={laveur.fuseau}
        libelleAction={t('Confirmer le rendez-vous')} accent={accent} onNext={d => void repondre({ action: 'accepter', scheduled_at: d.scheduled_at, ...(adresseDevis ? {} : { adresse: d.address }) })} />
        : disposEnEchec ? <p role="alert" className="py-6 text-center text-sm">{t('Impossible d’afficher les disponibilités')}{' '}
          <button type="button" className="underline min-h-11" onClick={() => { setDisposEnEchec(false); setVersion(v => v + 1) }}>{t('Réessayer')}</button></p>
          : <p role="status" className="py-6 text-center text-sm text-zinc-500">{t('Recherche des créneaux disponibles…')}</p>}
    </SectionCard>

    {erreur && <p role="alert" className="p-3 rounded-xl bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300 text-sm">{erreur}</p>}

    {!creneau && (refus
      ? <div className={CARTE}>
        <p className="text-sm font-semibold">{t('Refuser ce devis ?')}</p>
        <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">{t('{name} sera prévenu.', { name: laveur.name })}</p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button type="button" onClick={() => setRefus(false)} className="min-h-12 rounded-xl border border-zinc-300 dark:border-zinc-700 text-sm font-semibold">{t('Retour')}</button>
          <button type="button" disabled={envoi} onClick={() => void repondre({ action: 'refuser' })} className="min-h-12 rounded-xl bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 text-sm font-semibold disabled:opacity-50">{t('Oui, refuser')}</button>
        </div>
      </div>
      : <button type="button" onClick={() => setRefus(true)} className="min-h-11 text-sm text-zinc-500 dark:text-zinc-400 underline underline-offset-2">{t('Refuser ce devis')}</button>)}

    <div className="wb-booking-footer">
      <div className="mb-2"><p className="text-xs text-zinc-500 dark:text-zinc-400">{t('Total du devis')}</p>
        <p className="text-[28px] leading-tight font-bold tracking-tight">{formatPrice(devis.total)}</p></div>
      <div ref={setCible} />
      {envoi && <button type="button" disabled className="wb-booking-continue">{t('Envoi en cours…')}</button>}
    </div>
  </div>
}
