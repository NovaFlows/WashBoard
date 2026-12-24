import { randomUUID } from 'crypto'
import sharp from 'sharp'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { NextRequest } from 'next/server'
import { typePhoto } from '@/lib/demandesDevis'
import { migrationEnAttente } from '@/lib/migrationEnAttente'
import { logger } from '@/lib/logger'
import { createAdminClient } from '@/lib/supabase/admin'
import { CONSERVATION_PHOTOS_MOIS, COTE_MAX_PHOTO_SUPPORT, MAX_PHOTOS_SUPPORT, POIDS_MAX_PHOTO_SUPPORT, TEXTE_PHOTOS_SEULES } from '@/lib/photosSupport'

const BUCKET = 'support-photos'
const VALIDITE_LIEN_S = 60

export type MessageRecu = { text: string; questionId: unknown; photos: File[] }

/** Message envoyé en JSON (texte seul) ou en formulaire (texte et photos). */
export async function lireMessageSupport(request: NextRequest): Promise<MessageRecu> {
  if (request.headers.get('content-type')?.startsWith('multipart/form-data')) {
    const f = await request.formData().catch(() => null)
    const photos = (f?.getAll('photos') ?? []).filter((x): x is File => x instanceof File && x.size > 0)
    const texte = f?.get('text')
    const text = typeof texte === 'string' ? texte.trim() : ''
    return { text: text || (photos.length > 0 ? TEXTE_PHOTOS_SEULES : ''), questionId: f?.get('questionId'), photos }
  }
  const body = await request.json().catch(() => null)
  return { text: typeof body?.text === 'string' ? body.text.trim() : '', questionId: body?.questionId, photos: [] }
}

export type Depot = { ok: true; chemins: string[] } | { ok: false; statut: 400 | 413 | 503; erreur: string }

/** Réencode puis range les photos dans le dossier du laveur. Rien ne reste en cas d'échec.
 *
 *  Le réencodage n'est pas un confort : il ne garde que l'image, sans position GPS ni contenu caché, quoi que le
 *  navigateur ait envoyé. */
export async function deposerPhotos(washerId: string, photos: File[]): Promise<Depot> {
  if (photos.length === 0) return { ok: true, chemins: [] }
  if (photos.length > MAX_PHOTOS_SUPPORT) return { ok: false, statut: 400, erreur: 'Quatre photos au maximum par message.' }

  const images: Buffer[] = []
  for (const photo of photos) {
    if (photo.size > POIDS_MAX_PHOTO_SUPPORT) return { ok: false, statut: 413, erreur: 'Une photo est trop lourde.' }
    const octets = new Uint8Array(await photo.arrayBuffer())
    const illisible = { ok: false, statut: 400, erreur: 'Une photo n’a pas pu être lue. Essayez en JPEG ou en PNG.' } as const
    if (!typePhoto(octets)) return illisible
    try {
      images.push(await sharp(octets, { limitInputPixels: 25_000_000 }).rotate()
        .resize({ width: COTE_MAX_PHOTO_SUPPORT, height: COTE_MAX_PHOTO_SUPPORT, fit: 'inside', withoutEnlargement: true }).webp({ quality: 82 }).toBuffer())
    } catch {
      return illisible
    }
  }

  const stockage = createAdminClient().storage.from(BUCKET)
  const dossier = `${washerId}/${randomUUID()}`
  const chemins = images.map((_, i) => `${dossier}/${i + 1}.webp`)
  const envois = await Promise.all(images.map((image, i) => stockage.upload(chemins[i], image, { contentType: 'image/webp' })))
  const echec = envois.find(e => e.error)?.error
  if (echec) {
    logger.error('support.photos.upload_failed', { washerId }, echec)
    await retirerPhotos(chemins)
    return { ok: false, statut: 503, erreur: 'Impossible d’envoyer vos photos. Réessayez.' }
  }
  return { ok: true, chemins }
}

export async function retirerPhotos(chemins: string[]): Promise<boolean> {
  if (chemins.length === 0) return true
  const { error } = await createAdminClient().storage.from(BUCKET).remove(chemins)
  if (error) logger.error('support.photos.remove_failed', { nombre: chemins.length }, error)
  return !error
}

const dansLeDossier = (washerId: string | undefined, chemin: string) =>
  !!washerId && chemin.startsWith(`${washerId}/`) && !chemin.includes('..')

/** Lien d'une minute vers une photo. `null` si le chemin n'est pas dans le dossier du laveur du fil : la colonne `photos`
 *  peut être écrite par un laveur sur ses propres messages, elle ne doit pas ouvrir le dossier d'un autre. */
export async function lienPhoto(admin: SupabaseClient, washerId: string, chemin: string | undefined): Promise<string | null> {
  if (!chemin || !dansLeDossier(washerId, chemin)) return null
  const { data, error } = await admin.storage.from(BUCKET).createSignedUrl(chemin, VALIDITE_LIEN_S)
  if (error) logger.error('support.photos.lien_failed', { washerId }, error)
  return data?.signedUrl ?? null
}

const LOT = 100

/** Efface les photos trop anciennes ; le message garde son texte. */
export async function purgerPhotosAnciennes(admin: SupabaseClient, maintenant: Date = new Date()): Promise<void> {
  const limite = new Date(maintenant)
  limite.setMonth(limite.getMonth() - CONSERVATION_PHOTOS_MOIS)
  for (let tour = 0; tour < 20; tour++) {
    const { data, error } = await admin.from('support_messages').select('id, photos, support_questions(washer_id)')
      .neq('photos', '{}').lt('created_at', limite.toISOString()).limit(LOT)
    if (error) {
      if (!migrationEnAttente(error)) logger.error('support.photos.purge_read_failed', {}, error)
      return
    }
    const lot = (data ?? []) as unknown as { id: string; photos: string[]; support_questions: { washer_id: string } | null }[]
    if (lot.length === 0) return
    // Seulement dans le dossier du laveur du fil, comme pour l'affichage, et quatre par message : une colonne remplie à la
    // main par un laveur ne doit pas bloquer l'effacement des photos des autres.
    const aRetirer = (m: typeof lot[number]) =>
      m.photos.slice(0, MAX_PHOTOS_SUPPORT).filter(c => c.length < 200 && dansLeDossier(m.support_questions?.washer_id, c))
    if (!await retirerPhotos(lot.flatMap(aRetirer))) return
    const { error: erreurMaj } = await admin.from('support_messages').update({ photos: [] }).in('id', lot.map(m => m.id))
    if (erreurMaj) { logger.error('support.photos.purge_update_failed', {}, erreurMaj); return }
  }
}

/** Compte supprimé : tout son dossier. `false` si quelque chose reste, pour que la purge reprenne au prochain passage. */
export async function purgerPhotosDuLaveur(admin: SupabaseClient, washerId: string): Promise<boolean> {
  for (let tour = 0; tour < 50; tour++) {
    const { data: dossiers, error } = await admin.storage.from(BUCKET).list(washerId, { limit: LOT })
    if (error) {
      // Stockage pas encore créé : rien à effacer.
      if (/not found/i.test(error.message)) return true
      logger.error('support.photos.list_failed', { washerId }, error)
      return false
    }
    if (!dossiers?.length) return true
    const chemins = dossiers.flatMap(d => Array.from({ length: MAX_PHOTOS_SUPPORT }, (_, i) => `${washerId}/${d.name}/${i + 1}.webp`))
    if (!await retirerPhotos(chemins)) return false
    if (dossiers.length < LOT) return true
  }
  return false
}
