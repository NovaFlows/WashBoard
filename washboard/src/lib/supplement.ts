import { COMPTES_ESSAI } from '@/lib/comptesEssai'
import { lireMontant, montantPrevu } from '@/lib/cloture'
import { refusModification } from '@/lib/prestationsRendezVous'
import type { ServiceAddon } from '@/types'

// Supplément ajouté par le laveur sur un rendez-vous déjà pris (Alexandre, 2026-12-24) : montant libre et motif,
// « véhicule très sale : + 40 € ». Rangé dans `selected_addons`, sans nouvelle colonne, et JAMAIS dans les options d'un
// véhicule : il compte une fois, quel que soit le nombre de véhicules. Pas de durée : la fin du créneau ne bouge pas.

/** Ouvert à tous les laveurs le 2027-01-02 (Alexandre), après l'essai sur AutoNett. */
const SUPPLEMENT_OUVERT_A_TOUS = true
const SUPPLEMENT_COMPTES_TEST = COMPTES_ESSAI

export function supplementOuvert(slug: string | null | undefined): boolean {
  return !!slug && (SUPPLEMENT_OUVERT_A_TOUS || SUPPLEMENT_COMPTES_TEST.includes(slug))
}

export const PREFIXE_SUPPLEMENT = 'supplement:'
export const MOTIF_MAX = 80
export const MAX_SUPPLEMENTS = 5

export function estSupplement(option: { id?: string | null }): boolean {
  return typeof option.id === 'string' && option.id.startsWith(PREFIXE_SUPPLEMENT)
}

export type RdvAvecSupplements = {
  status: string
  facture_numero?: string | null
  booked_price?: number | null
  is_smart_slot?: boolean | null
  smart_discount?: number | null
  acompte_montant?: number | null
  acompte_statut?: string | null
  selected_addons?: ServiceAddon[] | null
  services?: { price?: number | null } | null
}

export type ColonnesSupplement = { booked_price: number; selected_addons: ServiceAddon[] }

export type VerdictSupplement =
  | { ok: true; ancienPrix: number; nouveauPrix: number; libelle: string; colonnes: ColonnesSupplement }
  | { ok: false; statut: 400 | 404 | 409; erreur: string }

const arrondi = (n: number) => Math.round(n * 100) / 100

export function supplementsDe(rdv: Pick<RdvAvecSupplements, 'selected_addons'>): ServiceAddon[] {
  return (rdv.selected_addons ?? []).filter(estSupplement)
}

function verdict(rdv: RdvAvecSupplements, ecart: number, libelle: string, options: ServiceAddon[]): VerdictSupplement {
  const booked = arrondi(Number(rdv.booked_price ?? rdv.services?.price ?? 0) + ecart)
  if (booked < 0) return { ok: false, statut: 409, erreur: 'Le prix deviendrait négatif : impossible de retirer ce supplément.' }
  const nouveauPrix = montantPrevu({ ...rdv, booked_price: booked })
  const acompte = rdv.acompte_statut ? Number(rdv.acompte_montant ?? 0) : 0
  if (ecart < 0 && acompte > 0 && nouveauPrix < acompte) {
    return { ok: false, statut: 409, erreur: 'Impossible : le nouveau prix serait plus bas que l’acompte.' }
  }
  return { ok: true, ancienPrix: montantPrevu(rdv), nouveauPrix, libelle, colonnes: { booked_price: booked, selected_addons: options } }
}

const refus = (rdv: RdvAvecSupplements): VerdictSupplement | null => {
  const r = refusModification(rdv)
  if (!r) return null
  return { ok: false, statut: r.statut, erreur: rdv.facture_numero ? 'La facture est déjà émise : le prix ne peut plus changer.' : r.erreur }
}

export function ajouterSupplement(rdv: RdvAvecSupplements, saisie: { motif: unknown; montant: unknown }, id: string): VerdictSupplement {
  const non = refus(rdv)
  if (non) return non
  const motif = typeof saisie.motif === 'string' ? saisie.motif.trim().replace(/\s+/g, ' ') : ''
  if (!motif) return { ok: false, statut: 400, erreur: 'Indiquez le motif du supplément.' }
  if (motif.length > MOTIF_MAX) return { ok: false, statut: 400, erreur: 'Motif trop long.' }
  const montant = lireMontant(saisie.montant)
  if (!montant) return { ok: false, statut: 400, erreur: 'Indiquez un montant supérieur à 0 €.' }
  if (supplementsDe(rdv).length >= MAX_SUPPLEMENTS) return { ok: false, statut: 409, erreur: 'Cinq suppléments au plus par rendez-vous.' }
  const libelle = `Supplément : ${motif}`
  return verdict(rdv, montant, libelle, [...(rdv.selected_addons ?? []), { id: PREFIXE_SUPPLEMENT + id, label: libelle, price: montant, category: 'supplement' }])
}

/** « Autre option » tapée par le laveur dans « Nouveau rendez-vous » (lib/optionsRendezVousManuel.ts, 2026-12-31) :
 *  un nom et un prix libres, rangés comme un supplément (comptés une fois, sans durée). Relus ici, jamais repris tels
 *  quels : nom nettoyé, prix relu, identifiant refait, cinq au plus. Une ligne sans nom ou sans prix est écartée.
 *  Ouvert à tous les laveurs, contrairement au bouton « Ajouter un supplément » de la fiche. */
export function supplementsALaSaisie(
  recues: readonly { id?: unknown; label?: unknown; price?: unknown }[] | null | undefined,
  nouvelId: () => string,
): ServiceAddon[] {
  const sortie: ServiceAddon[] = []
  for (const o of recues ?? []) {
    if (sortie.length >= MAX_SUPPLEMENTS) break
    if (typeof o.id !== 'string' || !o.id.startsWith(PREFIXE_SUPPLEMENT)) continue
    const nom = typeof o.label === 'string' ? o.label.trim().replace(/\s+/g, ' ') : ''
    const prix = lireMontant(o.price)
    if (!nom || nom.length > MOTIF_MAX || !prix) continue
    sortie.push({ id: PREFIXE_SUPPLEMENT + nouvelId(), label: nom, price: prix, category: 'supplement' })
  }
  return sortie
}

export function retirerSupplement(rdv: RdvAvecSupplements, id: unknown): VerdictSupplement {
  const non = refus(rdv)
  if (non) return non
  const trouve = supplementsDe(rdv).find(o => o.id === id)
  if (!trouve) return { ok: false, statut: 404, erreur: 'Ce supplément n’est plus sur ce rendez-vous.' }
  return verdict(rdv, -Number(trouve.price ?? 0), trouve.label, (rdv.selected_addons ?? []).filter(o => o.id !== id))
}
