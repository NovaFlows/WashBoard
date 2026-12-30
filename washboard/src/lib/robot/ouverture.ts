import { hasFeature, type AbonnementInfo } from '@/lib/plan'

// Le robot qui répond aux clients du laveur (Alexandre, 2026-12-31). Abonnement à part, en plus du Pro ; prix pas encore arrêté, donc rien n'est vendu ici.
// WhatsApp n'est pas branché : Meta demande une entreprise vérifiée (SIRET, pas avant février 2027). En attendant, le laveur joue le client dans l'essai.

export const ROBOT_OUVERT_A_TOUS = false
export const COMPTES_ESSAI_ROBOT: readonly string[] = ['autonettoyage', 'autonett-test']
export const robotOuvert = (slug: string | null | undefined): boolean => !!slug && (ROBOT_OUVERT_A_TOUS || COMPTES_ESSAI_ROBOT.includes(slug))
/** Même offre que « Mes outils » le temps de l’essai ; à revoir quand l’abonnement du robot existera. */
export const robotPermis = (w: (AbonnementInfo & { slug?: string | null }) | null | undefined): boolean => !!w && robotOuvert(w.slug) && hasFeature(w, 'facturation')
