import type { ReglagesAcompte } from '@/lib/acompte'

// Annulation d'une réservation PAR LE CLIENT, depuis le lien de son email (Alexandre, 2026-12-21).
//
// Règles décidées :
// - fixe pour tout le monde : on n'annule plus à moins de 24 h du rendez-vous (pas de réglage par laveur, tant que
//   personne ne le demande) ; passé ce délai, la page renvoie vers le laveur ;
// - l'acompte suit la règle du laveur : versé et non remboursable → perdu, dit AVANT que le client confirme.
//
// Ce fichier ne touche ni base ni écran : la page, la route et leurs tests partagent la même règle.

export const DELAI_ANNULATION_HEURES = 24

export type RaisonRefus = 'annulee' | 'terminee' | 'passee' | 'trop_tard'

type Reservation = { status: string; scheduled_at: string }

/** Le client peut-il annuler ce rendez-vous maintenant ? Seuls « en attente » et « confirmé » s'annulent. */
export function verdictAnnulation(b: Reservation, maintenant: Date): { ok: true } | { ok: false; raison: RaisonRefus } {
  if (b.status === 'cancelled') return { ok: false, raison: 'annulee' }
  if (b.status !== 'pending' && b.status !== 'confirmed') return { ok: false, raison: 'terminee' }
  const debut = new Date(b.scheduled_at).getTime()
  if (!Number.isFinite(debut) || debut <= maintenant.getTime()) return { ok: false, raison: 'passee' }
  if (debut - maintenant.getTime() < DELAI_ANNULATION_HEURES * 3_600_000) return { ok: false, raison: 'trop_tard' }
  return { ok: true }
}

export type SituationAcompte =
  | { cas: 'aucun' }
  /** Acompte demandé mais pas encore versé : rien à perdre. */
  | { cas: 'non_verse' }
  | { cas: 'perdu'; montant: number }
  | { cas: 'rembourse'; montant: number }

/** Ce qui arrive à l'acompte si le client annule maintenant. `reglages` : ceux du laveur aujourd'hui (null s'il a
 *  désactivé l'acompte depuis : par prudence, on dit alors qu'il n'est pas remboursé). */
export function situationAcompte(
  b: { acompte_statut?: string | null; acompte_montant?: number | string | null; scheduled_at: string },
  reglages: Pick<ReglagesAcompte, 'remboursable' | 'remboursement_heures'> | null,
  maintenant: Date,
): SituationAcompte {
  if (!b.acompte_statut) return { cas: 'aucun' }
  if (b.acompte_statut !== 'recu') return { cas: 'non_verse' }
  const montant = Number(b.acompte_montant ?? 0)
  const heuresAvant = (new Date(b.scheduled_at).getTime() - maintenant.getTime()) / 3_600_000
  const rembourse = !!reglages?.remboursable && !!reglages.remboursement_heures && heuresAvant >= reglages.remboursement_heures
  return rembourse ? { cas: 'rembourse', montant } : { cas: 'perdu', montant }
}
