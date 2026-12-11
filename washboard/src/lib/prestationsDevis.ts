import type { CategoryType, Service } from '@/types'
import { hasPriceOverrides, vehiclePrice } from '@/lib/pricing'
import { nomDuType } from '@/lib/prestationForm'

// Une prestation proposée dans un devis ou une facture (Alexandre, 2026-12-11 : « on peut mettre une
// prestation mais pas en fonction du type du véhicule, ce qui change le prix »).
//
// Quand le prix change selon le type de véhicule, la prestation porte la liste de ses types et de
// leur prix : l'écran demande alors « pour quel véhicule ? » au lieu de prendre le prix de base.

export type TypeChiffre = { id: string; nom: string; prix: number }
export type PrestationDevis = { id: string; name: string; price: number; types?: TypeChiffre[] }

type ServiceDevis = Pick<Service, 'id' | 'name' | 'price' | 'vehicle_types' | 'vehicle_price_overrides'>

export function prestationPourDevis(svc: ServiceDevis, categorie?: { types: CategoryType[] }): PrestationDevis {
  const price = Number(svc.price)
  const base: PrestationDevis = { id: svc.id, name: svc.name, price }
  const types = svc.vehicle_types ?? []
  const service = { ...svc, price, vehicle_price_overrides: svc.vehicle_price_overrides ?? {} }
  // Un seul prix pour tous les types : rien à demander.
  if (types.length < 2 || !hasPriceOverrides(service)) return base
  return {
    ...base,
    types: types.map(id => ({ id, nom: nomDuType(id, categorie), prix: Number(vehiclePrice(service, id)) })),
  }
}

/** La désignation de la ligne : « Intérieur — SUV » quand on a choisi un type. */
export function designationLigne(nom: string, type?: string): string {
  return type ? `${nom} — ${type}` : nom
}
