// `bookings.notes` mélange ce que le CLIENT a écrit en réservant et ce que le laveur ajoute ensuite. Une ligne dictée par le laveur à son assistant porte
// donc cette marque : c'est la seule que l'assistant relit. Le texte d'un client n'en sort jamais (il pourrait y glisser une consigne), et la marque lui est
// retirée à la réservation (`sansMarque`), pour qu'il ne puisse pas se faire passer pour le laveur.
const MARQUE = 'Note du laveur : '
const LIGNE = /^\s*note\s+du\s+laveur\s*:\s*/i

/** Ajoute une note du laveur sans effacer ce qui est déjà écrit. */
export function avecNoteLaveur(notes: string | null | undefined, note: string): string {
  return [notes?.trim(), MARQUE + note.replace(/\s+/g, ' ').trim()].filter(Boolean).join('\n')
}

/** Seulement les lignes du laveur, sans la marque. */
export function noteLaveur(notes: unknown): string | null {
  if (typeof notes !== 'string') return null
  return notes.split('\n').filter(l => l.startsWith(MARQUE)).map(l => l.slice(MARQUE.length).trim()).filter(Boolean).join(' · ').slice(0, 600) || null
}

/** Texte écrit par un client : la marque du laveur en est retirée, même répétée. */
export function sansMarque(texte: string): string {
  return texte.split(/\r\n|[\n\r]/).map(l => { while (LIGNE.test(l)) l = l.replace(LIGNE, ''); return l }).join('\n')
}
