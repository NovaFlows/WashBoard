import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireWasher } from '@/lib/requireWasher'
import { errorResponse } from '@/lib/apiError'
import { logger } from '@/lib/logger'
import { uuidValide } from '@/lib/uuid'
import { sendDevisDecline } from '@/lib/email'
import { effacerDemandes } from '@/lib/demandesDevisServeur'
import { SOURCE_ESSAI, aTraiter, demandeRefusee, dureeDevisValide, type StatutDemande } from '@/lib/demandesDevis'

const DEJA_REPONDU = 'Vous avez déjà répondu à cette demande.'

/** Efface une demande d'essai (celle du robot) et ses photos. Une vraie demande se refuse : le client doit être prévenu. */
export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!uuidValide(id)) return NextResponse.json({ error: 'Demande introuvable' }, { status: 404 })
  const auth = await requireWasher()
  if (!auth.ok) return auth.response
  const { washerId } = auth.ctx
  const admin = createAdminClient()
  const { data, error } = await admin.from('demandes_devis').select('id, photos, statut, document_id').eq('id', id).eq('washer_id', washerId).eq('source', SOURCE_ESSAI).maybeSingle()
  if (error) return errorResponse('demandes_devis.delete.lecture', error, { washerId })
  if (!data || !aTraiter({ statut: data.statut as StatutDemande, document_id: data.document_id })) return NextResponse.json({ error: 'Demande introuvable' }, { status: 404 })
  if (!await effacerDemandes(admin, [data])) return NextResponse.json({ error: 'Suppression impossible. Réessayez.' }, { status: 500 })
  return NextResponse.json({ ok: true })
}

/** Réponse du laveur : `{ action: 'refuser', canal }` (WhatsApp : le message part de son téléphone, rien à envoyer ici), `{ action: 'reprendre' }` (une demande refusée revient à traiter), ou `{ action: 'rattacher', documentId, dureeMinutes }` une fois le devis créé. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!uuidValide(id)) return NextResponse.json({ error: 'Demande introuvable' }, { status: 404 })
  const auth = await requireWasher()
  if (!auth.ok) return auth.response
  const { washerId } = auth.ctx
  const admin = createAdminClient()

  const { data: demande, error } = await admin
    .from('demandes_devis').select('id, statut, document_id, nom, email').eq('id', id).eq('washer_id', washerId).maybeSingle()
  if (error) return errorResponse('demandes_devis.patch.lecture', error, { washerId })
  if (!demande) return NextResponse.json({ error: 'Demande introuvable' }, { status: 404 })
  const statut = demande.statut as StatutDemande
  const corps = await req.json().catch(() => null) as { action?: unknown; canal?: unknown; documentId?: unknown; dureeMinutes?: unknown } | null
  const reprendre = corps?.action === 'reprendre'
  if (!(reprendre ? demandeRefusee : aTraiter)({ statut, document_id: demande.document_id })) {
    return NextResponse.json({ error: reprendre ? 'Cette demande n’est plus refusée.' : DEJA_REPONDU }, { status: 409 })
  }
  // Le statut lu est redit à l'écriture : deux appuis ne comptent qu'une fois.
  const ecrire = (valeurs: Record<string, unknown>) => admin
    .from('demandes_devis').update({ ...valeurs, updated_at: new Date().toISOString() })
    .eq('id', id).eq('washer_id', washerId).eq('statut', statut).select('id')

  if (reprendre) {
    const { data: maj, error: errMaj } = await ecrire({ statut: 'nouvelle' })
    if (errMaj) return errorResponse('demandes_devis.patch.reprendre', errMaj, { washerId })
    if (!maj?.length) return NextResponse.json({ error: 'Cette demande n’est plus refusée.' }, { status: 409 })
    return NextResponse.json({ statut: 'nouvelle' })
  }

  if (corps?.action === 'refuser') {
    const { data: maj, error: errMaj } = await ecrire({ statut: 'refusee_laveur' })
    if (errMaj) return errorResponse('demandes_devis.patch.refuser', errMaj, { washerId })
    if (!maj?.length) return NextResponse.json({ error: DEJA_REPONDU }, { status: 409 })
    if (corps.canal !== 'whatsapp') {
      try {
        const { data: laveur } = await admin.from('washers').select('name').eq('id', washerId).maybeSingle()
        const { error: errEmail } = await sendDevisDecline({ to: demande.email, clientName: demande.nom, washerName: laveur?.name ?? 'Votre laveur' })
        if (errEmail) throw errEmail
      } catch (e) {
        logger.error('demandes_devis.refus.email_failed', { demandeId: id, washerId }, e)
        // Le client n'est pas prévenu : la demande revient « à chiffrer », le laveur peut réessayer ou passer par WhatsApp.
        const { error: errRetour } = await admin.from('demandes_devis').update({ statut }).eq('id', id).eq('washer_id', washerId).eq('statut', 'refusee_laveur')
        if (errRetour) return errorResponse('demandes_devis.patch.refus_retour', errRetour, { washerId })
        return NextResponse.json({ error: 'L’e-mail n’est pas parti. Réessayez, ou prévenez le client par WhatsApp.' }, { status: 422 })
      }
    }
    return NextResponse.json({ statut: 'refusee_laveur' })
  }

  if (corps?.action === 'rattacher') {
    const duree = dureeDevisValide(corps.dureeMinutes)
    if (typeof corps.documentId !== 'string' || !uuidValide(corps.documentId) || !duree) {
      return NextResponse.json({ error: 'Devis ou durée invalide' }, { status: 400 })
    }
    // Le devis doit être au même laveur : sinon un identifiant deviné montrerait le devis d'un autre à ce client.
    const { data: document, error: errDocument } = await admin
      .from('documents').select('id').eq('id', corps.documentId).eq('washer_id', washerId).eq('genre', 'devis').maybeSingle()
    if (errDocument) return errorResponse('demandes_devis.patch.document', errDocument, { washerId })
    if (!document) return NextResponse.json({ error: 'Devis introuvable' }, { status: 404 })
    const { data: maj, error: errMaj } = await ecrire({ statut: 'devis_envoye', document_id: document.id, duree_minutes: duree })
    if (errMaj) return errorResponse('demandes_devis.patch.rattacher', errMaj, { washerId })
    if (!maj?.length) return NextResponse.json({ error: DEJA_REPONDU }, { status: 409 })
    logger.info('demandes_devis.devis_fait', { demandeId: id, washerId, documentId: document.id })
    return NextResponse.json({ statut: 'devis_envoye' })
  }
  return NextResponse.json({ error: 'Action inconnue' }, { status: 400 })
}
