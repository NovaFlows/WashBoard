import { NextResponse } from 'next/server'
import { randomUUID } from 'crypto'
import { createAdminClient } from '@/lib/supabase/admin'
import { apresReponse } from '@/lib/apresReponse'
import { errorResponse, withErrorHandling } from '@/lib/apiError'
import { jetonDepotValide } from '@/lib/bookingToken'
import { dateStrParis, minuitParisUTC } from '@/lib/dateUtils'
import { sendLaveurDemandeDevis } from '@/lib/email'
import { lireDemandeRecue, liaisonOuverte } from '@/lib/liaison'
import { lireLiaison, TABLE_LIAISONS } from '@/lib/liaisonServeur'
import { logger } from '@/lib/logger'
import { hasFeature } from '@/lib/plan'
import { notifierLaveur } from '@/lib/push'
import { cleanupRateLimit, rateLimit } from '@/lib/rateLimit'
import { uuidValide } from '@/lib/uuid'

// Une demande déposée par le formulaire de publicité du laveur (Meta, Google, Make, Zapier, son site) : elle rejoint ses demandes de
// devis. L'adresse secrète ne permet QUE ce dépôt : elle ne lit rien et ne prend aucun rendez-vous. Règles : lib/liaison.ts.

const PAR_MINUTE = 60
const PAR_JOUR = 200
const TAILLE_MAX = 32 * 1024
const DOUBLON_MS = 10 * 60 * 1000

const refus = (erreur: string, status: number) => NextResponse.json({ ok: false, error: erreur }, { status })

async function lireCorps(req: Request): Promise<Record<string, unknown> | 'trop_lourd' | null> {
  if (Number(req.headers.get('content-length') ?? 0) > TAILLE_MAX) return 'trop_lourd'
  const brut = await req.text().catch(() => '')
  if (brut.length > TAILLE_MAX) return 'trop_lourd'
  if (req.headers.get('content-type')?.includes('application/x-www-form-urlencoded')) return Object.fromEntries(new URLSearchParams(brut))
  try {
    const lu: unknown = JSON.parse(brut)
    // Make et n8n envoient parfois une liste d'un seul élément.
    const corps = Array.isArray(lu) && lu.length === 1 ? lu[0] : lu
    return corps && typeof corps === 'object' && !Array.isArray(corps) ? corps as Record<string, unknown> : null
  } catch { return null }
}

export const POST = withErrorHandling('demandes_recues.post', async (req: Request, { params }: { params: Promise<{ cle: string }> }) => {
  const [washerId, jeton] = (await params).cle.split('.')
  if (!uuidValide(washerId) || !jeton) return refus('Adresse inconnue.', 404)
  cleanupRateLimit()
  const limite = rateLimit(`depot:${washerId}`, PAR_MINUTE, 60_000)
  if (!limite.ok) return NextResponse.json({ ok: false, error: 'Trop de demandes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': String(limite.retryAfter) } })

  const admin = createAdminClient()
  const liaison = await lireLiaison(admin, washerId)
  if (!liaison?.reception || !jetonDepotValide(washerId, liaison.version, jeton)) return refus('Adresse inconnue.', 404)

  const corps = await lireCorps(req)
  if (corps === 'trop_lourd') return refus('Demande trop lourde.', 413)
  if (!corps) return refus('Envoyez du JSON ou un formulaire.', 400)
  const { data: laveur, error: errLaveur } = await admin.from('washers').select('*').eq('id', washerId).maybeSingle()
  if (errLaveur) return errorResponse('demandes_recues.washer', errLaveur, { washerId })
  if (!laveur || (laveur.account_status && laveur.account_status !== 'active') || !liaisonOuverte(laveur.slug) || !hasFeature(laveur, 'facturation')) {
    return refus('Ce compte ne reçoit pas de demandes.', 403)
  }

  const tracer = () => admin.from(TABLE_LIAISONS).update({ derniere_demande: new Date().toISOString() }).eq('washer_id', washerId)
    .then(({ error: e }) => { if (e) logger.error('demandes_recues.trace_failed', { washerId }, e) })
  // Google Ads attend exactement un code 200 et « {} ».
  const google = 'google_key' in corps || 'user_column_data' in corps
  const recu = (reponse: Record<string, unknown>) => NextResponse.json(google ? {} : { ok: true, ...reponse })

  // Le bouton « Envoyer les données de test » de Google Ads : le laveur voit que ça marche, sans fausse demande à supprimer.
  if (google && corps.is_test === true) {
    await tracer()
    return recu({})
  }

  const lue = lireDemandeRecue(corps)
  if (!lue.ok) return refus(lue.erreur, 422)
  const { reference, source, ...demande } = lue.demande

  // `test: true` : WashBoard répond ce qu'il a compris, sans rien enregistrer ni prévenir personne.
  if (corps.test === true || corps.test === 'true') return NextResponse.json({ ok: true, test: true, compris: lue.demande })

  // Un outil qui n'a pas reçu la réponse renvoie la même demande : elle ne compte qu'une fois.
  const recente = admin.from('demandes_devis').select('id').eq('washer_id', washerId).eq('telephone', demande.telephone).eq('email', demande.email)
    .eq('objet', demande.objet).eq('besoin', demande.besoin).gte('created_at', new Date(Date.now() - DOUBLON_MS).toISOString()).limit(1).maybeSingle()
  const [deja, duJour] = await Promise.all([
    reference ? admin.from('demandes_devis').select('id').eq('washer_id', washerId).eq('reference_externe', reference).limit(1).maybeSingle() : recente,
    admin.from('demandes_devis').select('id', { count: 'exact', head: true }).eq('washer_id', washerId).gte('created_at', minuitParisUTC(dateStrParis()).toISOString()),
  ])
  const errLecture = deja.error ?? duJour.error
  if (errLecture) return errorResponse('demandes_recues.lecture', errLecture, { washerId })
  if (deja.data) return recu({ deja_recue: true, id: deja.data.id })
  if ((duJour.count ?? 0) >= PAR_JOUR) {
    logger.warn('demandes_recues.plafond_du_jour', { washerId })
    return refus('Trop de demandes aujourd’hui.', 429)
  }

  const id = randomUUID()
  const { error } = await admin.from('demandes_devis').insert({ id, washer_id: washerId, ...demande, photos: [], source: source ?? 'Publicité', reference_externe: reference })
  // Deux envois au même instant : le premier a gagné, c'est la même demande.
  if (error?.code === '23505') return recu({ deja_recue: true })
  if (error) return errorResponse('demandes_recues.insert', error, { washerId })
  logger.info('demandes_recues.recue', { demandeId: id, washerId })

  await apresReponse('demandes_recues.prevenir.failed', async () => {
    await Promise.all([
      tracer(),
      notifierLaveur(washerId, {
        title: '📣 Nouvelle demande de pub', body: `👤 ${demande.nom}\n${demande.objet}`,
        url: `/dashboard/chiffres/documents?demande=${id}`, tag: `devis-${id}`,
      }).catch(e => logger.error('demandes_recues.push_failed', { demandeId: id }, e)),
      (async () => {
        const { data: { user } } = await admin.auth.admin.getUserById(laveur.user_id)
        if (!user?.email) return
        const { error: errEmail } = await sendLaveurDemandeDevis({
          to: user.email, washerName: laveur.name, demandeId: id, clientName: demande.nom, clientPhone: demande.telephone,
          adresse: demande.adresse, objet: demande.objet, besoin: demande.besoin, photos: 0,
        })
        if (errEmail) throw errEmail
      })().catch(e => logger.error('demandes_recues.email_failed', { demandeId: id }, e)),
    ])
  })
  return recu({ id })
})
