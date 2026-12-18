import { z } from 'zod'
import { sansTraduction, type Traducteur } from '@/lib/i18n/traduire'
import { MAX_CENTRES, centresDeReglages, type CentreAutoPublic } from './centreAuto'

// Tout ce qui exécute zod pour le centre auto : le schéma des réglages, et les deux fonctions qui
// le lisent (`centreAutoPublic`, `resumeCentreAuto`). Séparé de `centreAuto.ts` pour que zod
// (environ 30 Ko) ne parte pas vers les écrans qui n'en ont pas besoin. À importer seulement
// par les routes, les pages serveur et les écrans qui valident vraiment dans le navigateur.

export const CentreSchema = z.object({
  nom: z.string().trim().max(80).default(''),
  adresse: z.string().trim().max(300),
  // Identifiant stable (posé à l'enregistrement) : les prestations s'y rattachent, l'adresse
  // pouvant changer. Absent sur un centre enregistré avant le 2026-11-12.
  id: z.string().trim().max(40).optional(),
})

export type Centre = z.infer<typeof CentreSchema>

export const ReglagesCentreAutoSchema = z.object({
  actif: z.boolean(),
  adresse: z.string().trim().max(300).default(''),
  lieux: z.enum(['domicile', 'centre', 'les_deux']).default('les_deux'),
  centres: z.array(CentreSchema).max(MAX_CENTRES).default([]),
}).refine(r => !r.actif || centresDeReglages(r).length > 0, {
  message: 'Indiquez l’adresse de votre centre auto.',
  path: ['adresse'],
}).refine(r => !r.actif || r.centres.every(c => c.adresse.length >= 5), {
  message: 'Chaque centre auto doit avoir une adresse.',
  path: ['centres'],
})

export type ReglagesCentreAuto = z.infer<typeof ReglagesCentreAutoSchema>

/** Lit la colonne brute : `null` dès que le centre ne doit pas apparaître côté client. */
export function centreAutoPublic(brut: unknown): CentreAutoPublic | null {
  const r = ReglagesCentreAutoSchema.safeParse(brut)
  if (!r.success || !r.data.actif || r.data.lieux === 'domicile') return null
  const centres = centresDeReglages(r.data)
  if (centres.length === 0) return null
  const base = { adresse: centres[0].adresse, domicile: r.data.lieux === 'les_deux' }
  // Un seul centre : même forme qu'avant ; la liste n'apparaît qu'à partir de deux.
  return centres.length > 1 ? { ...base, centres } : base
}

/** Ligne de la feuille « Mon profil ». */
export function resumeCentreAuto(brut: unknown, t: Traducteur = sansTraduction): string {
  const r = ReglagesCentreAutoSchema.safeParse(brut)
  if (!r.success || !r.data.actif) return t('Non')
  const n = centresDeReglages(r.data).length
  const nb = n > 1 ? t('{n} centres · ', { n }) : ''
  if (r.data.lieux === 'domicile') return t('Oui · {nb}page : à domicile seulement', { nb })
  if (r.data.lieux === 'centre') return t('Oui · {nb}page : en centre auto seulement', { nb })
  return t('Oui · {nb}page : à domicile et en centre auto', { nb })
}
