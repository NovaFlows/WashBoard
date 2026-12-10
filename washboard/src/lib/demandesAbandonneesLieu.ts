import { departementDepuisAdresse, departementDepuisCodePostal, villeDepuisAdresse } from '@/lib/demandesAbandonnees'
import { logger } from '@/lib/logger'

// Ville et département d'une adresse saisie à la main, pour regrouper les prospects par zone. Du texte libre : le code
// postal y est parfois, parfois pas. On le lit d'abord dans le texte ; sans lui, on interroge l'API adresse du
// gouvernement (gratuite, sans clé, la même que celle de la zone « départements »). L'adresse n'est JAMAIS stockée :
// seuls la ville et le département le sont.

export type Lieu = { ville: string | null; departement: string | null }

const DELAI_MS = 3_000
/** Sous ce score, l'API a deviné : mieux vaut aucun département qu'un faux. */
const SCORE_MIN = 0.5

export async function resoudreLieu(adresse: string | null | undefined, repli: Lieu = { ville: null, departement: null }): Promise<Lieu> {
  const texte = adresse?.trim()
  if (!texte) return repli
  let ville = villeDepuisAdresse(texte)
  let departement = departementDepuisAdresse(texte)

  if (!departement && texte.length >= 6) {
    try {
      const r = await fetch(`https://api-adresse.data.gouv.fr/search/?q=${encodeURIComponent(texte.slice(0, 200))}&limit=1`, { signal: AbortSignal.timeout(DELAI_MS) })
      const data = await r.json() as { features?: { properties?: { score?: number; postcode?: string; city?: string } }[] }
      const p = data.features?.[0]?.properties
      if (p && typeof p.score === 'number' && p.score >= SCORE_MIN) {
        departement = typeof p.postcode === 'string' ? departementDepuisCodePostal(p.postcode) : null
        if (!ville && typeof p.city === 'string') ville = p.city.slice(0, 80)
      }
    } catch (e) {
      // Du confort, jamais un obstacle : sans réponse, le prospect est enregistré sans département.
      logger.warn('demandes.lieu.api_adresse_indisponible', {}, e)
    }
  }
  return { ville: ville ?? repli.ville, departement: departement ?? repli.departement }
}
