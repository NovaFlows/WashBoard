import type { Document } from '@/lib/documents'

// Un devis accepté peut devenir un rendez-vous de l'agenda (Alexandre, 2026-12-11 : « un devis
// validé, on peut le transformer en réservation directement dans l'agenda ? »).
//
// Le devis n'a ni date ni heure : on ouvre le formulaire de rendez-vous de l'agenda, déjà rempli
// avec ce que le devis sait (client, téléphone, adresse, prestation, prix), et le laveur choisit
// le jour et l'heure. Le rendez-vous passe donc par les mêmes contrôles que n'importe quel autre
// (créneau libre, trajet, congés).

export type PlanificationDevis = {
  documentId: string
  client_name: string
  client_phone: string
  client_email: string
  address: string
  is_professional: boolean
  company_name: string
  /** Première ligne du devis, qui sert à retrouver la prestation du catalogue. */
  designation: string
  /** Total TTC du devis. */
  prix: number
  /** Note interne du rendez-vous : d'où il vient et ce que le devis contenait. */
  notes: string
}

const NOTE_MAX = 1000

export function planificationDepuisDevis(d: Pick<Document, 'id' | 'numero' | 'contenu'>): PlanificationDevis {
  const { client, prestation, lignes, totaux } = d.contenu
  const resume = lignes.map(l => (l.quantite > 1 ? `${l.quantite} × ${l.designation}` : l.designation)).join(', ')
  const notes = `Devis ${d.numero ?? ''} — ${resume} (${totaux.ttc} € TTC)`.replace(/\s+/g, ' ').slice(0, NOTE_MAX)
  return {
    documentId: d.id,
    client_name: client.nom,
    client_phone: client.telephone ?? '',
    client_email: client.email ?? '',
    address: (prestation.lieu || client.adresseFacturation || '').trim(),
    is_professional: client.professionnel,
    company_name: client.professionnel ? (client.entreprise ?? '') : '',
    designation: lignes[0]?.designation ?? '',
    prix: totaux.ttc,
    notes,
  }
}

type ServiceNomme = { id: string; name: string }

/** La prestation du catalogue (et le type de véhicule) que désigne la première ligne du devis.
 *  « Intérieur — SUV » : la prestation « Intérieur », au type « SUV ». Rien de reconnu : `null`,
 *  le formulaire garde sa prestation par défaut et le laveur choisit. */
export function prestationDuDevis(
  designation: string,
  services: ServiceNomme[],
  typesDe: (serviceId: string) => { id: string; name: string }[],
): { service_id: string; vehicle_type: string } | null {
  const ligne = designation.trim().toLowerCase()
  if (!ligne) return null
  // La plus longue d'abord : « Intérieur complet » ne doit pas être pris pour « Intérieur ».
  const candidats = [...services].sort((a, b) => b.name.length - a.name.length)
  for (const s of candidats) {
    const nom = s.name.trim().toLowerCase()
    if (!nom) continue
    if (ligne === nom || ligne.startsWith(`${nom} — `)) {
      const type = ligne.slice(nom.length).replace(/^\s*—\s*/, '').trim()
      const types = typesDe(s.id)
      const trouve = type ? types.find(t => t.name.trim().toLowerCase() === type) : undefined
      return { service_id: s.id, vehicle_type: trouve?.id ?? types[0]?.id ?? '' }
    }
  }
  return null
}

// ── Passage de l'écran des documents à l'agenda ────────────────────────────
// Dans l'onglet seulement : le nom et le téléphone d'un client n'ont pas à voyager dans l'adresse.

const CLE = 'wb-planifier-devis'

export function garderPlanification(p: PlanificationDevis): void {
  try { sessionStorage.setItem(CLE, JSON.stringify(p)) } catch { /* stockage refusé : l'agenda s'ouvrira vide */ }
}

/** Lit puis efface : un rafraîchissement de l'agenda ne doit pas rouvrir le formulaire. */
export function reprendrePlanification(): PlanificationDevis | null {
  try {
    const brut = sessionStorage.getItem(CLE)
    sessionStorage.removeItem(CLE)
    return brut ? (JSON.parse(brut) as PlanificationDevis) : null
  } catch { return null }
}
