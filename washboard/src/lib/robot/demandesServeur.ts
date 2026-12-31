import { randomUUID } from 'crypto'
import sharp from 'sharp'
import type { SupabaseClient } from '@supabase/supabase-js'
import { BUCKET_DEMANDES_DEVIS, SOURCE_ESSAI, SOURCE_WHATSAPP, typePhoto } from '@/lib/demandesDevis'
import { migrationEnAttente } from '@/lib/migrationEnAttente'
import { logger } from '@/lib/logger'
import { uuidValide } from '@/lib/uuid'
import type { DemandeRobot } from './demande'
import { MAX_PHOTOS_CONVERSATION } from './regles'

// Une conversation porte un identifiant. Ses photos sont rangées sous cet identifiant dès leur arrivée, avant même qu'une demande existe ;
// la demande de devis garde le même dans `reference_externe` : c'est ce qui les réunit, et ce qui évite les doublons.

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Admin = SupabaseClient<any, any, any>
const dossier = (washerId: string, conversation: string) => `${washerId}/robot/${conversation}`
const reference = (conversation: string) => `robot:${conversation}`
const COTE_MAX = 1600

/** Les photos de la conversation, dans l'ordre d'arrivée. */
async function photosRangees(admin: Admin, washerId: string, conversation: string): Promise<string[]> {
  const { data, error } = await admin.storage.from(BUCKET_DEMANDES_DEVIS).list(dossier(washerId, conversation), { limit: 100, sortBy: { column: 'name', order: 'asc' } })
  if (error) throw error
  return (data ?? []).filter(f => f.id).map(f => `${dossier(washerId, conversation)}/${f.name}`)
}

type Demande = { id: string; statut: string; photos: string[] | null }
async function demandesDe(admin: Admin, washerId: string, conversation: string): Promise<Demande[]> {
  const { data, error } = await admin.from('demandes_devis').select('id, statut, photos').eq('washer_id', washerId).in('reference_externe', references(conversation))
  if (error) throw error
  return (data ?? []) as Demande[]
}
/** Un client revient avec un autre besoin après son premier devis : une nouvelle demande, jamais plus de cinq par conversation. */
const MAX_DEMANDES = 5
const references = (conversation: string) => Array.from({ length: MAX_DEMANDES }, (_, i) => (i ? `${reference(conversation)}:${i + 1}` : reference(conversation)))

export type Rangement = { ok: true; demandeId: string | null } | { ok: false; statut: 400 | 409; erreur: string }

/** Range les photos reçues, et les ajoute à la demande de cette conversation si elle attend encore son prix. Réencodées : ni position GPS, ni contenu caché. */
export async function rangerPhotosRobot(admin: Admin, washerId: string, conversation: string, recues: Uint8Array[]): Promise<Rangement> {
  if (!uuidValide(conversation)) return { ok: false, statut: 400, erreur: 'Conversation inconnue.' }
  if ((await photosRangees(admin, washerId, conversation)).length + recues.length > MAX_PHOTOS_CONVERSATION) return { ok: false, statut: 409, erreur: 'Douze photos au maximum par conversation.' }
  const images: Buffer[] = []
  for (const octets of recues) {
    const lue = typePhoto(octets) && await sharp(octets, { limitInputPixels: 50_000_000 }).rotate().resize({ width: COTE_MAX, height: COTE_MAX, fit: 'inside', withoutEnlargement: true }).webp({ quality: 80 }).toBuffer().catch(() => null)
    if (!lue) return { ok: false, statut: 400, erreur: 'Une photo n’a pas pu être lue. Essayez-en une autre.' }
    images.push(lue)
  }
  const stockage = admin.storage.from(BUCKET_DEMANDES_DEVIS), instant = Date.now()
  const chemins = images.map((_, i) => `${dossier(washerId, conversation)}/${instant}-${i}-${randomUUID().slice(0, 8)}.webp`)
  const envois = await Promise.all(images.map((image, i) => stockage.upload(chemins[i], image, { contentType: 'image/webp' })))
  const echec = envois.find(e => e.error)?.error
  if (echec) {
    await stockage.remove(chemins)
    throw echec
  }
  const ouverte = (await demandesDe(admin, washerId, conversation)).find(d => d.statut === 'nouvelle')
  if (ouverte) await joindrePhotos(admin, washerId, conversation, ouverte.id)
  return { ok: true, demandeId: ouverte?.id ?? null }
}

/** Toutes les photos de la conversation, sauf celles d'une demande précédente. Relues à chaque fois : deux envois en même temps n'en perdent aucune. */
async function photosPour(admin: Admin, washerId: string, conversation: string, demandeId: string | null): Promise<string[]> {
  const [toutes, demandes] = await Promise.all([photosRangees(admin, washerId, conversation), demandesDe(admin, washerId, conversation)])
  const ailleurs = new Set(demandes.filter(d => d.id !== demandeId).flatMap(d => d.photos ?? []))
  return toutes.filter(p => !ailleurs.has(p))
}
async function joindrePhotos(admin: Admin, washerId: string, conversation: string, id: string): Promise<void> {
  const { error } = await admin.from('demandes_devis').update({ photos: await photosPour(admin, washerId, conversation, id), updated_at: new Date().toISOString() }).eq('id', id).eq('washer_id', washerId)
  if (error) throw error
}

/** Enregistre la demande, ou complète celle de la conversation tant que le laveur n'a pas répondu. */
export async function enregistrerDemandeRobot(admin: Admin, washerId: string, conversation: string, demande: DemandeRobot, client: { telephone: string; essai: boolean }): Promise<{ id: string; nouvelle: boolean; photos: number }> {
  if (!uuidValide(conversation)) throw new Error('Conversation inconnue')
  const deja = await demandesDe(admin, washerId, conversation), ouverte = deja.find(d => d.statut === 'nouvelle')
  const photos = await photosPour(admin, washerId, conversation, ouverte?.id ?? null)
  if (ouverte) {
    // Le statut est redit : un devis fait à l'instant ne change plus sous les yeux du laveur.
    const { data, error } = await admin.from('demandes_devis').update({ ...demande, photos, updated_at: new Date().toISOString() }).eq('id', ouverte.id).eq('washer_id', washerId).eq('statut', 'nouvelle').select('id')
    if (error) throw error
    if (data?.length) return { id: ouverte.id, nouvelle: false, photos: photos.length }
  }
  if (deja.length >= MAX_DEMANDES) throw new Error('Trop de demandes dans cette conversation')
  const id = randomUUID()
  const { error } = await admin.from('demandes_devis').insert({
    id, washer_id: washerId, ...demande, email: '', telephone: client.telephone, photos, statut: 'nouvelle',
    source: client.essai ? SOURCE_ESSAI : SOURCE_WHATSAPP, reference_externe: references(conversation)[deja.length],
  })
  if (error) throw error
  return { id, nouvelle: true, photos: photos.length }
}

const JOURS_SANS_DEMANDE = 30
const LOT = 100

/** Photos envoyées sans qu'une demande ait suivi : effacées au bout de 30 jours. Compte supprimé (`washerId`) : tout part. `false` si quelque chose reste. */
export async function purgerPhotosRobot(admin: Admin, washerId?: string, maintenant = Date.now()): Promise<boolean> {
  let laveurs = washerId ? [washerId] : []
  if (!washerId) {
    const { data, error } = await admin.from('robot_reglages').select('washer_id')
    if (error) {
      if (migrationEnAttente(error)) return true
      logger.error('robot.photos.purge_read_failed', {}, error)
      return false
    }
    laveurs = (data ?? []).map(l => l.washer_id as string)
  }
  const stockage = admin.storage.from(BUCKET_DEMANDES_DEVIS), limite = maintenant - JOURS_SANS_DEMANDE * 86_400_000
  try {
    for (const w of laveurs) for (let debut = 0; ;) {
      const { data, error } = await stockage.list(`${w}/robot`, { limit: LOT, offset: debut })
      if (error) { if (/not found/i.test(error.message)) return true; throw error }
      let gardees = 0
      for (const { name } of data ?? []) {
        const photos = await photosRangees(admin, w, name)
        // La date est dans le nom du fichier (voir rangerPhotosRobot).
        const recente = photos.some(p => Number(p.split('/').at(-1)!.split('-')[0]) > limite)
        if (!photos.length || (!washerId && (recente || (await demandesDe(admin, w, name)).length))) { gardees++; continue }
        const { error: errRetrait } = await stockage.remove(photos)
        if (errRetrait) throw errRetrait
      }
      if ((data ?? []).length < LOT) break
      debut += gardees
    }
    return true
  } catch (e) {
    logger.error('robot.photos.purge_failed', { washerId }, e)
    return false
  }
}
