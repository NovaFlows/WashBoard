// Trajets d'une journée de laveur : quels horaires sont faisables depuis ses autres
// rendez-vous, et lesquels sont « avantageux » (un rendez-vous tout proche ce jour-là).
//
// Calculé ici, côté serveur, et jamais renvoyé tel quel : l'ancienne route
// `/api/slots/smart` renvoyait l'heure exacte de chaque rendez-vous et le temps de trajet
// vers l'adresse du client, de quoi retrouver où il habite en essayant des adresses
// (audit Claude Security, 2026-11-30, F4, F10 et F11). Le navigateur ne reçoit plus
// qu'un verdict par horaire. La réservation se sert du même calcul pour la remise :
// elle n'est plus fixée par le navigateur (F2 et F5).

import type { SupabaseClient } from '@supabase/supabase-js'
import { getMapsApiKey } from './googleMaps'
import { logger } from './logger'
import { dureeRdv, type SmartDiscount } from './pricing'
import { toutesLesLignes } from './supabase/toutesLesLignes'
import { derniereLocalisation, isSlotFeasible, isSlotInWindows, type FeasibilityConstraint, type TimeWindow } from './slots'
import { dateStrParis, minuitParisUTC } from './dateUtils'
import { quotaReservations } from './plan'
import { estVerrouillee, seuilsVerrouillage } from './reservationsVerrouillees'

type DmResponse = {
  status: string
  rows: { elements: { status: string; duration: { value: number } }[] }[]
}

export type AnalyseJournee = {
  contraintes: FeasibilityConstraint[]
  fenetres: TimeWindow[]
  remise: SmartDiscount
  /** Créneaux avantageux activés par le laveur. */
  actif: boolean
}

const FENETRE_MIN = 90

const vide = (remise: SmartDiscount, actif: boolean): AnalyseJournee => ({ contraintes: [], fenetres: [], remise, actif })

/** « YYYY-MM-DD » → la date portée par un `Date` local, comme le fait le formulaire. */
export function dateDuJour(date: string): Date {
  const [a, m, j] = date.split('-').map(Number)
  return new Date(a, m - 1, j)
}

/** Analyse la journée `date` (« YYYY-MM-DD », jour local du laveur) pour un client à `adresse`.
 *  `pourRemise` : seule la remise compte, rien n'est calculé si le laveur ne propose pas de
 *  créneau avantageux (pas d'appel Google pour rien). */
export async function analyserJournee(
  // Le client Supabase n'est pas typé dans ce projet (voir washerCourant).
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  admin: SupabaseClient<any, any, any>,
  washerId: string,
  adresse: string,
  date: string,
  fuseau: string,
  { pourRemise = false }: { pourRemise?: boolean } = {},
): Promise<AnalyseJournee> {
  const { data: washer, error: errWasher } = await admin
    .from('washers')
    .select('id, plan, grandfathered, created_at, subscription_status, trial_ends_at, subscription_ends_at, pro_offert_jusqu_au, smart_slot_enabled, smart_slot_radius_minutes, smart_slot_discount_type, smart_slot_discount_value, reservation_jour_meme, base_address')
    .eq('id', washerId)
    .single()
  if (errWasher) logger.error('slots.smart.washer.read_failed', { washerId }, errWasher)

  const remise: SmartDiscount = {
    type: washer?.smart_slot_discount_type === 'percent' ? 'percent' : 'fixed',
    value: Math.max(0, Number(washer?.smart_slot_discount_value ?? 0)),
  }
  const actif = washer?.smart_slot_enabled === true
  if (!washer || (pourRemise && !actif)) return vide(remise, actif)

  const lendemain = new Date(`${date}T12:00:00Z`)
  lendemain.setUTCDate(lendemain.getUTCDate() + 1)
  const { data: bookings, error: errBookings } = await toutesLesLignes((debut, fin) => admin
    .from('bookings')
    .select('scheduled_at, ends_at, address, vehicle_count, selected_addons, services(duration_minutes), created_at, saisie_par_laveur, facture_numero')
    .eq('washer_id', washerId)
    .neq('status', 'cancelled')
    .gte('scheduled_at', minuitParisUTC(date, fuseau).toISOString())
    .lt('scheduled_at', minuitParisUTC(lendemain.toISOString().slice(0, 10), fuseau).toISOString())
    .order('scheduled_at')
    .order('id')
    .range(debut, fin))
  if (errBookings) logger.error('slots.smart.bookings.read_failed', { washerId }, errBookings)

  // Un rendez-vous au-delà du quota de l'offre ne sert à rien ici : ni à la remise, ni au
  // trajet. Son heure et son adresse restent cachées au laveur tant qu'il n'a pas changé
  // d'offre (F4) ; la page de réservation le compte déjà comme une journée occupée.
  const seuils = await seuilsVerrouillage(admin, washer, quotaReservations(washer))
  const duJour = (bookings ?? []).filter(b => !estVerrouillee(b, seuils))

  // Durée figée sur le rendez-vous (`ends_at`, type de véhicule compris), sinon l'ancien calcul.
  const dureeBooking = (b: { scheduled_at: string; ends_at?: string | null; services: unknown; selected_addons: unknown; vehicle_count: number | null }) => {
    const svc = b.services as unknown as { duration_minutes: number } | null
    const addons = (b.selected_addons as { duration_minutes?: number }[] | null) ?? []
    return dureeRdv({ scheduled_at: b.scheduled_at, ends_at: b.ends_at, selected_addons: addons, vehicle_count: b.vehicle_count }, svc?.duration_minutes ?? 60)
  }

  // Réservation le jour même : le premier créneau ne vaut que si le laveur peut l'atteindre
  // depuis son dernier rendez-vous terminé, ou son adresse de départ.
  const origineJourMeme = (!pourRemise && washer.reservation_jour_meme && date === dateStrParis(new Date(), fuseau))
    ? derniereLocalisation(
        duJour.map(b => ({ scheduled_at: b.scheduled_at, durationMin: dureeBooking(b), address: b.address })),
        Date.now(),
        washer.base_address ?? null,
      )
    : null

  if (!duJour.length && !origineJourMeme) return vide(remise, actif)

  const apiKey = getMapsApiKey()
  if (!apiKey) {
    logger.error('slots.smart.no_api_key', {})
    return vide(remise, actif)
  }

  const adressesOrigine = [
    ...duJour.map(b => b.address),
    ...(origineJourMeme ? [origineJourMeme.address] : []),
  ]
  const origines = adressesOrigine.map(encodeURIComponent).join('|')
  const cible = encodeURIComponent(adresse)
  const base = `https://maps.googleapis.com/maps/api/distancematrix/json?mode=driving&key=${apiKey}`

  let dmToNew: DmResponse, dmFromNew: DmResponse
  try {
    const [r1, r2] = await Promise.all([
      fetch(`${base}&origins=${origines}&destinations=${cible}`),
      fetch(`${base}&origins=${cible}&destinations=${origines}`),
    ])
    ;[dmToNew, dmFromNew] = await Promise.all([r1.json(), r2.json()])
  } catch (e) {
    logger.error('slots.smart.distance_matrix_failed', {}, e)
    return vide(remise, actif)
  }
  if (dmToNew.status !== 'OK' || dmFromNew.status !== 'OK') {
    logger.error('slots.smart.google_status_not_ok', { statusToNew: dmToNew.status, statusFromNew: dmFromNew.status })
    return vide(remise, actif)
  }

  const contraintes: FeasibilityConstraint[] = duJour.map((b, i) => {
    const debut = new Date(b.scheduled_at).getTime()
    const toNew = dmToNew.rows[i]?.elements[0]
    const fromNew = dmFromNew.rows[0]?.elements[i]
    return {
      start: new Date(debut).toISOString(),
      end: new Date(debut + dureeBooking(b) * 60_000).toISOString(),
      travelToNew: toNew?.status === 'OK' ? toNew.duration.value : 0,
      travelFromNew: fromNew?.status === 'OK' ? fromNew.duration.value : 0,
    }
  })

  // Position de départ du jour même : un « rendez-vous » qui finit maintenant.
  if (origineJourMeme) {
    const toNew = dmToNew.rows[duJour.length]?.elements[0]
    if (toNew?.status === 'OK') {
      contraintes.push({ start: new Date(0).toISOString(), end: new Date().toISOString(), travelToNew: toNew.duration.value, travelFromNew: 0 })
    } else {
      logger.error('slots.smart.jour_meme.trajet_introuvable', { washerId })
    }
  }

  const fenetres: TimeWindow[] = []
  if (actif) {
    const rayon = (washer.smart_slot_radius_minutes ?? 15) * 60
    duJour.forEach((b, i) => {
      const toNew = dmToNew.rows[i]?.elements[0]
      if (toNew?.status !== 'OK' || toNew.duration.value > rayon) return
      const debut = new Date(b.scheduled_at).getTime()
      fenetres.push({
        start: new Date(debut - FENETRE_MIN * 60_000).toISOString(),
        end: new Date(debut + (dureeBooking(b) + FENETRE_MIN) * 60_000).toISOString(),
      })
    })
  }

  return { contraintes, fenetres, remise, actif }
}

/** Verdict par horaire : infaisable (trajet impossible) ou avantageux (remise). */
export function verdictsCreneaux(
  analyse: AnalyseJournee,
  jour: Date,
  heures: string[],
  dureeMin: number,
  fuseau: string,
  /** Laveurs disponibles (offre Business : employés compris) ; 1 sans équipe. */
  laveurs = 1,
): { infaisables: string[]; avantageux: string[] } {
  const infaisables: string[] = []
  const avantageux: string[] = []
  for (const h of heures) {
    if (!isSlotFeasible(h, jour, dureeMin, analyse.contraintes, laveurs, fuseau)) {
      infaisables.push(h)
      continue
    }
    if (analyse.actif && isSlotInWindows(h, jour, analyse.fenetres, fuseau)) avantageux.push(h)
  }
  return { infaisables, avantageux }
}
