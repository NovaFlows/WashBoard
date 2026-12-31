// Options d'un rendez-vous saisi par le laveur (« Nouveau rendez-vous », 2026-12-31) : un laveur
// Starter ne pouvait pas ajouter les options de sa prestation à un rendez-vous pris par téléphone.
//
// Deux sortes d'options :
// - celles de la prestation (son catalogue) : cochées, rattachées au véhicule comme sur la page de
//   réservation, donc comptées pour chaque véhicule, durée comprise ;
// - « Autre option » : un nom et un prix libres, rangés comme un supplément (lib/supplement.ts) :
//   comptée une fois, sans durée. Le serveur la relit (`supplementsALaSaisie`).

import { addonsDuration, vehicleDuration, vehiclePrice } from '@/lib/pricing'
import { montantNombre } from '@/lib/depenses'
import { MAX_SUPPLEMENTS, MOTIF_MAX, PREFIXE_SUPPLEMENT } from '@/lib/supplement'
import type { ServiceAddon } from '@/types'

export { MAX_SUPPLEMENTS as MAX_AUTRES_OPTIONS, MOTIF_MAX as NOM_AUTRE_OPTION_MAX }

/** Une « Autre option » en cours de saisie : le prix reste du texte (« 12, » n'est pas encore un nombre). */
export type AutreOption = { cle: string; nom: string; prix: string }

type ServiceAvecOptions = {
  price: number
  duration_minutes: number
  vehicle_price_overrides?: Record<string, number> | null
  vehicle_duration_overrides?: Record<string, number> | null
  addons?: ServiceAddon[] | null
}

type Choix = { vehicle_type: string; vehicle_count: number; options: string[]; autres_options: AutreOption[] }

/** Clé d'une option du catalogue : son identifiant, ou son nom pour les plus anciennes. */
export function cleOption(a: { id?: string | null; label?: string | null }): string {
  return String(a.id || a.label || '')
}

/** Options proposées par la prestation, sans les lignes vides. */
export function optionsDuService(svc: ServiceAvecOptions | null | undefined): ServiceAddon[] {
  return (Array.isArray(svc?.addons) ? svc.addons : []).filter(a => a && typeof a.label === 'string' && a.label.trim() && cleOption(a))
}

/** Options cochées, dans l'ordre du catalogue, au prix et à la durée du catalogue. */
export function optionsChoisies(svc: ServiceAvecOptions | null | undefined, cles: readonly string[]): ServiceAddon[] {
  const voulues = new Set(cles)
  return optionsDuService(svc)
    .filter(a => voulues.has(cleOption(a)))
    .map(a => ({
      id: cleOption(a),
      label: a.label,
      price: Math.max(0, Number(a.price) || 0),
      category: typeof a.category === 'string' ? a.category : '',
      ...(typeof a.duration_minutes === 'number' && a.duration_minutes > 0 ? { duration_minutes: a.duration_minutes } : {}),
    }))
}

const remplie = (o: AutreOption) => o.nom.trim() !== '' || o.prix.trim() !== ''

/** Ce qui ne va pas dans les « Autres options » (une ligne laissée vide est ignorée), ou `null`. */
export function refusAutresOptions(lignes: readonly AutreOption[]): string | null {
  for (const o of lignes.filter(remplie)) {
    if (!o.nom.trim()) return 'Indiquez le nom de l’autre option'
    if (o.nom.trim().length > MOTIF_MAX) return 'Nom de l’option trop long'
    if (!(montantNombre(o.prix) > 0)) return 'Indiquez le prix de l’autre option'
  }
  return null
}

/** Les « Autres options » à envoyer, au format du supplément ; l'identifiant est refait par le serveur. */
export function autresOptionsAEnvoyer(lignes: readonly AutreOption[]): ServiceAddon[] {
  return lignes
    .filter(o => o.nom.trim() && montantNombre(o.prix) > 0)
    .slice(0, MAX_SUPPLEMENTS)
    .map((o, i) => ({
      id: `${PREFIXE_SUPPLEMENT}nouveau-${i + 1}`,
      label: o.nom.trim().replace(/\s+/g, ' ').slice(0, MOTIF_MAX),
      price: Math.round(montantNombre(o.prix) * 100) / 100,
      category: 'supplement',
    }))
}

const arrondi = (n: number) => Math.round(n * 100) / 100

/** Prix avant remise : prestation et options pour chaque véhicule, puis les autres options une fois. */
export function prixAvantRemise(svc: ServiceAvecOptions | null | undefined, choix: Choix): number | null {
  if (!svc) return null
  const exemplaires = Math.max(1, choix.vehicle_count)
  const options = optionsChoisies(svc, choix.options).reduce((t, a) => t + a.price, 0)
  const autres = autresOptionsAEnvoyer(choix.autres_options).reduce((t, a) => t + a.price, 0)
  return arrondi((vehiclePrice(svc, choix.vehicle_type) + options) * exemplaires + autres)
}

/** Durée bloquée dans l'agenda, en minutes : même règle que le serveur (`dureeReservation`). */
export function dureeAvecOptions(svc: ServiceAvecOptions | null | undefined, choix: Pick<Choix, 'vehicle_type' | 'vehicle_count' | 'options'>): number {
  const unitaire = svc ? vehicleDuration(svc, choix.vehicle_type) + addonsDuration(optionsChoisies(svc, choix.options)) : 60
  return unitaire * Math.max(1, choix.vehicle_count)
}
