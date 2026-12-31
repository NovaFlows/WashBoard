'use client'

import { type Dispatch, type SetStateAction, useState } from 'react'
import { dureeRdv } from '@/lib/pricing'
import { VEHICLE_LABELS } from '@/lib/vehicle-labels'
import { haversineKm, estimateTravelMinutes } from '@/lib/geo'
import { dateStrParis, formatHeure, instantSaisi, saisieDe, toDateStr } from '@/lib/dateUtils'
import { useFuseau } from '@/components/FuseauContext'
import { capaciteCreneau, effectiveTeamSize } from '@/lib/slots'
import { centreParAdresse, lieuParDefaut, type CentreAutoPublic, type Lieu } from '@/lib/centreAuto'
import type { Booking, Unavailability, ServiceFull, Category } from '@/components/dashboard/calendrierTypes'
import { prestationDuDevis, type PlanificationDevis } from '@/lib/devisVersAgenda'
import { isValidPhone } from '@/lib/phone'
import { autresOptionsAEnvoyer, dureeAvecOptions, optionsChoisies, refusAutresOptions, type AutreOption } from '@/lib/optionsRendezVousManuel'

export const VEHICLE_TYPES = [
  { value: 'citadine',    label: 'Citadine' },
  { value: 'berline',     label: 'Berline' },
  { value: 'SUV',         label: 'SUV / 4x4' },
  { value: 'utilitaire',  label: 'Utilitaire / Van' },
  { value: 'camping-car', label: 'Camping-car' },
  { value: 'camion',      label: 'Camion' },
  { value: 'moto',        label: 'Moto' },
  { value: 'scooter',     label: 'Scooter' },
  { value: 'velo',        label: 'Vélo / Trottinette' },
]

export type ManualBooking = {
  service_id: string
  vehicle_type: string
  vehicle_count: number
  booked_price: number
  date: string
  time: string
  client_name: string
  client_email: string
  client_phone: string
  address: string
  /** 'centre' : au centre auto du laveur, à son adresse (lib/centreAuto.ts). */
  lieu: Lieu
  /** Plusieurs centres : adresse de celui choisi (le premier si vide). */
  centre?: string
  lat: number | null
  lng: number | null
  is_professional: boolean
  company_name: string
  siret: string
  billing_address: string
  notes: string
  status: 'pending' | 'confirmed'
  /** Options cochées de la prestation (clés `cleOption`), vidées quand la prestation change. */
  options: string[]
  /** « Autre option » : nom et prix libres (lib/optionsRendezVousManuel.ts). */
  autres_options: AutreOption[]
}

/** Lieu et adresse envoyés pour un rendez-vous saisi par le laveur. Au centre, l'adresse est
 *  celle du centre (le serveur l'impose de toute façon), sans coordonnées. Sans centre
 *  proposé, toujours à domicile. */
export function lieuDuRendezVous(
  m: Pick<ManualBooking, 'lieu' | 'address' | 'lat' | 'lng' | 'centre'>,
  centreAuto: CentreAutoPublic | null,
): { lieu: Lieu; address: string; lat: number | null; lng: number | null } {
  if (m.lieu === 'centre' && centreAuto) return { lieu: 'centre', address: centreParAdresse(centreAuto, m.centre).adresse, lat: null, lng: null }
  return { lieu: 'domicile', address: m.address, lat: m.lat, lng: m.lng }
}

/** Ce qui manque côté client (nom, téléphone, adresse), ou `null`. L'email est facultatif : un
 *  rendez-vous pris par téléphone n'en a pas toujours — le client ne reçoit alors simplement aucun
 *  email (confirmation, facture, avis, relance par email). */
export function refusClientRendezVous(
  m: Pick<ManualBooking, 'client_name' | 'client_phone' | 'lieu' | 'address' | 'lat' | 'lng' | 'centre'>,
  centreAuto: CentreAutoPublic | null,
): string | null {
  if (!m.client_name.trim()) return 'Nom du client requis'
  if (!m.client_phone.trim()) return 'Téléphone du client requis'
  // Le champ téléphone livre un numéro canonique ; un texte libre (ancien devis) qu'il ne sait pas lire est refusé ici, pas en base.
  if (!isValidPhone(m.client_phone)) return 'Numéro de téléphone du client invalide'
  const { lieu, address } = lieuDuRendezVous(m, centreAuto)
  if (lieu !== 'centre' && !address.trim()) return 'Adresse requise'
  return null
}

/** Numéro d'entreprise mal formé (il reste facultatif), ou `null`. */
export function refusSiretRendezVous(m: Pick<ManualBooking, 'is_professional' | 'siret'>): string | null {
  if (m.is_professional && m.siret && !/^(\d{14}|[01]\d{9}|CHE\d{9})$/.test(m.siret)) {
    return 'SIRET (14 chiffres), numéro BCE belge (10 chiffres) ou numéro IDE suisse (CHE + 9 chiffres) invalide'
  }
  return null
}

/**
 * Ajout manuel de rendez-vous (le bouton « Ajouter un RDV » de v1, le « + »
 * de la maquette v2) : validation, contrôle de disponibilité (capacité
 * d'équipe restante compte tenu des congés), avertissement de faisabilité
 * (trajet trop court entre deux jobs) non bloquant, puis création.
 *
 * Consommé par `CalendrierDashboardV2.tsx`, qui ne garde que la présentation (le
 * formulaire qui affiche ces états et appelle ces fonctions). Fortement couplé à
 * la liste complète des rendez-vous, des services et des congés.
 */
export function useRendezVousManuel({
  bookings,
  setBookings,
  unavailabilities,
  teamSize,
  services,
  categories,
  washerId,
  centreAuto = null,
  onCree,
}: {
  bookings: Booking[]
  setBookings: Dispatch<SetStateAction<Booking[]>>
  unavailabilities: Unavailability[]
  teamSize: number
  services: ServiceFull[]
  categories: Category[]
  washerId: string
  /** Centre auto proposé sur la page de réservation : `null` = à domicile seulement. */
  centreAuto?: CentreAutoPublic | null
  /** Appelé une fois, après l'ajout du rendez-vous à la liste (jamais en cas
   *  d'erreur ni d'avertissement de faisabilité en attente). Facultatif : v1
   *  ne le passe pas, son comportement reste donc strictement celui d'avant.
   *  Sert à l'agenda v2 pour se placer sur le jour du rendez-vous créé. */
  onCree?: (booking: Booking) => void
}) {
  const fuseau = useFuseau()
  // Types disponibles pour une prestation = types de sa catégorie qu'elle propose
  function serviceTypes(serviceId: string): { id: string; name: string }[] {
    const svc = services.find(s => s.id === serviceId)
    if (!svc) return []
    const cat = categories.find(c => c.id === svc.category_id)
    const catTypes = cat?.types ?? []
    const filtered = catTypes.filter(t => svc.vehicle_types.includes(t.id))
    return filtered.length > 0 ? filtered : catTypes
  }
  function typeName(serviceId: string, typeId: string): string {
    return serviceTypes(serviceId).find(t => t.id === typeId)?.name ?? VEHICLE_LABELS[typeId] ?? typeId
  }

  const emptyManual = (): ManualBooking => {
    // L'heure pleine qui suit, dans le fuseau du laveur (pas celui de l'appareil).
    const now = new Date(Math.floor(Date.now() / 3_600_000) * 3_600_000 + 3_600_000)
    const proposee = saisieDe(now, fuseau)
    const firstService = services[0]?.id ?? ''
    return {
      service_id: firstService,
      vehicle_type: serviceTypes(firstService)[0]?.id ?? 'citadine',
      vehicle_count: 1,
      booked_price: services[0]?.price ?? 0,
      date: proposee.date,
      time: proposee.heure,
      client_name: '', client_email: '', client_phone: '', address: '', lieu: lieuParDefaut(centreAuto), lat: null, lng: null,
      is_professional: false, company_name: '', siret: '', billing_address: '',
      notes: '', status: 'confirmed',
      options: [], autres_options: [],
    }
  }

  const [manualModal,       setManualModal]       = useState<ManualBooking | null>(null)
  const [manualSaving,      setManualSaving]      = useState(false)
  const [manualErr,         setManualErr]         = useState<string | null>(null)
  const [feasibilityWarn,   setFeasibilityWarn]   = useState<string | null>(null)
  const [overrideFeasibility, setOverrideFeasibility] = useState(false)

  function openManualModal(date?: Date) {
    const m = emptyManual()
    if (date) m.date = toDateStr(date)
    setManualModal(m)
    setManualErr(null)
    setFeasibilityWarn(null)
    setOverrideFeasibility(false)
  }

  /** Un devis accepté : le formulaire s'ouvre rempli avec ce que le devis sait, jour et heure à choisir. */
  function openManualFromDevis(p: PlanificationDevis) {
    const m = emptyManual()
    const choix = prestationDuDevis(p.designation, services, serviceTypes)
    if (choix) {
      m.service_id = choix.service_id
      m.vehicle_type = choix.vehicle_type
      const svc = services.find(s => s.id === choix.service_id)
      if (svc) m.booked_price = svc.vehicle_price_overrides?.[choix.vehicle_type] ?? svc.price
    }
    // Le serveur ne garde un prix tapé que s'il est plus bas que le prix calculé (c'est alors une
    // remise) : plus haut, le devis reste dans la note.
    if (p.prix > 0 && p.prix < m.booked_price) m.booked_price = p.prix
    m.client_name = p.client_name
    m.client_phone = p.client_phone
    m.client_email = p.client_email
    m.address = p.address
    m.is_professional = p.is_professional
    m.company_name = p.company_name
    m.notes = p.notes
    setManualModal(m)
    setManualErr(null)
    setFeasibilityWarn(null)
    setOverrideFeasibility(false)
  }

  function updateManual<K extends keyof ManualBooking>(key: K, value: ManualBooking[K]) {
    setManualModal(prev => {
      if (!prev) return prev
      const next = { ...prev, [key]: value }
      // Changement de prestation : réinitialise le type sur le 1er type de sa catégorie
      if (key === 'service_id') {
        next.vehicle_type = serviceTypes(next.service_id)[0]?.id ?? ''
        // Les options appartiennent à la prestation ; les « autres options » (libres) restent.
        next.options = []
      }
      // Recalcul prix automatique si service ou count change
      if (key === 'service_id' || key === 'vehicle_count' || key === 'vehicle_type') {
        const svc = services.find(s => s.id === next.service_id)
        if (svc) {
          const unitPrice = svc.vehicle_price_overrides?.[next.vehicle_type] ?? svc.price
          next.booked_price = unitPrice * next.vehicle_count
        }
      }
      return next
    })
  }

  async function submitManualBooking(forceOverride = false) {
    if (!manualModal) return
    setManualErr(null)
    const refusClient = refusClientRendezVous(manualModal, centreAuto)
    if (refusClient) { setManualErr(refusClient); return }
    const { lieu, address, lat, lng } = lieuDuRendezVous(manualModal, centreAuto)
    const auCentre = lieu === 'centre'
    if (!manualModal.service_id) { setManualErr('Sélectionnez une prestation'); return }
    const refusSiret = refusSiretRendezVous(manualModal)
    if (refusSiret) { setManualErr(refusSiret); return }
    const refusAutres = refusAutresOptions(manualModal.autres_options)
    if (refusAutres) { setManualErr(refusAutres); return }

    // ── Vérification de disponibilité ──────────────────────────────────────
    const selectedStart = instantSaisi(manualModal.date, manualModal.time, fuseau)
    const svcCheck      = services.find(s => s.id === manualModal.service_id)
    // Durée propre au type de véhicule choisi, options comprises (même règle que le serveur, qui fige `ends_at`).
    const durationMs    = dureeAvecOptions(svcCheck, manualModal) * 60_000
    // Options cochées, rattachées au véhicule comme sur la page de réservation ; autres options à part.
    const options       = optionsChoisies(svcCheck, manualModal.options)
    const autres        = autresOptionsAEnvoyer(manualModal.autres_options)
    const selectedEnd   = new Date(selectedStart.getTime() + durationMs)
    const dayStr        = manualModal.date

    // Taille d'équipe effective : congés partiels et plages horaires bloquées
    const effectiveTeam = capaciteCreneau(teamSize, unavailabilities, dayStr, manualModal.time, durationMs / 60_000)

    if (effectiveTeamSize(teamSize, unavailabilities, dayStr) === 0) {
      setManualErr("Impossible — toute l'équipe est en congés ce jour-là")
      return
    }
    if (effectiveTeam === 0) {
      setManualErr('Impossible — cette plage horaire est bloquée dans tes disponibilités')
      return
    }

    // Compter les RDV non-annulés qui se chevauchent avec ce créneau
    const overlapping = bookings.filter(b => {
      if (b.status === 'cancelled') return false
      const bStart = new Date(b.scheduled_at).getTime()
      const bEnd   = bStart + dureeRdv(b) * 60_000
      return bStart < selectedEnd.getTime() && bEnd > selectedStart.getTime()
    })

    if (overlapping.length >= effectiveTeam) {
      setManualErr(
        `Créneau complet — ${overlapping.length}/${effectiveTeam} laveur${effectiveTeam > 1 ? 's' : ''} déjà occupé${effectiveTeam > 1 ? 's' : ''} à cet horaire`
      )
      return
    }

    // ── Vérification de faisabilité (avertissement non bloquant) ───────────
    if (!overrideFeasibility && !forceOverride) {
      const WINDOW_MS = 75 * 60_000 // RDV dans la fenêtre ±75 min
      const sameDayActive = bookings.filter(b => b.status !== 'cancelled' && dateStrParis(new Date(b.scheduled_at), fuseau) === manualModal.date)
      let warning: string | null = null

      for (const b of sameDayActive) {
        const bStart  = new Date(b.scheduled_at).getTime()
        const bEnd    = bStart + dureeRdv(b) * 60_000
        const newStart = selectedStart.getTime()
        const newEnd   = selectedEnd.getTime()

        // RDV qui finit juste avant le nouveau
        if (bEnd <= newStart && newStart - bEnd < WINDOW_MS) {
          const gapMin = Math.round((newStart - bEnd) / 60_000)
          if (lat && lng && b.lat && b.lng) {
            const km      = haversineKm(b.lat, b.lng, lat, lng)
            const travelMin = estimateTravelMinutes(km)
            if (travelMin > gapMin) {
              warning = `RDV précédent se termine à ${formatHeure(new Date(bEnd), fuseau)} à "${b.address.split(',')[0]}" — trajet estimé ~${travelMin} min pour ~${Math.round(km)} km, mais seulement ${gapMin} min disponibles.`
              break
            }
          } else if (gapMin < 15) {
            warning = `RDV précédent se termine à ${formatHeure(new Date(bEnd), fuseau)} — seulement ${gapMin} min d'écart, vérifiez que le trajet est faisable.`
            break
          }
        }

        // RDV qui commence juste après le nouveau
        if (bStart >= newEnd && bStart - newEnd < WINDOW_MS) {
          const gapMin = Math.round((bStart - newEnd) / 60_000)
          if (lat && lng && b.lat && b.lng) {
            const km      = haversineKm(lat, lng, b.lat, b.lng)
            const travelMin = estimateTravelMinutes(km)
            if (travelMin > gapMin) {
              warning = `RDV suivant débute à ${formatHeure(new Date(bStart), fuseau)} à "${b.address.split(',')[0]}" — trajet estimé ~${travelMin} min pour ~${Math.round(km)} km, mais seulement ${gapMin} min disponibles.`
              break
            }
          } else if (gapMin < 15) {
            warning = `RDV suivant démarre à ${formatHeure(new Date(bStart), fuseau)} — seulement ${gapMin} min d'écart, vérifiez que le trajet est faisable.`
            break
          }
        }
      }

      if (warning) {
        setFeasibilityWarn(warning)
        setManualSaving(false)
        return
      }
    }
    setFeasibilityWarn(null)
    // ───────────────────────────────────────────────────────────────────────

    const scheduled_at = selectedStart.toISOString()
    setManualSaving(true)

    const res = await fetch('/api/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        // Dit explicitement que CE rendez-vous vient de l'agenda, pas du
        // formulaire public — la session seule ne suffit plus à le prouver
        // côté serveur (voir le commentaire sur `isOwner` dans la route).
        saisie_par_laveur: true,
        washer_id:       washerId,
        service_id:      manualModal.service_id,
        vehicle_type:    manualModal.vehicle_type,
        vehicle_count:   manualModal.vehicle_count,
        vehicles_detail: [{
          type:       manualModal.vehicle_type,
          count:      manualModal.vehicle_count,
          unit_price: (() => { const s = services.find(s => s.id === manualModal.service_id); return s ? (s.vehicle_price_overrides?.[manualModal.vehicle_type] ?? s.price) : 0 })(),
          label:      typeName(manualModal.service_id, manualModal.vehicle_type),
          ...(options.length > 0 ? { addons: options } : {}),
        }],
        ...(autres.length > 0 ? { selected_addons: autres } : {}),
        booked_price:    manualModal.booked_price,
        address,
        ...(auCentre ? { lieu: 'centre' } : {}),
        scheduled_at,
        client_name:     manualModal.client_name,
        client_email:    manualModal.client_email.trim(),
        client_phone:    manualModal.client_phone,
        lat:             lat ?? undefined,
        lng:             lng ?? undefined,
        is_professional: manualModal.is_professional,
        company_name:    manualModal.company_name || undefined,
        siret:           manualModal.siret || undefined,
        billing_address: manualModal.billing_address || undefined,
        is_smart_slot:   false,
        smart_discount:  0,
        ...(manualModal.notes.trim() ? { notes: manualModal.notes.trim() } : {}),
      }),
    })
    const json = await res.json()
    if (!res.ok) { setManualErr(json.error ?? 'Erreur lors de la création'); setManualSaving(false); return }

    // Ajoute le RDV à l'état local
    const svc = services.find(s => s.id === manualModal.service_id)
    const newBooking: Booking = {
      id:           json.data.id,
      client_name:  manualModal.client_name,
      client_email: manualModal.client_email,
      client_phone: manualModal.client_phone,
      address,
      lieu,
      lat,
      lng,
      scheduled_at,
      // Même durée que celle figée par le serveur (type de véhicule compris).
      ends_at:      new Date(new Date(scheduled_at).getTime() + durationMs).toISOString(),
      status:       manualModal.status,
      notes:        manualModal.notes || null,
      is_smart_slot: false,
      smart_discount: 0,
      // Le prix retenu par le serveur : le prix tapé n'est gardé que s'il baisse le prix calculé.
      booked_price:    typeof json.data.booked_price === 'number' ? json.data.booked_price : manualModal.booked_price,
      remise_laveur:   Number(json.data.remise_laveur ?? 0),
      saisie_par_laveur: true,
      // Options telles que le serveur les a enregistrées (l'identifiant d'une autre option est refait là-bas).
      selected_addons: Array.isArray(json.data.selected_addons) && json.data.selected_addons.length > 0 ? json.data.selected_addons : null,
      travel_fee:      null,
      vehicle_count:   manualModal.vehicle_count,
      vehicles_detail: Array.isArray(json.data.vehicles_detail) && json.data.vehicles_detail.length > 0
        ? json.data.vehicles_detail
        : [{ type: manualModal.vehicle_type, count: manualModal.vehicle_count, unit_price: svc ? (svc.vehicle_price_overrides?.[manualModal.vehicle_type] ?? svc.price) : 0, label: typeName(manualModal.service_id, manualModal.vehicle_type), ...(options.length > 0 ? { addons: options } : {}) }],
      // La catégorie est reconstituée ici : ce rendez-vous est ajouté à la liste
      // sans repasser par le serveur, il n'a donc pas la jointure. Sans ça, un
      // rendez-vous créé à la main serait le seul à ne pas afficher son type.
      services:        svc ? {
        name: svc.name, price: svc.price, duration_minutes: svc.duration_minutes,
        service_categories: categories.find(c => c.id === svc.category_id)
          ? { name: categories.find(c => c.id === svc.category_id)!.name }
          : null,
      } : null,
    }
    // Applique toujours le statut choisi (l'API crée en 'pending' par défaut)
    await fetch(`/api/bookings/${json.data.id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: manualModal.status }),
    })
    setBookings(prev => [...prev, newBooking].sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at)))
    setManualModal(null)
    setManualSaving(false)
    onCree?.(newBooking)
  }

  return {
    manualModal, setManualModal,
    manualSaving, manualErr, setManualErr,
    feasibilityWarn, setFeasibilityWarn,
    overrideFeasibility, setOverrideFeasibility,
    openManualModal, openManualFromDevis, updateManual, submitManualBooking,
    serviceTypes, typeName,
  }
}
