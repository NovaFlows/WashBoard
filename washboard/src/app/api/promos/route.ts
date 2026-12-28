import { NextResponse } from 'next/server'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { errorResponse } from '@/lib/apiError'
import { logger } from '@/lib/logger'
import { graceEnded, SITE_URL_FALLBACK, promosOuvertes } from '@/lib/plan'
import { sendPromos } from '@/lib/email'
import { controlerTexte, lienDesinscription, MOIS_INACTIFS_CHOIX, PROMO_PAR_ENVOI_MAX, PROMO_PAR_MOIS_MAX } from '@/lib/promos'
import { preparerPromo } from '@/lib/promosServeur'
import { libelleCode, type CodePromo } from '@/lib/codesPromo'
import { fuseauDuLaveur } from '@/lib/fuseaux'
import { lienReservationPublic } from '@/lib/slug'

// Promos par e-mail aux clients du laveur (offre Pro, lib/promos.ts). Trois actions :
//  - « apercu »  : combien de clients recevraient la promo, sans rien envoyer ;
//  - « test »    : la même promo, envoyée à l'adresse du laveur seulement ;
//  - « envoyer » : l'envoi réel, enregistré dans `promos_envoyees` (historique et plafond mensuel).

const Corps = z.object({
  action: z.enum(['apercu', 'test', 'envoyer']),
  sujet: z.string().max(500).optional(),
  message: z.string().max(5000).optional(),
  audience: z.enum(['tous', 'inactifs']).default('tous'),
  moisInactifs: z.number().refine(n => (MOIS_INACTIFS_CHOIX as readonly number[]).includes(n)).optional(),
  /** Seulement ces clients (parmi ceux qui peuvent recevoir la promo) : le laveur en a décoché ou envoie à un seul. */
  emails: z.array(z.string().max(254)).max(1000).optional(),
  /** Code promo du laveur (lib/codesPromo.ts) à glisser dans le message. */
  codeId: z.string().uuid().optional(),
})

/** Deux envois du même laveur à moins de 10 minutes : presque toujours un double clic. */
const DELAI_ENTRE_ENVOIS_MS = 10 * 60_000

export async function POST(req: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })
  const { data: washer } = await supabase.from('washers').select('*').eq('user_id', user.id).maybeSingle()
  if (!washer) return NextResponse.json({ error: 'Profil introuvable' }, { status: 404 })
  if (!promosOuvertes(washer)) {
    return NextResponse.json({ error: 'Les promos font partie de l’offre Pro.' }, { status: 403 })
  }
  // Accès coupé après la grâce de 30 jours : plus d'envoi en son nom.
  if (washer.subscription_status !== 'active' && graceEnded(washer.subscription_ends_at, washer.trial_ends_at)) {
    return NextResponse.json({ error: 'Votre abonnement est arrivé à échéance.' }, { status: 403 })
  }

  const corps = Corps.safeParse(await req.json().catch(() => null))
  if (!corps.success) return NextResponse.json({ error: 'Demande invalide' }, { status: 400 })
  const { action, audience, moisInactifs } = corps.data
  const admin = createAdminClient()

  let prep
  try {
    prep = await preparerPromo(admin, washer.id, audience, moisInactifs)
  } catch (e) {
    return errorResponse('promos.preparation', e, { washerId: washer.id })
  }

  if (action === 'apercu') {
    return NextResponse.json({
      destinataires: prep.destinataires.length,
      liste: prep.destinataires,
      possibles: prep.possibles,
      envoyesCeMois: prep.envoyesCeMois,
      plafondEnvoi: PROMO_PAR_ENVOI_MAX,
      plafondMois: PROMO_PAR_MOIS_MAX,
    })
  }

  const texte = controlerTexte(corps.data.sujet, corps.data.message)
  if (!texte.ok) return NextResponse.json({ error: texte.erreur }, { status: 400 })

  // Code promo à inclure : il doit être au laveur, en cours et pas expiré. Sa ligne est ajoutée à la fin du message (ou
  // remplace {code} si le laveur l'a placé lui-même).
  let message = texte.message
  if (corps.data.codeId) {
    const { data: code, error: errCode } = await admin.from('codes_promo').select('id, code, type_remise, valeur, fin, actif')
      .eq('id', corps.data.codeId).eq('washer_id', washer.id).maybeSingle()
    if (errCode) return errorResponse('promos.code.lecture', errCode, { washerId: washer.id })
    if (!code || !code.actif || Date.parse(code.fin) <= Date.now()) return NextResponse.json({ error: 'Ce code promo n’est plus valable.' }, { status: 400 })
    const jusqua = new Date(code.fin).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: fuseauDuLaveur(washer) })
    const ligne = `Code promo : ${code.code} (${libelleCode({ type_remise: code.type_remise, valeur: Number(code.valeur) } as Pick<CodePromo, 'type_remise' | 'valeur'>)} jusqu’au ${jusqua})`
    message = message.includes('{code}') ? message.split('{code}').join(code.code) : `${message}

${ligne}`
  }

  const base = process.env.NEXT_PUBLIC_APP_URL ?? SITE_URL_FALLBACK
  const lienReservation = lienReservationPublic(washer.slug, SITE_URL_FALLBACK)

  if (action === 'test') {
    if (!user.email) return NextResponse.json({ error: 'Aucune adresse e-mail sur votre compte.' }, { status: 400 })
    const lien = lienDesinscription(base, user.email)
    if (!lien) return errorResponse('promos.test.secret_manquant', new Error('BOOKING_LINK_SECRET absent'), { washerId: washer.id })
    const r = await sendPromos({
      washerName: washer.name, washerPhone: washer.phone, lienReservation,
      sujet: `[Test] ${texte.sujet}`, message,
      destinataires: [{ to: user.email, lienDesinscription: lien, prenom: (washer.name as string).split(' ')[0] ?? '' }],
    })
    if (r.echecs.length) return errorResponse('promos.test.echec', new Error(r.echecs[0].cause), { washerId: washer.id })
    return NextResponse.json({ ok: true, envoyeA: user.email })
  }

  // ── Envoi réel ──
  // Le laveur peut avoir décoché des clients, ou envoyer à un seul : on ne garde que les adresses demandées QUI SONT dans
  // la liste autorisée (jamais une adresse inventée par la requête).
  const demandes = corps.data.emails ? new Set(corps.data.emails.map(e => e.trim().toLowerCase())) : null
  const cibles = demandes ? prep.destinataires.filter(d => demandes.has(d.email)) : prep.destinataires
  if (cibles.length === 0) {
    return NextResponse.json({ error: 'Aucun client à qui envoyer cette promo.' }, { status: 400 })
  }
  if (cibles.length > prep.possibles) {
    const raison = prep.possibles < PROMO_PAR_ENVOI_MAX
      ? `Il vous reste ${prep.possibles} e-mail${prep.possibles > 1 ? 's' : ''} ce mois-ci (plafond de ${PROMO_PAR_MOIS_MAX} par mois).`
      : `Un envoi est limité à ${PROMO_PAR_ENVOI_MAX} clients.`
    return NextResponse.json({
      error: `Cette promo toucherait ${cibles.length} clients. ${raison} Choisissez « Ceux qui ne sont pas revenus » pour réduire la liste.`,
    }, { status: 409 })
  }

  // Seuls les envois à plusieurs comptent : le laveur qui écrit à ses clients un par un n'est pas bloqué.
  const depuis = new Date(Date.now() - DELAI_ENTRE_ENVOIS_MS).toISOString()
  let recents: unknown[] = []
  if (cibles.length > 1) {
    const { data, error: errRecents } = await admin
      .from('promos_envoyees').select('id').eq('washer_id', washer.id).gt('nb_destinataires', 1).gte('cree_le', depuis).limit(1)
    if (errRecents) return errorResponse('promos.recents', errRecents, { washerId: washer.id })
    recents = data ?? []
  }
  if (recents.length > 0) {
    return NextResponse.json({ error: 'Vous venez d’envoyer une promo. Attendez quelques minutes avant d’en envoyer une autre.' }, { status: 429 })
  }

  const destinataires = []
  for (const d of cibles) {
    const lien = lienDesinscription(base, d.email)
    // Sans clé de signature, aucun lien de désinscription : on n'envoie RIEN (un message sans lien serait illégal).
    if (!lien) return errorResponse('promos.secret_manquant', new Error('BOOKING_LINK_SECRET absent'), { washerId: washer.id })
    destinataires.push({ to: d.email, lienDesinscription: lien, prenom: d.nom.split(' ')[0] ?? d.nom })
  }

  const resultat = await sendPromos({
    washerName: washer.name, washerPhone: washer.phone, lienReservation,
    sujet: texte.sujet, message, destinataires,
  })

  const { error: errEnreg } = await admin.from('promos_envoyees').insert({
    washer_id: washer.id, sujet: texte.sujet, message,
    nb_destinataires: destinataires.length, nb_envoyes: resultat.envoyes.length, nb_echecs: resultat.echecs.length,
  })
  // L'envoi a eu lieu : on le dit, mais l'enregistrement raté se voit dans les journaux (le plafond mensuel en dépend).
  if (errEnreg) logger.error('promos.enregistrement_impossible', { washerId: washer.id }, errEnreg)
  if (resultat.echecs.length) logger.error('promos.envoi_partiel', { washerId: washer.id, echecs: resultat.echecs.length, cause: resultat.echecs[0].cause })

  return NextResponse.json({ ok: true, envoyes: resultat.envoyes.length, echecs: resultat.echecs.length })
}
