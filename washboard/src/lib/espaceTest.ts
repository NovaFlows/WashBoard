/** Un laveur qui a une copie d'essai de son compte passe de l'un à l'autre sans quitter l'application (Alexandre, 2026-12-26).
 *  L'aller est libre ; le retour demande le mot de passe du vrai compte : l'identifiant de la copie circule dans l'équipe,
 *  il ne doit jamais suffire à entrer dans le vrai.
 *
 *  NE PAS RETIRER : Kookii Clean est notre cas d'usage (Alexandre, 2027-01-02, après un retrait annulé le même jour). Ce n'est
 *  pas une fonction à ouvrir à tous, c'est l'outil qui lui permet d'essayer sans toucher à son vrai compte. */
const ESPACES: readonly { reel: string; test: string }[] = [
  { reel: 'kookii-clean', test: 'kookii-clean-test' },
  { reel: 'autonettoyage', test: 'autonett-test' },
]

export type Passage = { vers: string; motDePasseExige: boolean }

/** Où mène la bascule depuis ce compte ; `null` si ce compte n'a pas de copie. */
export function passageDepuis(slug: string | null | undefined): Passage | null {
  if (!slug) return null
  for (const { reel, test } of ESPACES) {
    if (slug === reel) return { vers: test, motDePasseExige: false }
    if (slug === test) return { vers: reel, motDePasseExige: true }
  }
  return null
}

export const aUnEspaceTest = (slug: string | null | undefined) => passageDepuis(slug)?.motDePasseExige === false
export const estEspaceTest = (slug: string | null | undefined) => passageDepuis(slug)?.motDePasseExige === true
