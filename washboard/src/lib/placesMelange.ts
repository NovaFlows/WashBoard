/** Mélange les suggestions d'adresses des trois sources (voir la route d'autocomplétion) : les pays courants,
 *  l'outre-mer français, et les autres (Espagne, Canada, Nouvelle-Calédonie, Polynésie).
 *
 *  - Courants et outre-mer alternent, outre-mer d'abord quand il y en a : un laveur de Guyane voit ses rues dès
 *    les premières lignes, et tout le monde ailleurs voit exactement ce qu'il voyait avant (l'outre-mer ne répond
 *    rien à « rue de Rivoli »).
 *  - Les autres pays n'ont droit qu'à deux places, après les trois premières : « rue Sainte-Catherine » existe
 *    aussi à Montréal, et un laveur français ne doit pas voir ses propres suggestions poussées dehors. Si les
 *    deux premières sources en donnent peu, les autres comblent la place.
 *  Jamais plus de 5 suggestions. */
export function melanger<T>(courants: T[], outreMer: T[], autres: T[] = []): T[] {
  const principales: T[] = []
  for (let i = 0; i < courants.length || i < outreMer.length; i++) {
    if (i < outreMer.length) principales.push(outreMer[i])
    if (i < courants.length) principales.push(courants[i])
  }
  const places = autres.length ? 3 : 5
  const sortie = [...principales.slice(0, places), ...autres.slice(0, 2)]
  return [...sortie, ...principales.slice(places), ...autres.slice(2)].slice(0, 5)
}
