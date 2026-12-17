import { z } from 'zod'
import { COULEUR, TYPES_REMISE } from './promotion'

// Schéma de saisie d'une promotion : à importer par les routes seulement, zod ne doit pas partir
// vers les écrans (voir `promotion.ts`).

export const PromotionSaisieSchema = z.object({
  nom: z.string().trim().min(1, 'Donnez un nom à la promotion.').max(60, 'Le nom fait 60 caractères au maximum.'),
  type_remise: z.enum(TYPES_REMISE),
  valeur: z.number().positive('La remise doit être supérieure à zéro.'),
  debut: z.string().datetime({ offset: true }),
  fin: z.string().datetime({ offset: true }),
  service_ids: z.array(z.string().uuid()).max(200).nullable().optional(),
  bandeau_actif: z.boolean().default(true),
  bandeau_texte: z.string().trim().max(140, 'Le texte du bandeau fait 140 caractères au maximum.').nullable().optional(),
  bandeau_couleur: z.string().regex(COULEUR, 'Couleur invalide.').nullable().optional(),
  bandeau_compteur: z.boolean().default(true),
}).superRefine((p, ctx) => {
  if (p.type_remise === 'pourcentage' && p.valeur > 90) {
    ctx.addIssue({ code: 'custom', path: ['valeur'], message: 'Une remise en pourcentage ne peut pas dépasser 90 %.' })
  }
  if (new Date(p.fin).getTime() <= new Date(p.debut).getTime()) {
    ctx.addIssue({ code: 'custom', path: ['fin'], message: 'La fin doit être après le début.' })
  }
})
export type PromotionSaisie = z.infer<typeof PromotionSaisieSchema>
