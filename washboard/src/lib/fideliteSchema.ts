import { z } from 'zod'
import { EMBLEMES_CARTE, FINITIONS_CARTE } from '@/lib/carteFidelite'
import { TYPES_RECOMPENSE } from './fidelite'

// Tout ce qui exécute zod pour la carte de fidélité : le schéma des réglages et `fideliteActive`. À
// importer par les routes, les pages serveur et les écrans qui valident vraiment dans le navigateur :
// zod ne doit pas partir vers les autres (voir `fidelite.ts`).

export const ReglagesFideliteSchema = z.object({
  actif: z.boolean(),
  tampons: z.number().int().min(2, 'Au moins 2 tampons.').max(30, 'Au plus 30 tampons.'),
  recompense: z.enum(TYPES_RECOMPENSE),
  /** Remise en % ou en € ; ignorée pour une prestation offerte. */
  valeur: z.number().min(0).max(10_000),
  /** Prestation offerte : les options et les frais de déplacement le sont-ils aussi ?
   *  (demande d'Alexandre, 2026-10-17 : au choix du laveur). Ignorés pour une remise. */
  offre_options: z.boolean().optional().default(true),
  offre_deplacement: z.boolean().optional().default(false),
  /** Une réservation pour 3 véhicules donne 3 tampons (au choix du laveur, 2026-10-18). */
  tampon_par_vehicule: z.boolean().optional().default(false),
  /** Apparence de la carte (lib/carteFidelite.ts). Couleur absente : celle de marque du laveur. */
  couleur: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Couleur invalide.').optional(),
  finition: z.enum(FINITIONS_CARTE).optional().default('holo'),
  /** Logo ou initiale sur la carte ; absent : le logo s'il y en a un. */
  embleme: z.enum(EMBLEMES_CARTE).optional(),
}).superRefine((r, ctx) => {
  if (r.recompense === 'pourcentage' && !(r.valeur > 0 && r.valeur <= 100)) {
    ctx.addIssue({ code: 'custom', path: ['valeur'], message: 'Une remise en pourcentage va de 1 à 100 %.' })
  }
  if (r.recompense === 'montant' && !(r.valeur > 0)) {
    ctx.addIssue({ code: 'custom', path: ['valeur'], message: 'Indiquez le montant de la remise.' })
  }
})
export type ReglagesFidelite = z.infer<typeof ReglagesFideliteSchema>

/** Les réglages enregistrés, s'ils sont valides ET actifs ; sinon `null` (pas de carte). */
export function fideliteActive(brut: unknown): ReglagesFidelite | null {
  const r = ReglagesFideliteSchema.safeParse(brut)
  return r.success && r.data.actif ? r.data : null
}
