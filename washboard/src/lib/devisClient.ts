import type { createAdminClient } from '@/lib/supabase/admin'
import type { FactureContenu } from '@/lib/facture'
import { logger } from '@/lib/logger'
import { fuseauDuLaveur } from '@/lib/fuseaux'
import { dateStrParis } from '@/lib/dateUtils'
import { DUREE_MIN, etatDevisClient, type StatutDemande } from '@/lib/demandesDevis'

type Admin = ReturnType<typeof createAdminClient>

/** Tout ce que la page « Votre devis » et ses réponses lisent, au même endroit : ce que le client voit est ce qui est vérifié à l'envoi. */
export async function chargerDevisClient(admin: Admin, demandeId: string) {
  const { data: demande, error } = await admin
    .from('demandes_devis')
    .select('id, washer_id, statut, nom, email, telephone, adresse, objet, besoin, photos, document_id, booking_id, duree_minutes')
    .eq('id', demandeId)
    .maybeSingle()
  if (error) { logger.error('devis_client.demande.read_failed', { demandeId }, error); return null }
  if (!demande) return null

  const [{ data: laveur, error: errLaveur }, { data: document, error: errDocument }] = await Promise.all([
    admin.from('washers').select('*').eq('id', demande.washer_id).maybeSingle(),
    demande.document_id
      ? admin.from('documents').select('id, statut, numero, contenu, valable_jusquau').eq('id', demande.document_id).eq('washer_id', demande.washer_id).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ])
  if (errLaveur || errDocument) logger.error('devis_client.read_failed', { demandeId }, errLaveur ?? errDocument)
  if (!laveur || (laveur.account_status && laveur.account_status !== 'active')) return null

  const fuseau = fuseauDuLaveur(laveur)
  const statut = demande.statut as StatutDemande
  return {
    demande: { ...demande, statut, photos: (demande.photos as string[] | null) ?? [] },
    laveur,
    document: document ? { ...document, contenu: document.contenu as FactureContenu } : null,
    dureeMinutes: Math.max(DUREE_MIN, Number(demande.duree_minutes ?? 60)),
    fuseau,
    etat: etatDevisClient({ statut, booking_id: demande.booking_id }, document, dateStrParis(new Date(), fuseau)),
  }
}
