'use client'

import ConditionsSurPlace from './ConditionsSurPlace'
import { useState, useEffect, useMemo, useLayoutEffect, useRef } from 'react'
import { BOOKING_HORIZON_DAYS } from '@/lib/bookingWindow'
import type { Availability } from '@/types'
import AddressAutocomplete from '@/components/ui/AddressAutocomplete'
import { filtrerHeures } from '@/lib/heuresPrestation'
import { generateSlots, countOverlaps, effectiveTeamSize as computeEffectiveTeamSize, capaciteCreneau, dureeIncompatible, slotEstPasse, debutCreneauIso } from '@/lib/slots'
import { effectiveDuration, addonsDuration, smartDiscountAmount, formatDureeFr } from '@/lib/pricing'
import BookingAction from './BookingAction'
import { toDateStr, aujourdhuiParis, FUSEAU } from '@/lib/dateUtils'
import { centreParAdresse, centresDe, lieuParDefaut, lieuxPossibles, centreRestreint, type CentreAutoPublic, type Lieu, type LieuRestreint } from '@/lib/centreAuto'
import { plagesPourLieu } from '@/lib/horairesCentre'
import { useT , useLocale } from '@/components/i18n/I18nProvider'
import { ENTETES_SEMAINE, MONTH_NAMES, MOIS_LONGS, embedDuration, grilleDuMois, memeJour, type ExistingBooking, type UnavailabilityItem } from './creneauxCommuns'

type Props = {
  /** À prévoir sur place : le laveur demande l'accès à une prise électrique / à un point d'eau. */
  besoinPrise?: boolean
  besoinEau?: boolean
  availabilities: Availability[]
  existingBookings: ExistingBooking[]
  unavailabilities: UnavailabilityItem[]
  teamSize: number
  serviceDuration: number
  servicePrice: number
  washerId: string
  hasTravelFee?: boolean
  travelFeeMode?: 'base' | 'previous'
  /** Le laveur accepte-t-il les réservations pour aujourd'hui ? Faux par
   *  défaut : sans ce réglage explicite, le comportement d'avant (à partir
   *  de demain) ne doit pas changer sous les pieds d'un laveur qui n'a rien
   *  demandé. */
  reservationJourMeme?: boolean
  /** Fuseau du laveur (lib/fuseaux.ts) : ses horaires et « aujourd'hui » se
   *  lisent dans ce fuseau. Absent = Paris, comme avant. */
  fuseau?: string
  /** Centre auto du laveur (lib/centreAuto.ts) ; absent = à domicile seulement. */
  centre?: CentreAutoPublic | null
  /** Lieu imposé par la prestation choisie (lib/centreAuto.ts) ; vide = les deux. */
  lieuPrestation?: LieuRestreint
  /** Heures de début autorisées pour la prestation choisie ; vide = toutes. */
  heuresPrestation?: string[] | null
  /** Identifiants des centres où la prestation se fait ; vide = tous. */
  centresPrestation?: string[] | null
  initialLieu?: Lieu
  onNext: (data: { scheduled_at: string; address: string; lieu: Lieu; is_smart_slot?: boolean; smart_discount?: number; travel_fee?: number }) => void
  initialAddress?: string
  /** Devis accepté (ReponseDevis) : l'adresse et le prix sont déjà convenus. Ni saisie, ni zone, ni déplacement, ni remise. */
  adresseFixe?: boolean
  /** Prix déjà accepté, adresse encore à donner : rien n'annonce de frais de déplacement. */
  prixConvenu?: boolean
  /** Texte du bouton une fois le créneau choisi ; « Continuer » par défaut. */
  libelleAction?: string
  active: boolean
  actionTarget: HTMLElement | null
  onDraft: (data: { address: string; lieu: Lieu; scheduled_at?: string; travel_fee?: number; is_smart_slot: boolean; smart_discount: number }) => void
  accent?: string
}

export default function StepSlot({
  besoinPrise = false, besoinEau = false,
  availabilities: toutesPlages, existingBookings, unavailabilities, teamSize, serviceDuration, servicePrice, washerId,
  hasTravelFee = false, travelFeeMode = 'base', reservationJourMeme = false, fuseau = FUSEAU, centre: centreComplet = null, lieuPrestation = null, heuresPrestation = null, centresPrestation = null, initialLieu, onNext, accent = '#2563eb', initialAddress = '', adresseFixe = false, prixConvenu = false, libelleAction, active, actionTarget, onDraft,
}: Props) {
  const loc = useLocale()
  const tr = useT()
  const [selectedDate,      setSelectedDate]      = useState<Date | null>(null)
  const [selectedTime,      setSelectedTime]      = useState<string | null>(null)
  // Plusieurs centres : seulement ceux où la prestation se fait.
  const centre = useMemo(() => centreRestreint(centreComplet, centresPrestation), [centreComplet, centresPrestation])
  const [lieuChoisi,        setLieu]              = useState<Lieu>(() => (centre && initialLieu ? initialLieu : lieuParDefaut(centre)))
  // La prestation peut n'être faisable qu'à domicile ou qu'au centre : le lieu s'y plie.
  const lieuxOk = lieuxPossibles(centre, lieuPrestation)
  const lieu: Lieu = lieuxOk.includes(lieuChoisi) ? lieuChoisi : lieuxOk[0] ?? 'domicile'
  // Au centre, l'adresse est celle du laveur : ni zone à vérifier, ni déplacement à facturer.
  const auCentre = lieu === 'centre' && !!centre
  // Plusieurs centres : celui que le client a choisi (adresse), le premier par défaut.
  const [centreAdresse,     setCentreAdresse]     = useState(() => (centre ? centreParAdresse(centre, initialAddress).adresse : ''))
  const centres = centre ? centresDe(centre) : []
  const adresseCentre = centre ? centreParAdresse(centre, centreAdresse).adresse : ''
  // Horaires propres au centre choisi (lib/horairesCentre.ts) ; à défaut, les horaires généraux.
  const availabilities = useMemo(() => plagesPourLieu(toutesPlages, auCentre && centre ? centreParAdresse(centre, centreAdresse).id : null), [toutesPlages, auCentre, centre, centreAdresse])
  const [address,           setAddress]           = useState(centre && centresDe(centre).some(c => c.adresse === initialAddress) ? '' : initialAddress)
  const [debouncedAddress,  setDebouncedAddress]  = useState(adresseFixe ? initialAddress : '')
  const [zoneAllowed,       setZoneAllowed]       = useState(true)
  const [zoneMessage,       setZoneMessage]       = useState<string | null>(null)
  const [travelFeeEstimate, setTravelFeeEstimate] = useState<number | null>(null)
  const [fetchingTravelFee, setFetchingTravelFee] = useState(false)
  // Verdicts du serveur pour les horaires du jour (`/api/slots/smart`) : trajet impossible, ou remise.
  const [infaisables,        setInfaisables]        = useState<Set<string>>(() => new Set())
  const [avantageux,         setAvantageux]         = useState<Set<string>>(() => new Set())
  const [smartDiscountType,  setSmartDiscountType]  = useState<'fixed' | 'percent'>('fixed')
  const [smartDiscountValue, setSmartDiscountValue] = useState(0)
  const [fetchingSmarts,     setFetchingSmarts]     = useState(false)
  const [visibleSlots, setVisibleSlots] = useState(6)
  const [fetchingZone, setFetchingZone] = useState(false)
  const [requestError, setRequestError] = useState<string | null>(null)
  const [retry, setRetry] = useState(0)
  // Fenêtre réservable : d'aujourd'hui (si le laveur l'a activé) ou de
  // demain, à l'horizon que le serveur accepte.
  const [premierJour] = useState(() => {
    const d = aujourdhuiParis(new Date(), fuseau)
    if (!reservationJourMeme) d.setDate(d.getDate() + 1)
    return d
  })
  const [dernierJour] = useState(() => {
    const d = aujourdhuiParis(new Date(), fuseau)
    d.setDate(d.getDate() + BOOKING_HORIZON_DAYS)
    return d
  })
  const [moisAffiche, setMoisAffiche] = useState(
    () => new Date(premierJour.getFullYear(), premierJour.getMonth(), 1),
  )
  // Le calendrier s'efface dès qu'un jour est choisi, pour laisser la place
  // aux horaires. « Changer de date » le rouvre : sauter à la semaine suivante
  // ne doit pas demander sept clics sur la flèche.
  const [choixDateOuvert, setChoixDateOuvert] = useState(false)


  // Debounce address changes (800 ms) to avoid spamming the API
  useEffect(() => {
    const t = setTimeout(() => setDebouncedAddress(address), 800)
    return () => clearTimeout(t)
  }, [address])

  // Ignorer les anciennes réponses : adresse/date modifiées pendant une requête.
  useEffect(() => {
    if (!active || auCentre || adresseFixe || debouncedAddress.trim().length <= 5) return
    let stale = false
    // eslint-disable-next-line react-hooks/set-state-in-effect -- début de la vérification de zone (requête réseau)
    setFetchingZone(true)
    setZoneAllowed(false)
    setZoneMessage(null)
    fetch(`/api/zone/check?washer_id=${washerId}&address=${encodeURIComponent(debouncedAddress.trim())}`)
      .then(r => { if (!r.ok) throw new Error(); return r.json() })
      .then(data => { if (!stale) { setZoneAllowed(data.allowed === true); setZoneMessage(data.allowed ? null : tr('Adresse hors zone d’intervention')) } })
      .catch(() => { if (!stale) { setZoneAllowed(false); setZoneMessage(tr('Impossible de vérifier cette adresse. Réessayez.')) } })
      .finally(() => { if (!stale) setFetchingZone(false) })
    return () => { stale = true }
  }, [debouncedAddress, washerId, active, auCentre, adresseFixe, retry])

  useEffect(() => {
    if (!active || auCentre || !hasTravelFee || debouncedAddress.trim().length <= 5 || (travelFeeMode === 'previous' && !(selectedDate && selectedTime))) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- estimation des frais liée à l'adresse et au créneau
      setTravelFeeEstimate(null)
      setFetchingTravelFee(false)
      return
    }
    let stale = false
    let scheduled = ''
    if (selectedDate && selectedTime) {
      scheduled = '&scheduled_at=' + encodeURIComponent(debutCreneauIso(selectedTime, selectedDate, fuseau))
    }
    setTravelFeeEstimate(null)
    setFetchingTravelFee(true)
    fetch(`/api/travel-fee?washer_id=${washerId}&address=${encodeURIComponent(debouncedAddress.trim())}${scheduled}`)
      .then(r => { if (!r.ok) throw new Error(); return r.json() })
      .then(data => { if (!stale) setTravelFeeEstimate(typeof data.fee === 'number' ? data.fee : null) })
      .catch(() => { if (!stale) setTravelFeeEstimate(null) })
      .finally(() => { if (!stale) setFetchingTravelFee(false) })
    return () => { stale = true }
  }, [debouncedAddress, selectedDate, selectedTime, washerId, hasTravelFee, travelFeeMode, active, auCentre, retry, fuseau])

  // Adresse du rendez-vous : celle du centre, ou celle tapée par le client (après la pause de saisie).
  const adresseRdv = auCentre && centre ? adresseCentre : debouncedAddress

  // Horaires possibles du jour choisi, avant tout filtre : le serveur rend un verdict pour chacun.
  const heuresDuJour = selectedDate
    ? availabilities
        .filter(a => a.day_of_week === selectedDate.getDay())
        .flatMap(a => filtrerHeures(generateSlots(a.start_time, a.end_time, serviceDuration), heuresPrestation))
    : []
  const cleHeures = [...new Set(heuresDuJour)].sort().join(',')

  useEffect(() => {
    if (!active || !selectedDate || adresseRdv.trim().length <= 5 || !cleHeures) return
    let stale = false
    // eslint-disable-next-line react-hooks/set-state-in-effect -- début du chargement des verdicts de trajet (requête réseau)
    setFetchingSmarts(true)
    setRequestError(null)
    fetch(`/api/slots/smart?washer_id=${washerId}&address=${encodeURIComponent(adresseRdv.trim())}&date=${toDateStr(selectedDate)}&duree=${serviceDuration}&heures=${cleHeures}`)
      .then(r => { if (!r.ok) throw new Error(); return r.json() })
      .then(data => { if (!stale) {
        setInfaisables(new Set(data.infaisables ?? []))
        setAvantageux(new Set(data.avantageux ?? []))
        setSmartDiscountType(data.discountType ?? 'fixed')
        setSmartDiscountValue(data.discountValue ?? 0)
      } })
      .catch(() => { if (!stale) { setInfaisables(new Set()); setAvantageux(new Set()); setRequestError(tr('Impossible de vérifier les horaires. Réessayez.')) } })
      .finally(() => { if (!stale) setFetchingSmarts(false) })
    return () => { stale = true }
  }, [selectedDate, adresseRdv, washerId, active, retry, serviceDuration, cleHeures])

  const availableDaysOfWeek = availabilities.map(a => a.day_of_week)

  function getEffectiveTeamSize(date: Date): number {
    return computeEffectiveTeamSize(teamSize, unavailabilities, toDateStr(date))
  }

  function isDateUnavailable(date: Date): boolean {
    return getEffectiveTeamSize(date) === 0
  }

  /** Réservable = dans la fenêtre autorisée, un jour où le laveur travaille,
   *  et pas entièrement en congé. */
  function estReservable(d: Date): boolean {
    if (d < premierJour || d > dernierJour) return false
    return availableDaysOfWeek.includes(d.getDay()) && !isDateUnavailable(d) && !journeeEcoulee(d)
  }

  /** Vrai le jour même une fois le dernier horaire passé (heure de Paris) :
   *  le jour n'est plus proposé, au lieu d'ouvrir une journée vide le soir. */
  function journeeEcoulee(d: Date): boolean {
    const horaires = availabilities
      .filter(a => a.day_of_week === d.getDay())
      .flatMap(a => filtrerHeures(generateSlots(a.start_time, a.end_time, serviceDuration), heuresPrestation))
    return horaires.length > 0 && horaires.every(s => slotEstPasse(s, d, undefined, fuseau))
  }

  function choisirJour(d: Date) {
    setSelectedDate(d)
    setSelectedTime(null)
    setVisibleSlots(6)
    setChoixDateOuvert(false)
  }

  const moisMin = new Date(premierJour.getFullYear(), premierJour.getMonth(), 1)
  const moisMax = new Date(dernierJour.getFullYear(), dernierJour.getMonth(), 1)
  const moisPrecedentPossible = moisAffiche > moisMin
  const moisSuivantPossible   = moisAffiche < moisMax

  const overlapBookings = existingBookings.map(b => ({
    scheduled_at: b.scheduled_at,
    durationMin: effectiveDuration(embedDuration(b.services) + addonsDuration(b.selected_addons), b.vehicle_count),
  }))

  const dayAvailabilities = selectedDate
    ? availabilities.filter(a => a.day_of_week === selectedDate.getDay())
    : []

  const slotsForDay = selectedDate
    ? dayAvailabilities
        .flatMap(a => filtrerHeures(generateSlots(a.start_time, a.end_time, serviceDuration), heuresPrestation))
        // Sans effet un jour futur (jamais « passé ») ; retire les horaires du
        // matin quand le jour même est réservable et qu'il est déjà l'après-midi.
        .filter(slot => !slotEstPasse(slot, selectedDate, undefined, fuseau))
        .filter(slot => countOverlaps(slot, selectedDate, serviceDuration, overlapBookings, fuseau) < capaciteCreneau(teamSize, unavailabilities, toDateStr(selectedDate), slot, serviceDuration))
        .filter(slot => !infaisables.has(slot))
    : []

  // Distingue « la prestation ne rentre nulle part ce jour-là » de « tout est
  // déjà réservé » : deux causes différentes derrière le même écran vide.
  const dureeTropLongue = selectedDate && dureeIncompatible(dayAvailabilities, serviceDuration)

  // Si le créneau sélectionné est devenu infaisable (contraintes de trajet chargées après),
  // on le désélectionne pour éviter qu'un client valide un RDV physiquement impossible.
  useEffect(() => {
    if (selectedTime && !fetchingSmarts && !slotsForDay.includes(selectedTime)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- créneau désélectionné quand il devient infaisable
      setSelectedTime(null)
    }
  }, [slotsForDay]) // eslint-disable-line react-hooks/exhaustive-deps

  // Le créneau avantageux récompense un trajet évité : jamais proposé au centre.
  const estAvantageux = (slot: string) => !auCentre && !adresseFixe && avantageux.has(slot)
  const smartSlotsInDay = selectedDate ? slotsForDay.filter(estAvantageux) : []
  // Montrer les premières heures et jusqu'à deux créneaux avantageux sans
  // imposer une longue grille ; toutes les autres heures restent accessibles.
  const shownSlots = [...new Set([...smartSlotsInDay.slice(0, 2), ...slotsForDay])].slice(0, visibleSlots).sort()
  const addressReady = auCentre || (address.trim().length > 5 && address === debouncedAddress)
  const zoneOk = auCentre || zoneAllowed
  const busy = (!auCentre && (fetchingZone || fetchingTravelFee)) || fetchingSmarts || !addressReady
  const isSmart = !!(selectedDate && selectedTime && estAvantageux(selectedTime))
  const discount = isSmart ? smartDiscountAmount(servicePrice, { type: smartDiscountType, value: smartDiscountValue }) : 0
  const fee = auCentre ? 0 : hasTravelFee ? travelFeeEstimate ?? undefined : 0
  const canContinue = !!(selectedDate && selectedTime && slotsForDay.includes(selectedTime) && addressReady && zoneOk && !busy && !requestError && fee !== undefined)
  const scheduledAt = selectedDate && selectedTime ? (() => {
    return debutCreneauIso(selectedTime, selectedDate, fuseau)
  })() : undefined
  const adresseEnvoyee = auCentre && centre ? adresseCentre : address
  useEffect(() => {
    if (active) onDraft({ address: adresseEnvoyee, lieu: auCentre ? 'centre' : 'domicile', scheduled_at: canContinue ? scheduledAt : undefined, travel_fee: addressReady ? fee : undefined,
      is_smart_slot: addressReady && isSmart, smart_discount: addressReady ? discount : 0 })
  }, [active, adresseEnvoyee, auCentre, addressReady, scheduledAt, canContinue, fee, isSmart, discount, onDraft])

  // Sous le champ d'adresse, le contenu change à chaque pause de saisie (consigne, vérification, jours) : la hauteur
  // affichée est gardée tant que l'adresse n'est pas vérifiée, sinon la page descend et remonte pendant la frappe.
  const suiteRef = useRef<HTMLDivElement>(null)
  const hauteurs = useRef({ consigne: 0, derniere: 0 })
  const enSaisie = !addressReady || (!auCentre && fetchingZone)
  useLayoutEffect(() => {
    const cadre = suiteRef.current
    const contenu = cadre?.firstElementChild as HTMLElement | null
    if (!cadre || !contenu) return
    const h = hauteurs.current
    if (!addressReady) h.consigne = contenu.offsetHeight
    if (!enSaisie) h.derniere = contenu.offsetHeight
    const reservee = enSaisie ? Math.max(h.consigne, address.trim() ? h.derniere : 0) : zoneOk ? 0 : h.consigne
    cadre.style.minHeight = reservee ? reservee + 'px' : ''
  })

  function choisirLieu(l: Lieu) {
    if (l === lieu) return
    hauteurs.current.derniere = 0
    setLieu(l)
    setSelectedTime(null)
  }

  const days: Date[] = []
  for (let d = new Date(premierJour); d <= dernierJour; d.setDate(d.getDate() + 1)) {
    if (estReservable(d)) days.push(new Date(d))
  }
  const hourLabel = (time: string) => time.replace(':00', ' h').replace(':', ' h ')
  const actionLabel = !addressReady ? tr('Indiquez votre adresse') : busy ? tr('Vérification en cours…') : !zoneOk ? tr('Vérifiez votre adresse') : !selectedDate ? tr('Choisissez un jour') : !selectedTime ? tr('Choisissez une heure') : canContinue ? libelleAction ?? tr('Continuer') : tr('Vérifiez le créneau')
  return <div>
    <h2 className="wb-booking-title">{adresseFixe ? tr('Quel jour vous arrange ?') : tr('Où et quand ?')}</h2>
    {centre && lieuxOk.length > 1 && <div className="mb-4">
      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={tr('Lieu du lavage')}>
        {(['domicile', 'centre'] as const).map(l => <button key={l} type="button" role="radio" aria-checked={lieu === l} onClick={() => choisirLieu(l)}
          className={'min-h-12 rounded-xl border text-sm font-semibold ' + (lieu === l ? 'bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900' : 'border-zinc-300 dark:border-zinc-700')}>
          {l === 'domicile' ? tr('À domicile') : tr('En centre auto')}
        </button>)}
      </div>
      {!auCentre && hasTravelFee && <p className="text-sm text-zinc-500 dark:text-zinc-400 leading-relaxed mt-2">{tr('Le laveur se déplace chez vous : des frais de déplacement peuvent s’ajouter selon la distance.')}</p>}
    </div>}
    {auCentre && centre ? <div className="rounded-xl border border-zinc-200 dark:border-zinc-700 px-3 py-3">
      <p className="text-sm font-medium">{centres.length > 1 ? tr('Choisissez votre centre auto') : tr('Rendez-vous au centre auto')}</p>
      {centres.length > 1 ? <div className="mt-2 flex flex-col gap-2" role="radiogroup" aria-label={tr('Centre auto')}>
        {centres.map(c => <button key={c.adresse} type="button" role="radio" aria-checked={adresseCentre === c.adresse} onClick={() => setCentreAdresse(c.adresse)}
          className={'text-left rounded-xl border px-3 py-2.5 min-h-12 ' + (adresseCentre === c.adresse ? 'bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900' : 'border-zinc-300 dark:border-zinc-700')}>
          {c.nom && <span className="block text-sm font-semibold">{c.nom}</span>}
          <span className="block text-sm opacity-80">{c.adresse}</span>
        </button>)}
      </div> : <p className="text-sm text-zinc-600 dark:text-zinc-300 mt-0.5">{adresseCentre}</p>}
      <p className="text-sm text-emerald-700 dark:text-emerald-400 mt-2">{tr('● Pas de frais de déplacement')}</p>
    </div> : adresseFixe ? <p className="text-sm text-zinc-500 dark:text-zinc-400 leading-relaxed">{address}</p> : <>
    <label htmlFor="booking-address" className="block text-sm font-medium mb-2">{tr('Adresse du lavage')}</label>
    <AddressAutocomplete id="booking-address" value={address} onChange={value => { setAddress(value); setSelectedTime(null) }}
      placeholder={tr('Numéro, rue, ville')} allowGeolocation
      className="w-full min-h-12 border border-zinc-300 dark:border-zinc-700 rounded-xl px-3 py-3 bg-white dark:bg-zinc-900 outline-none focus:border-zinc-500" />
    <ConditionsSurPlace prise={besoinPrise} eau={besoinEau} />
    </>}
    <div ref={suiteRef}><div className="flow-root">
    {!addressReady && <p className="text-sm text-zinc-500 dark:text-zinc-400 leading-relaxed mt-6 mb-3">{prixConvenu ? tr('Les créneaux s’affichent dès que l’adresse est indiquée.') : tr('Les créneaux et le prix exact s’affichent dès que l’adresse est indiquée : les frais de déplacement en dépendent.')}</p>}
    {addressReady && <>
      {!auCentre && !adresseFixe && (fetchingZone ? <p role="status" className="text-sm text-zinc-500 mt-3">{tr('Vérification de votre adresse…')}</p>
        : zoneMessage ? <p role="alert" className="text-sm text-red-600 mt-3">{zoneMessage} <button type="button" className="underline" onClick={() => setRetry(v => v + 1)}>{tr('Réessayer')}</button></p>
        : zoneAllowed && <p className="text-sm text-emerald-700 dark:text-emerald-400 mt-3">{tr('● Dans le secteur du laveur{v0}', { v0: fee === 0 ? tr(' : déplacement compris') : fee !== undefined ? tr(' · déplacement ') + fee + ' €' : '' })}</p>)}
      {zoneOk && <>
        <div className="flex items-center justify-between mt-6 mb-2"><h3 className="text-sm font-medium">{tr('Jour')}</h3><button type="button" className="text-xs underline min-h-8" onClick={() => setChoixDateOuvert(v => !v)}>{choixDateOuvert ? tr('Fermer le calendrier') : tr('Calendrier')}</button></div>
        <div className="flex gap-2 overflow-x-auto pb-2 snap-x" aria-label={tr('Jours disponibles')}>
          {days.map(day => <button key={toDateStr(day)} type="button" aria-label={day.toLocaleDateString(loc, { weekday: 'long', day: 'numeric', month: 'long' })} aria-pressed={!!selectedDate && memeJour(day, selectedDate)}
            onClick={() => choisirJour(day)} className={'shrink-0 snap-start w-[58px] min-h-[64px] rounded-xl border text-center ' + (selectedDate && memeJour(day, selectedDate) ? 'bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900' : 'border-zinc-300 dark:border-zinc-700')}>
            <span className="block text-xs">{day.toLocaleDateString(loc, { weekday: 'short' })}</span><span className="block text-xl leading-tight font-bold">{day.getDate()}</span><span className="block text-[10px] opacity-60">{MONTH_NAMES[day.getMonth()]}</span>
          </button>)}
        </div>
        {!days.length && <p className="text-sm text-zinc-500">{tr('Aucun jour disponible pour le moment.')}</p>}
        {choixDateOuvert && <div className="my-3 p-3 border border-zinc-200 dark:border-zinc-700 rounded-xl">
          <div className="flex justify-between items-center mb-2"><button type="button" aria-label={tr('Mois précédent')} disabled={!moisPrecedentPossible} onClick={() => setMoisAffiche(m => new Date(m.getFullYear(), m.getMonth() - 1, 1))} className="w-11 h-11 disabled:opacity-30">←</button>
            <span className="text-sm font-semibold">{MOIS_LONGS[moisAffiche.getMonth()]} {moisAffiche.getFullYear()}</span><button type="button" aria-label={tr('Mois suivant')} disabled={!moisSuivantPossible} onClick={() => setMoisAffiche(m => new Date(m.getFullYear(), m.getMonth() + 1, 1))} className="w-11 h-11 disabled:opacity-30">→</button></div>
          <div className="grid grid-cols-7 gap-1">{ENTETES_SEMAINE.map((d, i) => <span key={i} className="text-center text-xs text-zinc-500">{d}</span>)}
            {grilleDuMois(moisAffiche).map((d, i) => d ? <button key={i} type="button" disabled={!estReservable(d)} onClick={() => choisirJour(d)} className="aspect-square rounded-lg text-sm disabled:opacity-25 hover:bg-zinc-100 dark:hover:bg-zinc-800">{d.getDate()}</button> : <span key={i} />)}
          </div>
        </div>}
        {selectedDate && <div className="mt-5">
          <h3 className="text-sm font-medium mb-3">{tr('Heure d’arrivée')}</h3>
          {fetchingSmarts ? <p role="status" className="text-sm text-zinc-500">{tr('Recherche des créneaux disponibles…')}</p> : requestError ? <p role="alert" className="text-sm text-red-600">{requestError} <button type="button" className="underline" onClick={() => setRetry(v => v + 1)}>{tr('Réessayer')}</button></p> : <>
            <div className="grid grid-cols-3 gap-2">{shownSlots.map(slot => {
              const smart = estAvantageux(slot)
              const amount = smart ? smartDiscountAmount(servicePrice, { type: smartDiscountType, value: smartDiscountValue }) : 0
              const chosen = selectedTime === slot
              return <button key={slot} type="button" aria-pressed={chosen} onClick={() => setSelectedTime(slot)} className={'min-h-[52px] rounded-xl border text-sm font-medium ' + (chosen ? 'bg-zinc-900 border-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900' : amount > 0 ? 'border-emerald-600/60 text-zinc-900 dark:text-zinc-100' : 'border-zinc-300 dark:border-zinc-700')}>
                <span className="block">{hourLabel(slot)}</span>{amount > 0 && <span className={'block text-[11px] ' + (chosen ? '' : 'text-emerald-700 dark:text-emerald-400')}>−{amount} €</span>}
              </button>
            })}</div>
            {slotsForDay.length > visibleSlots && <button type="button" onClick={() => setVisibleSlots(v => v + 12)} className="w-full text-sm underline min-h-11 mt-2">{tr('Voir plus d’horaires')}</button>}
            {!slotsForDay.length && <p className="text-sm text-zinc-500">{dureeTropLongue ? 'La prestation de ' + formatDureeFr(serviceDuration) + tr(' ne tient pas dans les horaires de ce jour. Choisissez une autre date.') : tr('Aucun créneau disponible ce jour. Choisissez une autre date.')}</p>}
            {smartSlotsInDay.length > 0 && smartDiscountValue > 0 && <p className="text-sm leading-relaxed text-zinc-500 dark:text-zinc-400 mt-4"><span className="text-emerald-700 dark:text-emerald-400 font-semibold">−{smartDiscountType === 'percent' ? smartDiscountValue + ' %' : smartDiscountValue + ' €'}</span> {tr(': ce jour-là, le laveur a déjà un rendez-vous tout près de chez vous. Moins de route pour lui, moins cher pour vous.')}</p>}
            {hasTravelFee && selectedTime && !fetchingTravelFee && fee === undefined && <p role="alert" className="text-sm text-red-600 mt-3">{tr('Impossible de calculer le déplacement.')} <button type="button" className="underline" onClick={() => setRetry(v => v + 1)}>{tr('Réessayer')}</button></p>}
          </>}
        </div>}
      </>}
    </>}
    </div></div>
    <BookingAction target={actionTarget} accent={accent} disabled={!canContinue} onClick={() => { if (canContinue && scheduledAt) onNext({ scheduled_at: scheduledAt, address: adresseEnvoyee, lieu: auCentre ? 'centre' : 'domicile', is_smart_slot: isSmart, smart_discount: discount, travel_fee: fee }) }}>{actionLabel}</BookingAction>
  </div>
}
