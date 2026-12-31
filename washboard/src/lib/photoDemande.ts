import { POIDS_MAX_PHOTO, typePhoto } from '@/lib/demandesDevis'
import { compressImage } from '@/lib/imageCompression'

/** Photo prête à partir : réduite sur le téléphone (une photo brute pèse 4 à 8 Mo), JPEG. `null` si illisible ou encore trop lourde. */
export async function preparerPhoto(fichier: File): Promise<File | null> {
  let f = await compressImage(fichier, { maxSide: 1280, quality: 0.7, type: 'image/jpeg' })
  if (f.size > POIDS_MAX_PHOTO) f = await compressImage(f, { maxSide: 1000, quality: 0.6, type: 'image/jpeg' })
  if (f.size > POIDS_MAX_PHOTO) return null
  return typePhoto(new Uint8Array(await f.slice(0, 16).arrayBuffer())) ? f : null
}
