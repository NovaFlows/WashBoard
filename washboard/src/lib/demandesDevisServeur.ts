import type { SupabaseClient } from '@supabase/supabase-js'
import { hasFeature, type AbonnementInfo } from '@/lib/plan'
import { migrationEnAttente } from '@/lib/migrationEnAttente'
import { logger } from '@/lib/logger'
import { BUCKET_DEMANDES_DEVIS, devisEnLigneOuvert, limiteConservationDevis } from '@/lib/demandesDevis'

/** Le laveur propose-t-il « Demander un devis » sur sa page ? Fonction ouverte pour lui, offre qui comprend les devis, réglage allumé.
 *  Colonne lue à part : absente avant le SQL, l'onglet n'apparaît simplement pas. */
export async function devisPropose(admin: SupabaseClient, washer: AbonnementInfo & { id: string }): Promise<boolean> {
  if (!devisEnLigneOuvert(washer.slug) || !hasFeature(washer, 'facturation')) return false
  const { data, error } = await admin.from('washers').select('demandes_devis').eq('id', washer.id).maybeSingle()
  if (error) {
    if (!migrationEnAttente(error)) logger.error('demandes_devis.reglage.read_failed', { washerId: washer.id }, error)
    return false
  }
  return (data as { demandes_devis?: unknown } | null)?.demandes_devis === true
}

const VALIDITE_LIEN_S = 60 * 60

/** Liens temporaires (1 h) vers les photos d'un ou plusieurs dossiers : chemin → adresse. */
export async function liensPhotos(admin: SupabaseClient, chemins: string[]): Promise<Map<string, string>> {
  if (chemins.length === 0) return new Map()
  const { data, error } = await admin.storage.from(BUCKET_DEMANDES_DEVIS).createSignedUrls(chemins, VALIDITE_LIEN_S)
  if (error) { logger.error('demandes_devis.photos.liens_failed', {}, error); return new Map() }
  return new Map((data ?? []).flatMap(l => (l.path && l.signedUrl ? [[l.path, l.signedUrl] as const] : [])))
}

/** Efface les photos puis les demandes. Les photos d'abord : une ligne effacée la première laisserait des photos introuvables. */
export async function effacerDemandes(admin: SupabaseClient, demandes: { id: string; photos: string[] | null }[]): Promise<boolean> {
  if (demandes.length === 0) return true
  const chemins = demandes.flatMap(d => d.photos ?? [])
  if (chemins.length > 0) {
    const { error } = await admin.storage.from(BUCKET_DEMANDES_DEVIS).remove(chemins)
    if (error) { logger.error('demandes_devis.photos.remove_failed', { nombre: chemins.length }, error); return false }
  }
  const { error } = await admin.from('demandes_devis').delete().in('id', demandes.map(d => d.id))
  if (error) { logger.error('demandes_devis.delete_failed', { nombre: demandes.length }, error); return false }
  return true
}

const LOT = 100

/** Purge : toutes les demandes d'un compte supprimé, ou celles dont la conservation est dépassée. `false` si un effacement a échoué. */
export async function purgerDemandesDevis(admin: SupabaseClient, washerId?: string): Promise<boolean> {
  for (let tour = 0; tour < 50; tour++) {
    const base = admin.from('demandes_devis').select('id, photos')
    const { data, error } = await (washerId ? base.eq('washer_id', washerId) : base.lt('updated_at', limiteConservationDevis())).limit(LOT)
    if (error) {
      if (migrationEnAttente(error)) return true
      logger.error('demandes_devis.purge.read_failed', { washerId }, error)
      return false
    }
    const lot = (data ?? []) as { id: string; photos: string[] | null }[]
    if (!await effacerDemandes(admin, lot)) return false
    if (lot.length < LOT) return true
  }
  return true
}

/** La demande rattachée à un document, ou `null` (devis écrit à la main, table pas encore créée). */
export async function demandeDuDocument(admin: SupabaseClient, documentId: string): Promise<{ id: string; booking_id: string | null; statut: string } | null> {
  const { data, error } = await admin.from('demandes_devis').select('id, booking_id, statut').eq('document_id', documentId).maybeSingle()
  if (error && !migrationEnAttente(error)) logger.error('demandes_devis.document.read_failed', { documentId }, error)
  return error ? null : (data as { id: string; booking_id: string | null; statut: string } | null)
}
