import { hasFeature, type AbonnementInfo } from '@/lib/plan'
import { SLUG_DEMO } from '@/lib/slugDemo'

// Les assistants que le laveur peut relier à WashBoard. Lu aussi par les écrans : rien de secret ici.

export type ServiceIA = 'claude' | 'chatgpt' | 'gemini'
/** Ceux qu'on propose et qu'on accepte. Gemini retiré le 2026-12-26 (Alexandre) : Google le réserve aux comptes des États-Unis, en anglais.
 *  Le remettre ici suffit pour l'écran et l'autorisation ; à compléter alors : `FICHE_ASSISTANTS` (Wash-E) et la politique de confidentialité. */
export const SERVICES_IA: readonly ServiceIA[] = ['claude', 'chatgpt']
export const NOMS_PROPOSES = 'Claude, ChatGPT'
export const NOM_SERVICE: Record<ServiceIA, string> = { claude: 'Claude', chatgpt: 'ChatGPT', gemini: 'Gemini' }
/** Bouton « Ouvrir Claude » dans son orange (Alexandre, 2026-12-27), un peu foncé pour que le texte blanc reste lisible. Les autres gardent la couleur de l'appli. */
export const FOND_SERVICE: Partial<Record<ServiceIA, string>> = { claude: '#BA5A38' }

/** En essai sur AutoNett, sa copie de test, et l'espace de test de Kookii Clean (Alexandre, 2026-12-27). Jamais son vrai compte. */
export const COMPTES_ESSAI_IA: readonly string[] = ['autonettoyage', 'autonett-test', 'kookii-clean-test']
/** Passer à `true` ouvre la fonction à tous les laveurs, sur le signal d'Alexandre. L'offre est vérifiée à part (`assistants_ia` dans plan.ts). */
const IA_OUVERTE_A_TOUS: boolean = false
/** Le laveur voit-il « Mes assistants » ? En Découverte aussi : l'écran lui présente alors l'offre Starter. */
export const iaOuverte = (slug: string | null | undefined): boolean => !!slug && slug !== SLUG_DEMO && (IA_OUVERTE_A_TOUS || COMPTES_ESSAI_IA.includes(slug))
/** Peut-il s'en servir ? À partir du Starter (Alexandre, 2026-12-26). Revérifié à chaque appel de l'assistant. */
export const iaPermise = (w: (AbonnementInfo & { slug?: string | null }) | null | undefined): boolean => !!w && iaOuverte(w.slug) && hasFeature(w, 'assistants_ia')

export type ConnexionIA = { id: string; service: ServiceIA; peutModifier: boolean; creeLe: string; utiliseeLe: string | null }

/** Seule destination acceptée après la connexion par mot de passe : la page d'autorisation de ce site. */
export function suiteConnexion(valeur: string | null | undefined): string | null {
  return valeur && /^\/connecter-ia\?[^\s\\#]*$/.test(valeur) ? valeur : null
}
