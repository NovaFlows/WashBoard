import { offeredTypePrices, vehiclePrice, type PricedService } from '@/lib/pricing'

// « Sur devis » (Alexandre, 2026-12-24) : un prix à 0 €, comme les laveurs le notaient déjà. Aucune colonne en plus.
// Ne vaut que chez un laveur qui propose « Demander un devis » (lib/demandesDevis.ts) : ailleurs, 0 € reste 0 €.

export function typeSurDevis(service: PricedService, type: string): boolean {
  return !(Number(vehiclePrice(service, type)) > 0)
}

/** Aucun type n'a de prix : la prestation ne se réserve pas, elle se demande. */
export function prestationSurDevis(service: PricedService): boolean {
  return offeredTypePrices(service).every(p => !(Number(p) > 0))
}

export function contientDuSurDevis(service: PricedService): boolean {
  return offeredTypePrices(service).some(p => !(Number(p) > 0))
}

/** Le catalogue coupé en deux : ce qui se réserve (types avec un prix), et ce qui se demande (types sans prix). */
export function separerSurDevis<T extends PricedService & { vehicle_types: string[] }>(services: T[]): { reservables: T[]; surDevis: T[] } {
  const garder = (s: T, devis: boolean): T[] => {
    const vehicle_types = s.vehicle_types.filter(t => typeSurDevis(s, t) === devis)
    return vehicle_types.length === 0 ? [] : [vehicle_types.length === s.vehicle_types.length ? s : { ...s, vehicle_types }]
  }
  return { reservables: services.flatMap(s => garder(s, false)), surDevis: services.flatMap(s => garder(s, true)) }
}
