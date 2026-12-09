import { z } from 'zod'
import { remisePromotion, TYPES_REMISE, type PromotionPublique, type TypeRemise } from '@/lib/promotion'

// Codes promo du laveur (Alexandre, 2026-12-09) : un code commun du genre « KOOKIICLEAN10 » = −10 %, que le laveur envoie
// à ses clients dans une promo (lib/promos.ts) et que le client tape sur la page de réservation.
//
// Règles décidées avec Alexandre :
//  - le code est COMMUN, mais ne sert qu'UNE FOIS par numéro de téléphone (une réservation annulée libère le code) ;
//  - face à la promotion en cours (Plus › Promotions), c'est la remise LA PLUS AVANTAGEUSE qui s'applique, jamais les deux ;
//  - comme la promotion, la remise porte sur la prestation et ses options, jamais sur les frais de déplacement ;
//  - le prix est recalculé par le serveur (api/bookings), le navigateur n'affiche qu'un aperçu.

export const CODE_LONGUEUR_MIN = 3
export const CODE_LONGUEUR_MAX = 30

/** Forme canonique d'un code : majuscules, sans espaces ni accents (« kookii clean 10 » → « KOOKIICLEAN10 »). Le tiret reste. */
export function normaliserCode(texte: string): string {
  return texte.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, CODE_LONGUEUR_MAX)
}

export type CodePromo = {
  id: string
  code: string
  type_remise: TypeRemise
  valeur: number
  /** Dernier instant de validité (ISO). */
  fin: string
  /** Prestations concernées ; vide ou nul = toutes. */
  service_ids: string[] | null
  actif: boolean
}

export const CodePromoSaisieSchema = z.object({
  code: z.string().transform(normaliserCode).refine(c => c.length >= CODE_LONGUEUR_MIN, `Le code doit faire au moins ${CODE_LONGUEUR_MIN} caractères (lettres et chiffres).`),
  type_remise: z.enum(TYPES_REMISE),
  valeur: z.number().positive('La remise doit être supérieure à zéro.'),
  fin: z.string().datetime(),
  service_ids: z.array(z.string().uuid()).max(100).nullable().optional(),
}).superRefine((v, ctx) => {
  if (v.type_remise === 'pourcentage' && v.valeur > 90) ctx.addIssue({ code: 'custom', path: ['valeur'], message: 'Une remise ne peut pas dépasser 90 %.' })
  if (v.type_remise === 'montant' && v.valeur > 500) ctx.addIssue({ code: 'custom', path: ['valeur'], message: 'Une remise ne peut pas dépasser 500 €.' })
})
export type CodePromoSaisie = z.infer<typeof CodePromoSaisieSchema>

export type VerdictCode =
  | { ok: true; remise: number }
  | { ok: false; raison: string }

/** Le code vaut-il pour cette réservation, et combien d'euros fait-il gagner ?
 *  @param dejaUtilise ce numéro de téléphone a déjà une réservation (non annulée) avec ce code. */
export function evaluerCode(
  code: Pick<CodePromo, 'type_remise' | 'valeur' | 'fin' | 'service_ids' | 'actif'> | null | undefined,
  options: { maintenant: Date; serviceId: string | null | undefined; prix: number; dejaUtilise: boolean },
): VerdictCode {
  // Même message pour « n'existe pas » et « désactivé » : on ne renseigne pas quelqu'un qui devine des codes.
  if (!code || !code.actif) return { ok: false, raison: 'Ce code n’existe pas.' }
  if (Date.parse(code.fin) <= options.maintenant.getTime()) return { ok: false, raison: 'Ce code a expiré.' }
  if (options.dejaUtilise) return { ok: false, raison: 'Ce code a déjà été utilisé avec ce numéro de téléphone.' }
  const remise = remisePromotion(code, options.serviceId, options.prix)
  if (remise <= 0) return { ok: false, raison: 'Ce code ne s’applique pas à cette prestation.' }
  return { ok: true, remise }
}

/** Promotion en cours et code face à face : seule la remise la plus avantageuse s'applique. À égalité, la promotion
 *  (déjà annoncée sur la page) garde la main et le code n'est pas consommé. */
export function departager(remisePromotionEuros: number, remiseCodeEuros: number): 'code' | 'promotion' | 'aucune' {
  if (remiseCodeEuros > remisePromotionEuros) return 'code'
  return remisePromotionEuros > 0 ? 'promotion' : 'aucune'
}

/** « −10 % » ou « −10 € » (même format que le bandeau de promotion). */
export function libelleCode(code: Pick<CodePromo, 'type_remise' | 'valeur'>): string {
  const v = Number.isInteger(code.valeur) ? String(code.valeur) : code.valeur.toFixed(2).replace('.', ',')
  return code.type_remise === 'pourcentage' ? `−${v} %` : `−${v} €`
}

/** Ce que le navigateur retient d'un code accepté par `api/codes-promo/verifier` (le prix reste recalculé par le serveur). */
export type CodeApplique = Pick<CodePromo, 'code' | 'type_remise' | 'valeur' | 'service_ids'>

/** La remise qui s'applique à l'écran : la promotion en cours ou le code, selon la plus avantageuse (même règle que le
 *  serveur, `departager`). Quand le code gagne, il est présenté comme une promotion portant son nom, ce qui laisse tout
 *  le calcul des totaux et le récapitulatif inchangés. */
export function promotionEffective(
  promotion: PromotionPublique | null,
  code: CodeApplique | null,
  serviceId: string | null | undefined,
  prix: number,
): PromotionPublique | null {
  if (!code) return promotion
  const remiseCode = remisePromotion(code, serviceId, prix)
  if (departager(remisePromotion(promotion, serviceId, prix), remiseCode) !== 'code') return promotion
  return {
    nom: code.code, type_remise: code.type_remise, valeur: code.valeur, fin: '2999-12-31T00:00:00Z', service_ids: code.service_ids,
    bandeau_actif: false, bandeau_texte: null, bandeau_couleur: null, bandeau_compteur: false,
  }
}
