import { hasFeature, type AbonnementInfo } from '@/lib/plan'
import { SLUG_DEMO } from '@/lib/slugDemo'
import { IA_OUVERTE_A_TOUS } from './ouverture'

// Les assistants que le laveur peut relier à WashBoard. Lu aussi par les écrans : rien de secret ici.

export type ServiceIA = 'claude' | 'chatgpt' | 'gemini' | 'muse'
/** Ceux qu'on propose et qu'on accepte. Gemini retiré le 2026-12-26 (Alexandre) : Google le réserve aux comptes des États-Unis, en anglais.
 *  Le remettre ici suffit pour l'écran et l'autorisation ; à compléter alors : `FICHE_ASSISTANTS` (Wash-E) et la politique de confidentialité. */
export const SERVICES_IA: readonly ServiceIA[] = ['claude', 'chatgpt']
export const NOM_SERVICE: Record<ServiceIA, string> = { claude: 'Claude', chatgpt: 'ChatGPT', gemini: 'Gemini', muse: 'Muse' }
/** Dans une liste : le laveur ne connaît pas encore Muse, Meta oui. */
export const LIBELLE_SERVICE: Record<ServiceIA, string> = { ...NOM_SERVICE, muse: 'Muse, l’IA de Meta' }
/** Bouton « Ouvrir Claude » dans son orange (Alexandre, 2026-12-27), un peu foncé pour que le texte blanc reste lisible. Les autres gardent la couleur de l'appli. */
export const FOND_SERVICE: Partial<Record<ServiceIA, string>> = { claude: '#BA5A38' }

/** En essai sur AutoNett, sa copie de test, et le compte test de Kookii Clean (Alexandre, 2026-12-27). Jamais son vrai compte. */
export const COMPTES_ESSAI_IA: readonly string[] = ['autonettoyage', 'autonett-test', 'kookii-clean-test']
/** Le laveur voit-il « Mon équipe » ? L'offre est vérifiée à part (`assistants_ia` dans plan.ts). En Découverte aussi : l'écran lui présente alors l'offre Starter. */
export const iaOuverte = (slug: string | null | undefined): boolean => !!slug && slug !== SLUG_DEMO && (IA_OUVERTE_A_TOUS || COMPTES_ESSAI_IA.includes(slug))
/** Muse (Meta), donc WashBoard dans WhatsApp : ouvert à tous le 2026-12-31 (Alexandre), dès le Starter comme Claude et ChatGPT.
 *  `false` le retire des écrans, de Wash-E et de la confidentialité, mais pas du guide, de la FAQ ni des cartes d'offres. */
export const MUSE_OUVERT_A_TOUS = true
/** Nos deux comptes AutoNett : Muse avant les autres, et encore l'essai de `terrainOuvert`. */
export const COMPTES_ESSAI_MUSE: readonly string[] = ['autonettoyage', 'autonett-test']
export const museOuvert = (slug: string | null | undefined): boolean => !!slug && slug !== SLUG_DEMO && (MUSE_OUVERT_A_TOUS || COMPTES_ESSAI_MUSE.includes(slug))
/** La journée du laveur, depuis un assistant ou « Mon équipe » (Alexandre, 2026-12-30) : terminer un rendez-vous, l'adresse du lavage, l'acompte, le prix,
 *  la note, plusieurs véhicules, la durée par type, et l'entreprise (outilsGestion.ts : contrats, dépenses du mois, promos, équipe). Essai sur nos deux comptes
 *  AutoNett, ouvert à tous le 2027-01-02 (Alexandre). À `true`, la politique de confidentialité et les écrans d'accord disent que l'adresse des lavages sort. */
export const TERRAIN_OUVERT_A_TOUS = true
export const terrainOuvert = (slug: string | null | undefined): boolean => !!slug && (TERRAIN_OUVERT_A_TOUS || COMPTES_ESSAI_MUSE.includes(slug))
/** Un assistant relié AVANT l'ouverture l'a été sur la promesse « sans l'adresse » : il garde exactement ce qu'il avait, jusqu'à ce que le
 *  laveur le relie de nouveau (le nouvel écran d'accord parle de l'adresse). Marge après la mise en ligne : un accord donné sur l'ancien
 *  écran pendant le déploiement reste du bon côté. Nos deux comptes AutoNett, eux, avaient déjà tout. */
export const TERRAIN_POUR_LES_BRANCHEMENTS_DES = '2027-01-02T14:00:00.000Z'
export const terrainPourConnexion = (slug: string | null | undefined, creeLe: string | null | undefined): boolean =>
  terrainOuvert(slug) && (COMPTES_ESSAI_MUSE.includes(slug ?? '') || (!!creeLe && Date.parse(creeLe) >= Date.parse(TERRAIN_POUR_LES_BRANCHEMENTS_DES)))
export const serviceOuvert = (service: ServiceIA, slug: string | null | undefined): boolean => service !== 'muse' || museOuvert(slug)
/** Ce que l'écran propose à ce laveur. WhatsApp en premier : c'est là qu'il parle déjà à ses clients. */
export const servicesProposes = (slug: string | null | undefined): readonly ServiceIA[] => (museOuvert(slug) ? ['muse', ...SERVICES_IA] : SERVICES_IA)
/** Peut-il s'en servir ? À partir du Starter (Alexandre, 2026-12-26). Revérifié à chaque appel de l'assistant. */
export const iaPermise = (w: (AbonnementInfo & { slug?: string | null }) | null | undefined): boolean => !!w && iaOuverte(w.slug) && hasFeature(w, 'assistants_ia')

export type ConnexionIA = { id: string; service: ServiceIA; peutModifier: boolean; creeLe: string; utiliseeLe: string | null }

/** Seule destination acceptée après la connexion par mot de passe : la page d'autorisation de ce site. */
export function suiteConnexion(valeur: string | null | undefined): string | null {
  return valeur && /^\/connecter-ia\?[^\s\\#]*$/.test(valeur) ? valeur : null
}
