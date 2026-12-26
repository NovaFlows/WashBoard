// Les trois assistants que le laveur peut relier à WashBoard. Lu aussi par les écrans : rien de secret ici.

export type ServiceIA = 'claude' | 'chatgpt' | 'gemini'
export const SERVICES_IA: readonly ServiceIA[] = ['claude', 'chatgpt', 'gemini']
export const NOM_SERVICE: Record<ServiceIA, string> = { claude: 'Claude', chatgpt: 'ChatGPT', gemini: 'Gemini' }

/** En essai sur AutoNett et sa copie de test (Alexandre, 2026-12-26). La copie de Kookii Clean lui appartient : jamais ici sans son accord. */
export const COMPTES_ESSAI_IA: readonly string[] = ['autonettoyage', 'autonett-test']
export const iaOuverte = (slug: string | null | undefined): boolean => !!slug && COMPTES_ESSAI_IA.includes(slug)

export type ConnexionIA = { id: string; service: ServiceIA; peutModifier: boolean; creeLe: string; utiliseeLe: string | null }

/** Seule destination acceptée après la connexion par mot de passe : la page d'autorisation de ce site. */
export function suiteConnexion(valeur: string | null | undefined): string | null {
  return valeur && /^\/connecter-ia\?[^\s\\#]*$/.test(valeur) ? valeur : null
}
