import { z } from 'zod'
import { CODE_LONGUEUR_MIN, normaliserCode } from './codesPromo'
import { TYPES_REMISE } from './promotion'

// Schéma de saisie d'un code promo : à importer par les routes seulement, zod ne doit pas partir
// vers les écrans (voir `codesPromo.ts`).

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
