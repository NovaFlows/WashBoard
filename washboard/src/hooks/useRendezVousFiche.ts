'use client'

import { type Dispatch, type SetStateAction, useState } from 'react'
import { useRouter } from 'next/navigation'
import { instantSaisi, saisieDe } from '@/lib/dateUtils'
import { useFuseau } from '@/components/FuseauContext'
import { capaciteCreneau, effectiveTeamSize } from '@/lib/slots'
import { effectiveDuration, addonsDuration } from '@/lib/pricing'
import type { Booking, Unavailability } from '@/components/dashboard/calendrierTypes'

export type FactureMessage = { id: string; texte: string; completer: boolean }

/**
 * Fiche de rendez-vous ACTIONNABLE : changer de statut, reprogrammer, écrire
 * une note, émettre une facture.
 *
 * Extrait de `CalendrierDashboardV1.tsx` pendant le sous-lot 2 de la passe 7
 * (Agenda) de la refonte 2026, pour que v1 ET v2 la partagent au lieu d'en
 * dupliquer ~400 lignes fortement couplées à la liste complète des
 * rendez-vous et des congés (chevauchement, capacité d'équipe restante).
 *
 * Comportement INCHANGÉ par rapport à l'original — même requêtes, mêmes
 * conditions, mêmes messages d'erreur. Seule la présentation (le JSX qui
 * affiche ces états et appelle ces fonctions) diverge entre
 * `CalendrierDashboardV1.tsx` et `CalendrierDashboardV2.tsx`.
 *
 * Ne gère PAS l'ouverture depuis `?rdv=<id>` (lien de notification) : cette
 * partie reste propre à chaque écran, parce qu'elle doit aussi positionner
 * la navigation du calendrier (mois/semaine/jour en v1, jour seul en v2) —
 * seul « ouvrir la fiche » une fois le bon rendez-vous trouvé passe par ce
 * hook, via `openBooking`.
 */
export function useRendezVousFiche({
  bookings,
  setBookings,
  unavailabilities,
  teamSize,
}: {
  bookings: Booking[]
  setBookings: Dispatch<SetStateAction<Booking[]>>
  unavailabilities: Unavailability[]
  teamSize: number
}) {
  const fuseau = useFuseau()
  const router = useRouter()

  const [selected, setSelected] = useState<Booking | null>(null)
  const [updating, setUpdating] = useState(false)
  const [editNotes, setEditNotes] = useState('')
  const [notesSaving, setNotesSaving] = useState(false)

  // Reprogrammation (modifier date/heure d'un RDV existant)
  const [rescheduling, setRescheduling] = useState(false)
  const [editDate, setEditDate] = useState('')
  const [editTime, setEditTime] = useState('')
  const [rescheduleSaving, setRescheduleSaving] = useState(false)
  const [rescheduleErr, setRescheduleErr] = useState<string | null>(null)

  // Fenêtre « Avez-vous fait ce rendez-vous ? », pour un créneau déjà passé.
  const [clotureDemandee, setClotureDemandee] = useState(false)
  const [factureEnCours, setFactureEnCours] = useState(false)
  const [factureMsg, setFactureMsg] = useState<FactureMessage | null>(null)

  function openBooking(b: Booking) {
    setSelected(b)
    setEditNotes(b.notes ?? '')
    setRescheduling(false)
    setRescheduleErr(null)
  }

  function startReschedule(b: Booking) {
    // Jour et heure dans le fuseau du laveur, comme l'affichage de la fiche.
    const saisie = saisieDe(new Date(b.scheduled_at), fuseau)
    setEditDate(saisie.date)
    setEditTime(saisie.heure)
    setRescheduleErr(null)
    setRescheduling(true)
  }

  /**
   * Déplace un rendez-vous à un nouveau début (même durée), avec les vérifications de la fiche : congés, plage
   * bloquée, capacité de l'équipe, et, pour un rendez-vous attribué, laveur déjà pris sur ce créneau.
   * Rend `null` si c'est fait, sinon le message à montrer. Partagée par le formulaire « Modifier l'heure » et par le
   * glisser-déposer de l'agenda : une seule règle.
   */
  async function deplacerRendezVous(b: Booking, newStart: Date): Promise<string | null> {
    if (isNaN(newStart.getTime())) return 'Date ou heure invalide'
    // Jour et heure dans le fuseau du laveur, comme l'affichage de l'agenda.
    const { date: dayStr, heure } = saisieDe(newStart, fuseau)

    const durationMin = effectiveDuration((b.services?.duration_minutes ?? 60) + addonsDuration(b.selected_addons), b.vehicle_count)
    const newEnd      = new Date(newStart.getTime() + durationMin * 60_000)

    // Capacité de l'équipe sur ce créneau (congés partiels, plages horaires bloquées)
    const effectiveTeam = capaciteCreneau(teamSize, unavailabilities, dayStr, heure, durationMin)
    if (effectiveTeamSize(teamSize, unavailabilities, dayStr) === 0) return "Toute l'équipe est en congés ce jour-là"
    if (effectiveTeam === 0) return 'Cette plage horaire est bloquée dans tes disponibilités'

    // RDV qui se chevauchent (hors le RDV courant et les annulés)
    const overlapping = bookings.filter(o => {
      if (o.id === b.id || o.status === 'cancelled') return false
      const bStart = new Date(o.scheduled_at).getTime()
      const bEnd   = bStart + effectiveDuration((o.services?.duration_minutes ?? 60) + addonsDuration(o.selected_addons), o.vehicle_count) * 60_000
      return bStart < newEnd.getTime() && bEnd > newStart.getTime()
    })
    if (overlapping.length >= effectiveTeam) {
      return `Créneau complet — ${overlapping.length}/${effectiveTeam} laveur${effectiveTeam > 1 ? 's' : ''} déjà occupé${effectiveTeam > 1 ? 's' : ''} à cet horaire`
    }
    // Un laveur ne fait pas deux rendez-vous en même temps (offre Business) : même règle que l'attribution.
    if (b.assigned_member_id && overlapping.some(o => o.assigned_member_id === b.assigned_member_id)) {
      return 'Ce laveur est déjà occupé à cet horaire.'
    }

    const scheduled_at = newStart.toISOString()
    const res = await fetch(`/api/bookings/${b.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scheduled_at }),
    })
    if (!res.ok) {
      const json = await res.json().catch(() => ({}))
      return json.error ?? 'Erreur lors de la modification'
    }
    setBookings(prev => prev.map(x => x.id === b.id ? { ...x, scheduled_at } : x)
      .sort((x, y) => x.scheduled_at.localeCompare(y.scheduled_at)))
    setSelected(prev => prev && prev.id === b.id ? { ...prev, scheduled_at } : prev)
    return null
  }

  async function saveReschedule() {
    if (!selected) return
    setRescheduleErr(null)
    const newStart = instantSaisi(editDate, editTime, fuseau)
    setRescheduleSaving(true)
    try {
      const erreur = await deplacerRendezVous(selected, newStart)
      if (erreur) setRescheduleErr(erreur)
      else setRescheduling(false)
    } finally {
      setRescheduleSaving(false)
    }
  }

  // `closedLate` : clôturé après coup, comme sur l'accueil — le rendez-vous
  // porte alors « Délai dépassé » plutôt que « Terminé ».
  // `montantEncaisse` : ce que le client a payé, donné à la clôture (ConfirmerClotureV2).
  async function updateStatus(id: string, status: string, closedLate?: boolean, montantEncaisse?: number) {
    setUpdating(true)
    try {
      const res = await fetch(`/api/bookings/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status,
          ...(closedLate !== undefined ? { closed_late: closedLate } : {}),
          ...(montantEncaisse !== undefined ? { montant_encaisse: montantEncaisse } : {}),
        }),
      })
      if (res.ok) {
        // Passer en « Terminé » émet la facture : on récupère son numéro pour
        // proposer le téléchargement sans recharger la page.
        const maj = await res.json().catch(() => null) as { facture_numero?: string | null; booked_price?: number | null; smart_discount?: number | null } | null
        const facture = maj?.facture_numero ? { facture_numero: maj.facture_numero } : {}
        // `closed_late` suit le statut en mémoire : sans lui, le badge
        // « Délai dépassé » n'apparaissait qu'après rechargement de la page.
        // Le serveur a pu réécrire le prix (montant encaissé différent du prévu) : on reprend
        // ce qu'il renvoie plutôt que de recalculer ici.
        const prix = maj && typeof (maj as { booked_price?: unknown }).booked_price === 'number'
          ? { booked_price: (maj as { booked_price: number }).booked_price, smart_discount: (maj as { smart_discount?: number }).smart_discount ?? 0 }
          : {}
        const champs = {
          status: status as Booking['status'],
          ...facture,
          ...prix,
          ...(closedLate !== undefined ? { closed_late: closedLate } : {}),
        }
        setBookings(prev => prev.map(b => b.id === id ? { ...b, ...champs } : b))
        setSelected(prev => prev?.id === id ? { ...prev, ...champs } : prev)
        // La grille/liste de CET écran est déjà à jour via `setBookings`, mais
        // sans ceci l'accueil, lui, resterait périmé tant qu'on ne le
        // rechargerait pas — les deux écrans ont chacun leur propre état,
        // `router.refresh()` invalide le cache pour la suite.
        router.refresh()
      }
    } finally {
      setUpdating(false)
    }
  }

  /** Émission à la demande, pour un rendez-vous terminé avant que les
   *  informations de facturation soient remplies. */
  async function emettreFactureManuelle(id: string) {
    setFactureEnCours(true)
    setFactureMsg(null)
    try {
      const res = await fetch(`/api/bookings/${id}/facture`, { method: 'POST' })
      const json = await res.json().catch(() => ({})) as { numero?: string; error?: string }
      if (res.ok && json.numero) {
        const facture = { facture_numero: json.numero }
        setBookings(prev => prev.map(b => b.id === id ? { ...b, ...facture } : b))
        setSelected(prev => prev?.id === id ? { ...prev, ...facture } : prev)
      } else {
        setFactureMsg({ id, texte: json.error ?? 'L\'émission de la facture a échoué.', completer: res.status === 422 })
      }
    } finally {
      setFactureEnCours(false)
    }
  }

  async function saveNotes() {
    if (!selected) return
    setNotesSaving(true)
    try {
      const res = await fetch(`/api/bookings/${selected.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notes: editNotes }),
      })
      if (res.ok) {
        setBookings(prev => prev.map(b => b.id === selected.id ? { ...b, notes: editNotes } : b))
        setSelected(prev => prev ? { ...prev, notes: editNotes } : prev)
      }
    } finally {
      setNotesSaving(false)
    }
  }

  /** Prix changé par une remise du laveur (LigneRemiseV2) : la liste et la fiche suivent. */
  function majPrix(id: string, champs: { booked_price: number; remise_laveur: number }) {
    setBookings(prev => prev.map(b => b.id === id ? { ...b, ...champs } : b))
    setSelected(prev => prev?.id === id ? { ...prev, ...champs } : prev)
  }

  /** Prestation ajoutée ou retirée (LignePrestationsV2) : prix, véhicules, options et fin suivent. */
  function majPrestations(id: string, champs: Pick<Booking, 'booked_price' | 'vehicles_detail' | 'selected_addons' | 'ends_at'>) {
    setBookings(prev => prev.map(b => b.id === id ? { ...b, ...champs } : b))
    setSelected(prev => prev?.id === id ? { ...prev, ...champs } : prev)
  }

  /** Délai d'acompte prolongé (LigneAcompteV2) : le rendez-vous, rétabli s'il était annulé faute de paiement. */
  function majAcompte(id: string, champs: { status: 'pending' | 'cancelled' | 'confirmed' | 'done'; acompte_echeance: string | null }) {
    setBookings(prev => prev.map(b => b.id === id ? { ...b, ...champs } : b))
    setSelected(prev => prev?.id === id ? { ...prev, ...champs } : prev)
  }

  return {
    selected, setSelected, openBooking,
    updating, majPrix, majAcompte, majPrestations,
    editNotes, setEditNotes, notesSaving, saveNotes,
    rescheduling, setRescheduling, startReschedule, deplacerRendezVous,
    editDate, setEditDate, editTime, setEditTime, rescheduleSaving, rescheduleErr, saveReschedule,
    updateStatus,
    clotureDemandee, setClotureDemandee,
    factureEnCours, factureMsg, emettreFactureManuelle,
  }
}
