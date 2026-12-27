import type { BookingFormData, Service, ServiceCategory } from '@/types'
import { vehiclePrice } from '@/lib/pricing'
import { generateSlug } from '@/lib/slug'
import { VEHICLE_LABELS } from '@/lib/vehicle-labels'

// Réservation affichée dans le site du laveur (public/integration.js) : prestation déjà choisie par l'adresse
// (`/book/<lien>?prestation=nettoyage-canape`), et signal envoyé au site quand une réservation est enregistrée.

/** La prestation demandée par l'adresse : son identifiant, ou son nom, sans se soucier des accents ni des majuscules. */
export function trouverPrestation(services: readonly Service[], valeur: string | null | undefined): Service | undefined {
  if (!valeur) return undefined
  const nom = generateSlug(valeur)
  return services.find(s => s.id === valeur) ?? (nom ? services.find(s => generateSlug(s.name) === nom) : undefined)
}

/** Le formulaire de départ avec cette prestation cochée. Un seul type possible : il est choisi d'office, comme au clic. */
export function formulairePrerempli(service: Service | undefined, categories: readonly ServiceCategory[]): Partial<BookingFormData> {
  if (!service) return {}
  if (service.vehicle_types.length !== 1) return { service_id: service.id }
  const type = service.vehicle_types[0]
  const prix = vehiclePrice(service, type)
  const label = categories.find(c => c.id === service.category_id)?.types.find(t => t.id === type)?.name ?? VEHICLE_LABELS[type] ?? type
  return {
    service_id: service.id, vehicle_type: type, vehicle_count: 1, booked_price: prix, selected_addons: [],
    vehicles_detail: [{ type, count: 1, unit_price: prix, label, addons: [] }],
  }
}

/** Prévient le site qui affiche la réservation qu'elle est enregistrée. Aucune coordonnée du client : le site n'a pas à les recevoir par ici. */
export function signalerReservation(r: { id: string; prestation: string | null; debut: string | null; montant: number | null }): void {
  if (typeof window === 'undefined' || window.parent === window) return
  window.parent.postMessage({ type: 'washboard:reservation', reservation: r }, '*')
}
