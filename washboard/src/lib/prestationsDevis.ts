import type { CategoryType, Service } from '@/types'
import { hasPriceOverrides, vehiclePrice } from '@/lib/pricing'
import { nomDuType } from '@/lib/prestationForm'
import { objetDeCategorie, type ObjetReservation } from '@/lib/objetReservation'

// Une prestation proposée dans un devis ou une facture (Alexandre, 2026-12-11 : « on peut mettre une
// prestation mais pas en fonction du type du véhicule, ce qui change le prix »).
//
// Quand le prix change selon le type de véhicule, la prestation porte la liste de ses types et de
// leur prix : l'écran demande alors « pour quel véhicule ? » au lieu de prendre le prix de base.

export type TypeChiffre = { id: string; nom: string; prix: number }
/** `categorie` et `objet` : ce que la prestation nettoie, pour qu'un devis de canapé ne parle pas de véhicule. */
export type PrestationDevis = { id: string; name: string; price: number; types?: TypeChiffre[]; categorie?: string; objet?: ObjetReservation }

type ServiceDevis = Pick<Service, 'id' | 'name' | 'price' | 'vehicle_types' | 'vehicle_price_overrides'>

export function prestationPourDevis(svc: ServiceDevis, categorie?: { name?: string; types: CategoryType[] }): PrestationDevis {
  const price = Number(svc.price)
  const base: PrestationDevis = {
    id: svc.id, name: svc.name, price,
    ...(categorie?.name ? { categorie: categorie.name, objet: objetDeCategorie(categorie.name, (categorie.types ?? []).map(ty => ({ id: ty.id, nom: ty.name }))) } : {}),
  }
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

/** Les deux choix du client qui ne sont le nom d'aucune catégorie (voir components/booking/DemandeDevis.tsx). */
const SANS_CATEGORIE = ['Autre', 'Véhicule']

/** Ce que le devis chiffre : les prestations de cette catégorie seulement, et l'objet qui choisit les champs et les exemples.
 *  `null` = pas de catégorie choisie : tout est proposé, comme avant. */
export function devisPourCategorie(prestations: PrestationDevis[], categorie: string | null): { prestations: PrestationDevis[]; objet: ObjetReservation | null } {
  if (categorie === null) return { prestations, objet: null }
  if (SANS_CATEGORIE.includes(categorie)) return { prestations, objet: objetDeCategorie(categorie, []) }
  const siennes = prestations.filter(p => p.categorie === categorie)
  return { prestations: siennes, objet: siennes[0]?.objet ?? objetDeCategorie(categorie, []) }
}

export const categoriesDesPrestations = (prestations: PrestationDevis[]): string[] => [...new Set(prestations.flatMap(p => p.categorie ?? []))]
