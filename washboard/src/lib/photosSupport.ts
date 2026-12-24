import { compressImage } from '@/lib/imageCompression'

// Captures d'écran jointes à un message d'« Aide et assistance » (Ryan, 2026-12-24). Règles communes au navigateur et au
// serveur ; l'écriture et la lecture du stockage sont dans photosSupportServeur.ts.

export const MAX_PHOTOS_SUPPORT = 4
/** Par photo. Quatre photos à ce poids passent sous la limite de 4,5 Mo d'une requête Vercel. */
export const POIDS_MAX_PHOTO_SUPPORT = 1_000_000
/** Assez pour lire le texte d'une capture de téléphone entière (1109 × 2400). */
export const COTE_MAX_PHOTO_SUPPORT = 2400
/** Texte enregistré quand le laveur envoie des photos sans rien écrire : la base et le titre du fil en exigent un. */
export const TEXTE_PHOTOS_SEULES = 'Capture d’écran'
/** Les photos s'effacent au bout de ce délai ; le texte de la conversation reste. */
export const CONSERVATION_PHOTOS_MOIS = 6

/** Capture prête à partir : réduite dans le navigateur, sans devenir illisible. `null` si ce n'est pas une image lisible
 *  ou si elle reste trop lourde. Le passage par le canvas retire aussi la position GPS d'une photo de téléphone. */
export async function preparerCapture(fichier: File): Promise<File | null> {
  if (!fichier.type.startsWith('image/') || fichier.type === 'image/svg+xml') return null
  let f = await compressImage(fichier, { maxSide: COTE_MAX_PHOTO_SUPPORT, quality: 0.8, type: 'image/jpeg' })
  if (f.size > POIDS_MAX_PHOTO_SUPPORT) f = await compressImage(f, { maxSide: 1700, quality: 0.65, type: 'image/jpeg' })
  return f.size > 0 && f.size <= POIDS_MAX_PHOTO_SUPPORT ? f : null
}

/** Adresse stable d'une photo : la route vérifie le droit de la voir à chaque ouverture. */
export function adressePhotoSupport(messageId: string, index: number): string {
  return `/api/support/photos/${messageId}/${index}`
}
