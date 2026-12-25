import { NextResponse } from 'next/server'
import { randomUUID } from 'crypto'
import { z } from 'zod'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireWasher } from '@/lib/requireWasher'
import { rateLimit, cleanupRateLimit, clientIp } from '@/lib/rateLimit'
import { refusAntiRobot, MESSAGE_REFUS_ROBOT } from '@/lib/antiRobot'
import { normalizePhone } from '@/lib/phone'
import { migrationEnAttente } from '@/lib/migrationEnAttente'
import { errorResponse, withErrorHandling } from '@/lib/apiError'
import { apresReponse } from '@/lib/apresReponse'
import { logger } from '@/lib/logger'
import { notifierLaveur } from '@/lib/push'
import { sendLaveurDemandeDevis } from '@/lib/email'
import { dateStrParis, minuitParisUTC } from '@/lib/dateUtils'
import { devisPropose, liensPhotos } from '@/lib/demandesDevisServeur'
import { BESOIN_MAX, BUCKET_DEMANDES_DEVIS, MAX_PHOTOS, POIDS_MAX_PHOTO, devisEnLigneOuvert, typePhoto } from '@/lib/demandesDevis'
import { uuidValide } from '@/lib/uuid'
import { lirePro } from '@/lib/contrats'
import { verdictZone } from '@/lib/zone'
import { getMapsApiKey } from '@/lib/googleMaps'
import type { ZoneConfig } from '@/types'
import { lienDevis } from '@/lib/bookingToken'
import { SITE_URL_FALLBACK } from '@/lib/plan'

const PAR_CONNEXION = 4
const FENETRE_MS = 10 * 60 * 1000
const PAR_JOUR_ET_LAVEUR = 30
/** Demandes sans réponse qu'un même client peut avoir chez un laveur. */
const EN_ATTENTE_PAR_CLIENT = 3

const Demande = z.object({
  washer_id: z.string().uuid(),
  nom: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email().max(200),
  telephone: z.string().trim().min(6).max(30),
  adresse: z.string().trim().min(6).max(300),
  objet: z.string().trim().min(1).max(60),
  besoin: z.string().trim().max(BESOIN_MAX),
  entreprise: z.string().max(120).optional(),
  siret: z.string().max(40).optional(),
  preuve_ouverture: z.string().max(200).optional(),
  preuve_humain: z.string().max(4096).optional(),
})

/** Les demandes reçues par le laveur connecté. `?rdv=<id>` : seulement celle rattachée à ce rendez-vous. `?compte=1` : combien attendent un prix. */
export async function GET(req: Request) {
  const auth = await requireWasher()
  if (!auth.ok) return auth.response
  const { washerId } = auth.ctx
  const admin = createAdminClient()

  const parametres = new URL(req.url).searchParams
  const rdv = parametres.get('rdv')
  if (rdv !== null && !uuidValide(rdv)) return NextResponse.json({ error: 'Rendez-vous inconnu' }, { status: 400 })

  const { data: fiche } = await admin.from('washers').select('slug').eq('id', washerId).maybeSingle()
  const compte = parametres.get('compte') !== null
  if (!devisEnLigneOuvert(fiche?.slug)) return NextResponse.json(compte ? { aTraiter: 0 } : { demandes: [] })

  if (compte) {
    // Même règle que `aTraiter` (lib/demandesDevis.ts).
    const { count, error } = await admin.from('demandes_devis').select('id', { count: 'exact', head: true })
      .eq('washer_id', washerId).or('statut.eq.nouvelle,and(statut.eq.devis_envoye,document_id.is.null)')
    if (error && !migrationEnAttente(error)) return errorResponse('demandes_devis.compte.db', error, { washerId })
    return NextResponse.json({ aTraiter: count ?? 0 }, { headers: { 'Cache-Control': 'no-store' } })
  }

  const base = admin.from('demandes_devis').select('*').eq('washer_id', washerId)
  const { data, error } = await (rdv ? base.eq('booking_id', rdv) : base).order('created_at', { ascending: false }).limit(200)
  if (error) {
    if (migrationEnAttente(error)) return NextResponse.json({ demandes: [] })
    return errorResponse('demandes_devis.get.db', error, { washerId })
  }
  const demandes = data ?? []
  const liens = await liensPhotos(admin, demandes.flatMap(d => (d.photos as string[] | null) ?? []))
  const site = process.env.NEXT_PUBLIC_APP_URL ?? SITE_URL_FALLBACK
  return NextResponse.json(
    { demandes: demandes.map(d => ({ ...d, lien: d.document_id ? lienDevis(d.id, site) : null, photos: ((d.photos as string[] | null) ?? []).flatMap(p => liens.get(p) ?? []) })) },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}

/** Une demande envoyée depuis la page publique (formulaire avec photos). Aucun créneau n'est bloqué. */
export const POST = withErrorHandling('demandes_devis.post', async (req: Request) => {
  cleanupRateLimit()
  const ip = clientIp(req)
  const limite = rateLimit(`devis:${ip}`, PAR_CONNEXION, FENETRE_MS)
  if (!limite.ok) {
    return NextResponse.json({ error: 'Trop de demandes. Réessayez dans quelques minutes.' }, { status: 429, headers: { 'Retry-After': String(limite.retryAfter) } })
  }

  const formulaire = await req.formData().catch(() => null)
  if (!formulaire) return NextResponse.json({ error: 'Demande invalide' }, { status: 400 })
  // Champ piège : un robot le remplit. On lui répond « envoyé » sans rien enregistrer.
  if (String(formulaire.get('hp') ?? '').trim()) return NextResponse.json({ ok: true }, { status: 201 })

  const champs = Object.fromEntries([...formulaire.entries()].filter(([, v]) => typeof v === 'string'))
  const lu = Demande.safeParse(champs)
  if (!lu.success) return NextResponse.json({ error: 'Vérifiez vos coordonnées et votre adresse.' }, { status: 400 })
  const { preuve_ouverture, preuve_humain, washer_id: washerId, entreprise, siret, ...demande } = lu.data
  // Vide : un particulier. Même contrôle que l'abonnement d'un professionnel.
  const luPro = entreprise || siret ? lirePro({ entreprise, siret }) : null
  if (luPro && !luPro.ok) return NextResponse.json({ error: luPro.erreur }, { status: 400 })
  const pro = luPro?.ok ? { entreprise: luPro.pro.entreprise, siret: luPro.pro.siret } : null

  const fichiers = formulaire.getAll('photos').filter((f): f is File => f instanceof File && f.size > 0)
  if (fichiers.length > MAX_PHOTOS) return NextResponse.json({ error: 'Six photos au maximum.' }, { status: 400 })
  if (!demande.besoin && fichiers.length === 0) return NextResponse.json({ error: 'Ajoutez une photo ou décrivez votre besoin.' }, { status: 400 })
  const telephone = normalizePhone(demande.telephone)
  if (!telephone) return NextResponse.json({ error: 'Numéro de téléphone invalide.' }, { status: 400 })

  const refus = await refusAntiRobot({ preuve_ouverture, preuve_humain }, ip, { route: 'demandes-devis', washerId })
  if (refus) return NextResponse.json({ error: MESSAGE_REFUS_ROBOT }, { status: 403 })

  const admin = createAdminClient()
  const { data: laveur, error: errLaveur } = await admin
    .from('washers')
    .select('id, user_id, name, slug, account_status, is_preview, plan, grandfathered, created_at, subscription_status, trial_ends_at, subscription_ends_at, pro_offert_jusqu_au, zone_config')
    .eq('id', washerId)
    .maybeSingle()
  if (errLaveur) return errorResponse('demandes_devis.post.washer', errLaveur, { washerId })
  if (!laveur || laveur.is_preview || (laveur.account_status && laveur.account_status !== 'active') || !await devisPropose(admin, laveur)) {
    return NextResponse.json({ error: 'Ce prestataire ne prend pas de demande de devis en ligne.' }, { status: 403 })
  }

  const compter = () => admin.from('demandes_devis').select('id', { count: 'exact', head: true }).eq('washer_id', washerId)
  const [duJour, parEmail, parTelephone] = await Promise.all([
    compter().gte('created_at', minuitParisUTC(dateStrParis()).toISOString()),
    compter().eq('statut', 'nouvelle').eq('email', demande.email),
    compter().eq('statut', 'nouvelle').eq('telephone', telephone),
  ])
  const errCompte = duJour.error ?? parEmail.error ?? parTelephone.error
  if (errCompte) return errorResponse('demandes_devis.post.comptage', errCompte, { washerId })
  if (Math.max(parEmail.count ?? 0, parTelephone.count ?? 0) >= EN_ATTENTE_PAR_CLIENT) {
    return NextResponse.json({ error: 'Vous avez déjà des demandes en attente chez ce prestataire. Il va vous répondre.' }, { status: 429 })
  }
  if ((duJour.count ?? 0) >= PAR_JOUR_ET_LAVEUR) {
    logger.warn('demandes_devis.plafond_du_jour', { washerId, ip })
    return NextResponse.json({ error: 'Ce prestataire a reçu trop de demandes aujourd’hui. Réessayez demain.' }, { status: 429 })
  }

  // Même règle que la réservation. Le formulaire prévient déjà pendant la saisie : ici, c'est le vrai contrôle.
  const zone = await verdictZone(laveur.zone_config as ZoneConfig | null, demande.adresse, getMapsApiKey(), { washerId })
  if (!zone.allowed) {
    logger.warn('demandes_devis.hors_zone', { washerId, distanceKm: zone.distance_km, departement: zone.department })
    return NextResponse.json({ error: 'Cette adresse est en dehors de la zone desservie par ce prestataire.' }, { status: 409 })
  }

  const id = randomUUID()
  const photos: { chemin: string; octets: Uint8Array; type: string }[] = []
  for (const [i, fichier] of fichiers.entries()) {
    if (fichier.size > POIDS_MAX_PHOTO) return NextResponse.json({ error: 'Une photo est trop lourde. Retirez-la ou reprenez-la.' }, { status: 413 })
    const octets = new Uint8Array(await fichier.arrayBuffer())
    const nature = typePhoto(octets)
    if (!nature) return NextResponse.json({ error: 'Une photo n’a pas pu être lue. Essayez en JPEG ou en PNG.' }, { status: 400 })
    photos.push({ chemin: `${washerId}/${id}/${i + 1}.${nature.extension}`, octets, type: nature.type })
  }

  const stockage = admin.storage.from(BUCKET_DEMANDES_DEVIS)
  const chemins = photos.map(p => p.chemin)
  const retirer = async () => {
    if (chemins.length === 0) return
    const { error } = await stockage.remove(chemins)
    if (error) logger.error('demandes_devis.photos.orphelines', { washerId, demandeId: id }, error)
  }
  const envois = await Promise.all(photos.map(p => stockage.upload(p.chemin, p.octets, { contentType: p.type })))
  const errEnvoi = envois.find(e => e.error)?.error
  if (errEnvoi) {
    await retirer()
    return errorResponse('demandes_devis.post.photos', errEnvoi, { washerId })
  }

  const ligne = { id, washer_id: washerId, ...demande, telephone, photos: chemins }
  let { error } = await admin.from('demandes_devis').insert(pro ? { ...ligne, ...pro } : ligne)
  // Colonnes pas encore créées : l'entreprise rejoint l'explication, la demande n'est pas perdue.
  if (pro && error && migrationEnAttente(error)) {
    ({ error } = await admin.from('demandes_devis').insert({ ...ligne, besoin: `Professionnel : ${pro.entreprise}, SIRET ${pro.siret}\n${demande.besoin}`.slice(0, BESOIN_MAX) }))
  }
  if (error) {
    await retirer()
    return errorResponse('demandes_devis.post.insert', error, { washerId })
  }
  logger.info('demandes_devis.recue', { demandeId: id, washerId, photos: photos.length })

  const qui = pro ? `${demande.nom} (${pro.entreprise})` : demande.nom
  await apresReponse('demandes_devis.prevenir.failed', async () => {
    const quoi = photos.length > 0 ? `${demande.objet} · ${photos.length} photo${photos.length > 1 ? 's' : ''}` : demande.objet
    await Promise.all([
      notifierLaveur(washerId, {
        title: '📷 Demande de devis', body: `👤 ${qui}\n${quoi}`,
        url: `/dashboard/chiffres/documents?demande=${id}`, tag: `devis-${id}`,
      }).catch(e => logger.error('demandes_devis.push_failed', { demandeId: id }, e)),
      (async () => {
        const { data: { user } } = await admin.auth.admin.getUserById(laveur.user_id)
        if (!user?.email) return
        const { error: errEmail } = await sendLaveurDemandeDevis({
          to: user.email, washerName: laveur.name, demandeId: id, clientName: qui, clientPhone: telephone,
          adresse: demande.adresse, objet: demande.objet, besoin: demande.besoin, photos: photos.length,
        })
        if (errEmail) throw errEmail
      })().catch(e => logger.error('demandes_devis.email_failed', { demandeId: id }, e)),
    ])
  })
  return NextResponse.json({ ok: true }, { status: 201 })
})
