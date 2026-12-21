// Dernières réponses des pastilles du menu (messages non lus, appartenance à l'équipe), gardées dans la mémoire de
// l'onglet : chaque écran rend sa propre coque et les redemandait à chaque changement d'onglet.
//
// Rangées par laveur (`slug`) : se reconnecter avec un autre compte ne montre jamais les réponses du précédent.
// Sans slug, rien n'est gardé.

export const FRAICHEUR_NON_LUES_MS = 60_000
export const FRAICHEUR_EQUIPE_MS = 10 * 60_000

const memoire = new Map<string, { valeur: unknown; lueLe: number }>()

const cle = (nom: string, slug: string) => `${nom}:${slug}`

export function pastilleEnMemoire<T>(nom: string, slug: string | null | undefined): T | null {
  return slug ? (memoire.get(cle(nom, slug))?.valeur as T | undefined) ?? null : null
}

export function pastilleFraiche(nom: string, slug: string | null | undefined, dureeMs: number, maintenant = Date.now()): boolean {
  const lue = slug ? memoire.get(cle(nom, slug)) : undefined
  return !!lue && maintenant - lue.lueLe < dureeMs
}

export function retenirPastille(nom: string, slug: string | null | undefined, valeur: unknown, maintenant = Date.now()) {
  if (slug) memoire.set(cle(nom, slug), { valeur, lueLe: maintenant })
}
