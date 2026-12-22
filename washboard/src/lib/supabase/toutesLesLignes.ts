// Lecture complète d'une requête Supabase, page par page.
//
// L'API Supabase plafonne chaque réponse à 1 000 lignes, et le fait sans
// erreur ni avertissement : on reçoit les 1 000 premières, point. Constaté le
// 2026-09-12 sur le CRM de Kookii Clean — 5 659 événements de visite en base,
// 1 000 transmis à la page, et des statistiques de visite figées au
// 1er septembre sans que rien ne le signale.
//
// La requête DOIT être triée sur une clé unique (par exemple `created_at` puis
// `id`) : sans ordre stable, deux pages successives peuvent se chevaucher ou
// laisser des trous.

export const TAILLE_PAGE = 1000

/** Garde-fou : au-delà de 200 pages (200 000 lignes), on s'arrête plutôt que
 *  de boucler indéfiniment sur une requête qui ne finirait jamais. */
const PAGES_MAX = 200

/** Pages lues en même temps. Assez pour diviser l'attente, assez peu pour ne pas bousculer la base. */
const PAGES_PARALLELES = 4
/** Quand le nombre de lignes est connu : aucune page n'est lue pour rien, on peut en demander davantage d'un coup. */
const PAGES_PARALLELES_COMPTEES = 12

type Reponse<T> = { data: T[] | null; error: unknown }

/**
 * Enchaîne les pages jusqu'à la dernière.
 *
 * @param lirePage reçoit les bornes incluses d'une page, à passer à `.range()`.
 * @param compter  facultatif, pour les grosses tables : le nombre de lignes de la même requête (`head: true`), demandé en
 *                 même temps que la première page. 33 pages se lisent alors en 4 allers-retours au lieu de 9. Un compte
 *                 absent ou périmé ne fait perdre aucune ligne : la lecture s'arrête toujours sur une page incomplète.
 * @returns toutes les lignes lues, l'erreur éventuelle, et `tronque` quand la
 *          lecture s'est arrêtée avant la fin — sur erreur ou sur le garde-fou.
 *          Les lignes déjà lues sont rendues même en cas d'erreur : l'appelant
 *          décide s'il affiche un résultat partiel, mais il le sait.
 */
export async function toutesLesLignes<T>(
  lirePage: (debut: number, fin: number) => PromiseLike<Reponse<T>>,
  taille: number = TAILLE_PAGE,
  compter?: () => PromiseLike<{ count: number | null }>,
): Promise<{ data: T[]; error: unknown; tronque: boolean }> {
  const lignes: T[] = []
  // Les pages se lisent PAR VAGUES de PAGES_PARALLELES (2026-12-21) : un laveur à 10 000 événements enchaînait onze
  // allers-retours l'un derrière l'autre (≈ 1 s de chargement sur Chiffres). L'ordre des lignes et la règle d'arrêt
  // sont ceux d'avant : les résultats d'une vague se lisent dans l'ordre des pages, et la première page incomplète ou
  // en erreur ferme la lecture — les pages lues en trop après elle sont simplement ignorées.
  const compte = compter ? Promise.resolve(compter()).then(r => r.count, () => null) : null
  let pagesAttendues = 0
  for (let page = 0; page < PAGES_MAX;) {
    const restantes = pagesAttendues - page
    const taillePaquet = page === 0 && compte ? 1 : restantes > 0 ? Math.min(restantes, PAGES_PARALLELES_COMPTEES) : compte && pagesAttendues ? 1 : PAGES_PARALLELES
    const numeros = Array.from({ length: Math.min(taillePaquet, PAGES_MAX - page) }, (_, i) => page + i)
    const vague = await Promise.all(numeros.map(n => lirePage(n * taille, n * taille + taille - 1)))
    page += numeros.length
    for (const { data, error } of vague) {
      if (error) return { data: lignes, error, tronque: true }
      const lot = data ?? []
      lignes.push(...lot)
      // Une page incomplète est la dernière. Une page pleine peut l'être aussi :
      // on lit alors une page de plus, qui revient vide.
      if (lot.length < taille) return { data: lignes, error: null, tronque: false }
    }
    if (compte && !pagesAttendues) pagesAttendues = Math.ceil(((await compte) ?? 0) / taille)
  }
  return { data: lignes, error: null, tronque: true }
}
