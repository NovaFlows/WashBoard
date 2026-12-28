import type { Membre } from './equipe'

// Parler à un collègue au lieu d'écrire (Alexandre, 2026-12-28 : « les mains prises »). La voix devient du texte chez OpenAI, puis suit le même chemin
// qu'un message écrit. L'enregistrement n'est gardé nulle part. Doc : developers.openai.com/api/docs/guides/speech-to-text.

/** `gpt-4o-mini-transcribe` et `whisper-1` s'arrêtent le 2027-02-26. */
export const MODELE_DICTEE = 'gpt-transcribe'
/** 0,0045 $ la minute, en millionièmes de dollar par seconde. Compté dans la même limite du jour que les réponses (usage.ts). */
const TARIF_SECONDE = 75
export const MAX_SECONDES = 120
/** Vercel refuse au-delà de 4,5 Mo ; deux minutes de voix en font moins de 2. */
export const MAX_OCTETS = 4_000_000

const EXTENSIONS: Record<string, string> = { 'audio/webm': 'webm', 'audio/mp4': 'mp4', 'audio/ogg': 'ogg', 'audio/mpeg': 'mp3', 'audio/wav': 'wav' }
/** Le format envoyé par le navigateur, ou `null` si ce n'est pas un enregistrement connu. OpenAI le reconnaît au nom du fichier. */
export function formatAudio(type: string | null): { type: string; nom: string } | null {
  const t = (type ?? '').split(';')[0].trim().toLowerCase()
  return Object.hasOwn(EXTENSIONS, t) ? { type: t, nom: `message.${EXTENSIONS[t]}` } : null
}

export function formulaireDictee(audio: ArrayBuffer, format: { type: string; nom: string }, langue: string, equipe: readonly Membre[], avant = ''): FormData {
  const f = new FormData()
  f.append('file', new File([audio], format.nom, { type: format.type }))
  f.append('model', MODELE_DICTEE)
  f.append('response_format', 'json')
  for (const l of new Set([langue, 'fr'])) f.append('languages[]', l)
  // Les noms propres que le modèle écrirait de travers. Un retour à la ligne ou un chevron ferait refuser toute la demande.
  for (const k of ['WashBoard', ...equipe.map(m => m.prenom)]) if (!/[<>\r\n]/.test(k)) f.append('keywords[]', k)
  // Le message arrive par morceaux (pauses.ts) : ce qui précède évite une phrase reprise de travers.
  if (avant) f.append('prompt', avant)
  return f
}

/** Sans durée dans la réponse, on l'estime d'après la taille, en comptant large. */
export function coutDictee(secondes: unknown, octets: number): number {
  const s = typeof secondes === 'number' && secondes > 0 ? secondes : Math.min(MAX_SECONDES + 10, Math.max(1, octets / 2000))
  return Math.ceil(s * TARIF_SECONDE)
}
