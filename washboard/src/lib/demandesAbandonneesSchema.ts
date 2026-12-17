import { z } from 'zod'

// Schéma du brouillon reçu par `api/demandes-abandonnees` : à importer par la route seulement, zod ne
// doit pas partir vers les écrans (voir `demandesAbandonnees.ts`).

export const BrouillonSchema = z.object({
  washer_id:    z.string().uuid(),
  session_id:   z.string().uuid(),
  client_name:  z.string().trim().max(120).optional(),
  client_email: z.string().trim().max(200).optional(),
  client_phone: z.string().trim().max(40).optional(),
  service_id:   z.string().uuid().nullish(),
  scheduled_at: z.string().max(40).nullish(),
  /** La ville de l'adresse du visiteur, jamais l'adresse entière : elle ne sert qu'à filtrer par zone. */
  /** L'adresse saisie : sert seulement à en déduire la ville et le département côté serveur, jamais stockée. */
  adresse:      z.string().trim().max(300).nullish(),
  ville:        z.string().trim().max(80).nullish(),
  /** Le département de cette adresse (« 75 », « 2A », « 971 »), déduit du code postal : c'est lui qui sert de zone. */
  departement:  z.string().trim().max(3).nullish(),
})
export type Brouillon = z.infer<typeof BrouillonSchema>
