// Code couleur des laveurs (offre Business) : le manager attribue une couleur à chacun de ses laveurs, pour reconnaître
// d'un coup d'œil « qui fait quoi » dans l'agenda. Colonne `washer_members.couleur`.
//
// Règles :
//  - une couleur choisie par le manager est toujours respectée (si elle fait partie de la palette) ;
//  - un laveur sans couleur choisie reçoit la première couleur de la palette qu'aucun autre n'utilise, dans l'ordre de
//    création : deux laveurs ne partagent jamais la même couleur tant que la palette n'est pas épuisée ;
//  - un rendez-vous non attribué reste blanc.

/** Couleurs proposées, assez distinctes les unes des autres, lisibles en clair comme en sombre. */
export const PALETTE_LAVEURS = [
  '#2563eb', // bleu
  '#16a34a', // vert
  '#d97706', // orange
  '#9333ea', // violet
  '#dc2626', // rouge
  '#0891b2', // turquoise
  '#db2777', // rose
  '#65a30d', // citron vert
  '#ea580c', // corail
  '#4f46e5', // indigo
] as const

/** Un rendez-vous que personne n'a encore reçu : blanc. */
export const COULEUR_NON_ATTRIBUE = '#ffffff'

/** Vrai si la valeur est une couleur de la palette (casse ignorée) : le serveur n'accepte rien d'autre. */
export function couleurValide(valeur: unknown): valeur is string {
  return typeof valeur === 'string' && (PALETTE_LAVEURS as readonly string[]).includes(valeur.toLowerCase())
}

type MembreCouleur = { id: string; couleur?: string | null }

/**
 * La couleur de chaque laveur (identifiant → couleur).
 * `membres` doit être dans l'ordre de création : c'est lui qui décide qui reçoit quelle couleur par défaut.
 */
export function couleursDesLaveurs(membres: MembreCouleur[]): Map<string, string> {
  const resultat = new Map<string, string>()
  const prises = new Set<string>()
  for (const m of membres) {
    if (couleurValide(m.couleur)) {
      const c = m.couleur.toLowerCase()
      resultat.set(m.id, c)
      prises.add(c)
    }
  }
  let suivant = 0
  for (const m of membres) {
    if (resultat.has(m.id)) continue
    const libre = PALETTE_LAVEURS.find(c => !prises.has(c))
    // Palette épuisée (plus de dix laveurs) : on recommence au début plutôt que de laisser un laveur sans couleur.
    const couleur = libre ?? PALETTE_LAVEURS[suivant++ % PALETTE_LAVEURS.length]
    resultat.set(m.id, couleur)
    prises.add(couleur)
  }
  return resultat
}
