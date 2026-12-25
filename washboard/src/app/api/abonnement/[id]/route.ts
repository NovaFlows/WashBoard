import { NextResponse } from 'next/server'
import { randomUUID } from 'crypto'
import { createAdminClient } from '@/lib/supabase/admin'
import { jetonAbonnementValide, jetonValide, lienAbonnement, lienContrat } from '@/lib/bookingToken'
import { uuidValide } from '@/lib/uuid'
import { rateLimit, clientIp } from '@/lib/rateLimit'
import { apresReponse } from '@/lib/apresReponse'
import { withErrorHandling } from '@/lib/apiError'
import { logger } from '@/lib/logger'
import { saisieDe } from '@/lib/dateUtils'
import { SITE_URL_FALLBACK } from '@/lib/plan'
import { lirePro, papierPourPro, signatureValide } from '@/lib/contrats'
import { chargerProposition, poserPassages, type Contrat } from '@/lib/contratsServeur'
import { prevenirSignature } from '@/lib/contratsEnvois'

type Ctx = { params: Promise<{ id: string }> }
const non = (error: string, status: number) => NextResponse.json({ error }, { status })
const chemin = (lien: string | null) => (lien ? lien.slice(SITE_URL_FALLBACK.replace(/\/$/, '').length) : null)

/** Y a-t-il un abonnement à proposer après cette réservation ? Même jeton que le récapitulatif, remis au seul client. */
export const GET = withErrorHandling('abonnement.get', async (req: Request, { params }: Ctx) => {
  const { id } = await params
  if (!uuidValide(id) || !jetonValide(id, new URL(req.url).searchParams.get('jeton'))) return NextResponse.json({ offre: null })
  if (!rateLimit(`abonnement-offre:${clientIp(req)}`, 60, 10 * 60 * 1000).ok) return NextResponse.json({ offre: null })
  const p = await chargerProposition(createAdminClient(), id)
  const lien = p && chemin(lienAbonnement(id, SITE_URL_FALLBACK))
  if (!p || !lien) return NextResponse.json({ offre: null })
  // Le rythme mis en avant : chaque mois s'il est proposé, sinon le premier.
  const o = p.offres.find(x => x.rythme === 'mois') ?? p.offres[0]
  return NextResponse.json({ offre: { rythme: o.rythme, prix: o.prix, plein: p.plein, lien } })
})

/** Le client signe son abonnement. Prix, dates et texte viennent du serveur : le navigateur n'envoie que son choix et sa signature. */
export const POST = withErrorHandling('abonnement.signer', async (req: Request, { params }: Ctx) => {
  const { id } = await params
  if (!uuidValide(id)) return non('Lien invalide', 404)
  if (!rateLimit(`abonnement-signer:${clientIp(req)}`, 20, 10 * 60 * 1000).ok) return non('Trop de requêtes. Réessayez dans quelques minutes.', 429)
  if (!jetonAbonnementValide(id, new URL(req.url).searchParams.get('j'))) return non('Lien invalide', 403)
  const corps = await req.json().catch(() => null) as { rythme?: unknown; mois?: unknown; prix?: unknown; signature?: unknown; accord?: unknown; pro?: unknown; nom?: unknown } | null
  const signature = signatureValide(corps?.signature)
  if (!signature) return non('Signez dans le cadre pour continuer.', 400)
  if (corps?.accord !== true) return non('Cochez la case pour accepter le contrat.', 400)

  const admin = createAdminClient()
  const p = await chargerProposition(admin, id)
  if (!p) return non('Cette proposition n’est plus disponible.', 409)
  const offre = p.offres.find(o => o.rythme === corps.rythme)
  if (!offre) return non('Choisissez un rythme.', 400)
  const duree = offre.durees.find(d => d.mois === (corps.mois ?? null))
  if (!duree) return non('Choisissez une durée.', 400)
  // Il signe ce qu'il a lu : un prix changé entre-temps par le laveur ne passe pas en silence.
  if (Number(corps.prix) !== offre.prix) return non('Le contrat vient de changer. Rechargez la page pour le relire.', 409)

  const { booking, laveur, fuseau } = p
  const lu = corps.pro ? lirePro(corps.pro) : null
  if (lu && !lu.ok) return non(lu.erreur, 400)
  const pro = lu?.ok ? lu.pro : null
  // Une réservation d'entreprise porte souvent le nom de la société : la personne qui signe donne le sien.
  const saisi = pro && typeof corps.nom === 'string' ? corps.nom.trim().slice(0, 120) : ''
  const signataire = saisi.length >= 2 ? saisi : booking.client_name
  const contratId = randomUUID()
  const maintenant = new Date().toISOString()
  const premier = saisieDe(new Date(booking.scheduled_at), fuseau).date
  const { data, error } = await admin.from('contrats').insert({
    id: contratId, washer_id: laveur.id, genre: 'particulier', statut: 'actif', nom: booking.client_name, entreprise: pro?.entreprise ?? null,
    email: booking.client_email.trim().toLowerCase(), telephone: booking.client_phone ?? '', adresse: booking.address,
    prestation: p.prestation, rythme: offre.rythme, prix: offre.prix, forfait: false, duree_minutes: p.dureeMinutes,
    premier_le: booking.scheduled_at, fin_le: duree.fin, genere_jusquau: premier, a_placer: [], booking_origine: id,
    papier: pro ? papierPourPro(offre.papier, duree.articlesPro, pro, signataire) : { ...offre.papier, articles: duree.articles }, signature, signe_nom: signataire, signe_le: maintenant,
    rendez_vous: {
      service_id: booking.service_id, vehicle_count: booking.vehicle_count ?? 1, vehicles_detail: booking.vehicles_detail ?? null,
      selected_addons: p.options, travel_fee: Number(booking.travel_fee ?? 0), remise_laveur: offre.remise,
      company_name: pro?.entreprise ?? null, siret: pro?.siret ?? null, billing_address: pro?.facturation || null,
      is_professional: !!pro,
    },
  }).select('*').single()
  if (error) {
    if (error.code === '23505') return non('Vous avez déjà signé cet abonnement. Le lien est dans votre e-mail.', 409)
    throw error
  }
  const { error: errLien } = await admin.from('bookings').update({ contrat_id: contratId }).eq('id', id)
  if (errLien) logger.error('abonnement.lien_failed', { bookingId: id, contratId }, errLien)
  const contrat = { ...data, prix: Number(data.prix), a_placer: [] } as Contrat
  logger.info('abonnement.signe', { contratId, washerId: laveur.id, rythme: offre.rythme })

  await apresReponse('abonnement.suite_failed', async () => {
    const { aPlacer } = await poserPassages(admin, contrat, laveur, fuseau)
    await prevenirSignature(admin, contrat, laveur, fuseau, aPlacer)
  })
  return NextResponse.json({ ok: true, lien: chemin(lienContrat(contratId, SITE_URL_FALLBACK)) }, { status: 201 })
})
