/** Mélange les suggestions d'adresses des pays courants et de l'outre-mer (voir la route d'autocomplétion).
 *  Une sur deux vient de l'outre-mer quand il y en a, sans dépasser 5 : un laveur de Guyane voit ses rues dès
 *  les premières lignes, et tout le monde ailleurs voit exactement ce qu'il voyait avant (l'outre-mer ne répond
 *  rien à « rue de Rivoli »). */
export function melanger<T>(courants: T[], outreMer: T[]): T[] {
  const sortie: T[] = []
  for (let i = 0; sortie.length < 5 && (i < courants.length || i < outreMer.length); i++) {
    if (i < outreMer.length) sortie.push(outreMer[i])
    if (sortie.length < 5 && i < courants.length) sortie.push(courants[i])
  }
  return sortie
}
