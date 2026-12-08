import type { SupabaseClient } from '@supabase/supabase-js'
import type { Booking } from '@/components/dashboard/calendrierTypes'
import { toutesLesLignes } from '@/lib/supabase/toutesLesLignes'
import { logger } from '@/lib/logger'

// Ce qu'un employé (offre Business) voit de ses rendez-vous : l'agenda du manager, restreint à ce qui lui est attribué,
// SANS l'argent (prix, remises, acompte, facture) ni l'e-mail du client. Le filtrage se fait ici, au sortir de la base :
// un écran qui oublierait de masquer un prix ne pourrait pas l'afficher, la donnée n'arrive jamais jusqu'à lui.

/** Reculer d'autant de jours : assez pour feuilleter le mois passé, sans charger tout l'historique de l'entreprise. */
const JOURS_PASSES = 60

/** Une ligne de `bookings` (lue en entier côté serveur) réduite à ce qu'un employé a le droit de voir. */
export function assainirPourEmploye(ligne: Record<string, unknown>): Booking {
  const brut = ligne as unknown as Booking
  const services = brut.services
  return {
    id: brut.id,
    client_name: brut.client_name,
    // Le téléphone et l'adresse restent : c'est ce qui permet d'arriver chez le client et de le prévenir.
    client_phone: brut.client_phone,
    address: brut.address,
    lieu: brut.lieu ?? null,
    lat: brut.lat ?? null,
    lng: brut.lng ?? null,
    scheduled_at: brut.scheduled_at,
    status: brut.status,
    notes: brut.notes ?? null,
    vehicle_count: brut.vehicle_count ?? null,
    is_professional: brut.is_professional ?? null,
    assigned_member_id: brut.assigned_member_id ?? null,
    arrivee_at: brut.arrivee_at ?? null,
    lavage_termine_at: brut.lavage_termine_at ?? null,
    duree_lavage_min: brut.duree_lavage_min ?? null,

    // Jamais envoyés à un employé.
    client_email: '',
    is_smart_slot: false,
    smart_discount: 0,
    booked_price: null,
    remise_laveur: null,
    saisie_par_laveur: null,
    travel_fee: null,
    facture_numero: null,
    closed_late: null,

    // Ce qu'il y a à faire (prestations, options, véhicules) reste ; les montants partent.
    selected_addons: (brut.selected_addons ?? null)?.map(a => ({ ...a, price: 0 })) ?? null,
    vehicles_detail: (brut.vehicles_detail ?? null)?.map(v => ({ ...v, unit_price: 0 })) ?? null,
    services: services
      ? {
          name: services.name,
          price: 0,
          duration_minutes: services.duration_minutes,
          service_categories: services.service_categories ?? null,
        }
      : null,
  }
}

/** Les rendez-vous attribués à ce membre, jamais ceux d'un autre : le filtre porte sur l'entreprise ET le membre. */
export async function rendezVousDeLEmploye(
  admin: SupabaseClient,
  membre: { id: string; washer_id: string },
): Promise<Booking[]> {
  const depuis = new Date(Date.now() - JOURS_PASSES * 86_400_000).toISOString()
  const lignes = await toutesLesLignes<Record<string, unknown>>((debut, fin) => admin
    .from('bookings')
    .select('*, services(name, price, duration_minutes, service_categories(name))')
    .eq('washer_id', membre.washer_id)
    .eq('assigned_member_id', membre.id)
    .gte('scheduled_at', depuis)
    .order('scheduled_at', { ascending: true })
    .order('id')
    .range(debut, fin))
  // Colonne d'attribution pas encore créée : agenda vide, sans erreur affichée (même règle qu'avant).
  const err = lignes.error as { code?: string } | null
  if (err && err.code !== '42703') logger.error('employe.agenda.lecture', { membreId: membre.id }, err)
  return err ? [] : lignes.data.map(assainirPourEmploye)
}
