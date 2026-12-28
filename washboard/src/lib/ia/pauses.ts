// Un message parlé est transcrit par morceaux, pour que le texte apparaisse pendant que le laveur parle (Alexandre, 2026-12-28).
// On coupe dans les silences, jamais au milieu d'un mot. Chaque morceau n'est transcrit qu'une fois : le prix est le même que d'un seul bloc.
// La transcription mot à mot d'OpenAI (`gpt-live-transcribe`) coûte quatre fois plus cher : écartée.

// Couper trop vite déforme le texte (« sur les… C'est prochain jour », Alexandre) : une hésitation n'est pas une fin de phrase.
const MIN_MS = 1200, SILENCE_MS = 700
/** Passé ce temps, une respiration suffit pour couper. */
const LONG_MS = 7000, RESPIRATION_MS = 400
const MAX_MS = 20_000
export type Pauses = { mesurer: (niveau: number, maintenant: number) => boolean; /** Quelqu'un a parlé dans ce morceau. */ parole: () => boolean; recommencer: (maintenant: number) => void }

/** `niveau` : le volume du micro, de 0 à 1. Rend `true` quand c'est le moment de couper. */
export function suivrePauses(depart: number): Pauses {
  let debut = depart, finParole = 0, parle = false
  /** Le bruit de fond (moteur, nettoyeur) : descend tout de suite, remonte doucement. */
  let fond = 0.01
  return {
    mesurer(niveau, t) {
      fond = niveau < fond ? niveau : Math.min(0.08, fond + (niveau - fond) * 0.0008)
      if (niveau > Math.max(0.012, fond * 2.5)) { parle = true; finParole = t }
      if (!parle) return false
      const duree = t - debut, silence = t - finParole
      return duree >= MAX_MS || (duree >= MIN_MS && silence >= (duree >= LONG_MS ? RESPIRATION_MS : SILENCE_MS))
    },
    parole: () => parle,
    recommencer(t) { debut = t; parle = false; finParole = 0 },
  }
}

/** Les morceaux déjà écrits, dans l'ordre où ils ont été dits. */
export const assembler = (textes: readonly (string | null | undefined)[]): string => textes.map(x => x?.trim()).filter(Boolean).join(' ')
