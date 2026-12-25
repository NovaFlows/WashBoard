import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { jetonContratValide } from '@/lib/bookingToken'
import { uuidValide } from '@/lib/uuid'
import { rateLimit, clientIp } from '@/lib/rateLimit'
import { apresReponse } from '@/lib/apresReponse'
import { withErrorHandling } from '@/lib/apiError'
import { verdictAnnulation } from '@/lib/annulationClient'
import { arretEnLigne, signatureValide } from '@/lib/contrats'
import { arreterContrat, chargerContrat, deplacerLavage, lavagesAVenir, poserPassages, sauterLavage, type Contrat } from '@/lib/contratsServeur'
import { prevenirArret, prevenirLavage, prevenirRefus, prevenirSignature } from '@/lib/contratsEnvois'

// Ce que fait le client depuis le lien signé de son contrat : signer ou refuser, puis sauter, déplacer ou arrêter.

const non = (error: string, status: number) => NextResponse.json({ error }, { status })

export const POST = withErrorHandling('contrat_client.post', async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params
  if (!uuidValide(id)) return non('Lien invalide', 404)
  if (!rateLimit(`contrat-client:${clientIp(req)}`, 30, 10 * 60 * 1000).ok) return non('Trop de requêtes. Réessayez dans quelques minutes.', 429)
  if (!jetonContratValide(id, new URL(req.url).searchParams.get('j'))) return non('Lien invalide', 403)
  const corps = await req.json().catch(() => null) as Record<string, unknown> | null
  const admin = createAdminClient()
  const ctx = await chargerContrat(admin, id)
  if (!ctx) return non('Contrat introuvable', 404)
  const { contrat, laveur, fuseau } = ctx
  const maintenant = new Date()

  /** Une seule fois, même si deux envois arrivent ensemble. */
  const passer = async (champs: Partial<Contrat>) => {
    const { data, error } = await admin.from('contrats').update({ ...champs, updated_at: maintenant.toISOString() }).eq('id', id).eq('statut', 'envoye').select('id')
    if (error) throw error
    return (data?.length ?? 0) > 0
  }

  if (corps?.action === 'signer') {
    const signature = signatureValide(corps.signature)
    const nom = typeof corps.nom === 'string' ? corps.nom.trim().slice(0, 120) : ''
    if (nom.length < 2) return non('Indiquez votre nom.', 400)
    if (!signature) return non('Signez dans le cadre pour continuer.', 400)
    if (corps.accord !== true) return non('Cochez la case pour accepter le contrat.', 400)
    const champs = { statut: 'actif' as const, signature, signe_nom: nom, signe_le: maintenant.toISOString() }
    if (!await passer(champs)) return non('Ce contrat n’attend plus de signature.', 409)
    const signe = { ...contrat, ...champs }
    await apresReponse('contrat_client.suite_failed', async () => {
      const { aPlacer } = await poserPassages(admin, signe, laveur, fuseau, maintenant)
      await prevenirSignature(admin, signe, laveur, fuseau, aPlacer)
    })
    return NextResponse.json({ ok: true })
  }

  if (corps?.action === 'refuser') {
    if (!await passer({ statut: 'refuse' })) return non('Ce contrat n’attend plus de signature.', 409)
    await apresReponse('contrat_client.refus_failed', () => prevenirRefus(admin, contrat, laveur))
    return NextResponse.json({ ok: true })
  }

  if (contrat.statut !== 'actif') return non('Ce contrat n’est plus en cours.', 409)

  if (corps?.action === 'arreter') {
    if (!arretEnLigne(contrat)) return non('Ce contrat a une durée fixée. Contactez votre prestataire pour l’arrêter.', 409)
    const gardes = await arreterContrat(admin, contrat, laveur, 'client', maintenant)
    if (!gardes) return non('Ce contrat n’est plus en cours.', 409)
    await apresReponse('contrat_client.arret_failed', () => prevenirArret(admin, contrat, laveur, fuseau, 'client', gardes))
    return NextResponse.json({ ok: true })
  }

  if (corps?.action !== 'sauter' && corps?.action !== 'deplacer') return non('Action inconnue', 400)
  // Le premier rendez-vous, pris avant l'abonnement, garde ses propres règles (acompte, lien d'annulation).
  const lavage = (await lavagesAVenir(admin, id, maintenant)).find(b => b.id === corps.lavage && b.id !== contrat.booking_origine)
  if (!lavage) return non('Ce lavage n’est plus modifiable.', 409)
  if (!verdictAnnulation(lavage, maintenant).ok) return non('Il reste moins de 24 h avant ce lavage. Contactez votre prestataire.', 409)

  if (corps.action === 'sauter') {
    if (!await sauterLavage(admin, contrat, laveur, fuseau, lavage)) return non('Ce lavage n’est plus modifiable.', 409)
    await apresReponse('contrat_client.saut_failed', () => prevenirLavage(contrat, laveur, fuseau, 'saute', lavage.scheduled_at))
    return NextResponse.json({ ok: true })
  }
  const debut = new Date(String(corps.scheduled_at ?? ''))
  if (Number.isNaN(debut.getTime())) return non('Choisissez un créneau.', 400)
  const refus = await deplacerLavage(admin, contrat, laveur, fuseau, lavage, debut.toISOString())
  if (refus) return non(refus, 409)
  await apresReponse('contrat_client.deplacement_failed', () => prevenirLavage(contrat, laveur, fuseau, 'deplace', lavage.scheduled_at, debut.toISOString()))
  return NextResponse.json({ ok: true })
})
