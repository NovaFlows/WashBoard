import { z } from 'zod'
import { VALEURS } from './sourceDecouverte'

/** Schéma de validation serveur : une liste fermée, jamais une chaîne libre —
 *  c'est ce qui permet d'agréger la réponse plus tard sans avoir à nettoyer du
 *  texte saisi à la main. À importer par les routes seulement : zod ne doit pas
 *  partir vers les écrans (voir `sourceDecouverte.ts`). */
export const SourceDecouverteSchema = z.enum(VALEURS)
