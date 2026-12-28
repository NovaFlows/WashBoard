import { NextRequest, NextResponse } from 'next/server'
import { errorResponse } from '@/lib/apiError'
import { sendFollowupEmail } from '@/lib/email'
import { sendSms, expediteurPour } from '@/lib/sms'
import { smsClientAutorise } from '@/lib/smsDestination'
import { graceEnded, hasFeature, quotaSmsMensuel, SMS_ILLIMITES } from '@/lib/plan'
import { isAuthorizedCron, createAdminClient, parseTestMode } from '@/lib/cronRequest'
import { logger } from '@/lib/logger'
import { canalSms, canalEmail } from '@/lib/messagesAutomatiques'
import { notifierEquipe } from '@/lib/push'
import { repartirParClient, decisionPlusRecents } from '@/lib/relances'
import { cleClient } from '@/lib/clientProfile'
import { dateStrParis, minuitParisUTC } from '@/lib/dateUtils'

// `followup_sent_at` = relance TRAITÉE : envoyée, devenue inutile (voir
// lib/relances.ts), OU le client a demandé qu'on le laisse tranquille (table `clients`,
// réglage du 2026-09-28). Sans cette marque sur les rendez-vous écartés, ils restaient
// candidats pour toujours et encombraient le lot de 500.
//
// Écart connu, assumé : `messagesAutomatiques.ts` (écran « Messages automatiques ») ne
// connaît pas ce réglage et peut donc afficher, pendant sa fenêtre de 7 jours, un client
// opposé comme « relance envoyée » — la marque est bien la même dans les deux cas, rien ne
// les distingue sans lire `clients.ne_plus_contacter`. Aucun message n'est réellement
// envoyé : seul le libellé de l'écran serait trompeur, pas l'envoi.
const LOT_CLOTURE = 100

export async function GET(request: NextRequest) {
  if (!isAuthorizedCron(request)) {
    return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })
  }

  const test = parseTestMode(request)
  if ('error' in test) return NextResponse.json({ error: test.error }, { status: 400 })

  const admin = createAdminClient()

  const nowIso = new Date().toISOString()

  let washerQuery = admin
    .from('washers')
    .select('id, name, phone, followup_delay_days, followup_message, review_channel, sms_sender, sms_sender_statut, plan, grandfathered, slug, created_at, subscription_status, trial_ends_at, subscription_ends_at, pro_offert_jusqu_au')
    .eq('followup_enabled', true)
    .not('followup_message', 'is', null)

  if (test.enabled) washerQuery = washerQuery.eq('id', test.washerId)

  const { data: washers, error: washerErr } = await washerQuery

  if (washerErr) return errorResponse('cron.send-followups.get.db', washerErr)

  let emailSent = 0
  let smsSent = 0
  // Compté et renvoyé : sans ça, une panne du fournisseur (clé manquante,
  // quota dépassé) laissait le job répondre « ok » avec 0 envoi, donc passer
  // totalement inaperçue.
  let failed = 0
  let clos = 0
  let sautesPlafond = 0
  let premiereCause: string | null = null

  for (const washer of washers ?? []) {
    // Les relances appartiennent à l'offre Pro. Ce contrôle manquait : le job
    // ne regardait que `followup_enabled`, une case cochée une fois et jamais
    // relue. Un laveur qui l'avait activée pendant son essai continuait donc à
    // envoyer des relances — des SMS facturés à WashBoard — depuis une offre
    // qui ne les comprend pas. Devenu criant avec le retour automatique sur
    // Découverte à la fin de l'essai.
    if (!hasFeature(washer, 'followup')) continue

    // Accès coupé après la grâce de 30 jours : plus de relances envoyées en son nom
    if (washer.subscription_status !== 'active' && graceEnded(washer.subscription_ends_at, washer.trial_ends_at)) continue

    // En mode test le délai est lu en MINUTES au lieu de jours : un RDV vieux
    // de quelques minutes devient éligible, sans attendre 90 jours.
    const delay = washer.followup_delay_days ?? 90
    const delayCutoff = new Date()
    if (test.enabled) delayCutoff.setMinutes(delayCutoff.getMinutes() - delay)
    else delayCutoff.setDate(delayCutoff.getDate() - delay)
    const cutoffIso = delayCutoff.toISOString()

    const { data: candidates, error: errCandidates } = await admin
      .from('bookings')
      .select('id, client_name, client_email, client_phone, scheduled_at, relance_reportee_au')
      .eq('washer_id', washer.id)
      .in('status', ['confirmed', 'done'])
      .is('followup_sent_at', null)
      .lte('scheduled_at', cutoffIso)
      .order('scheduled_at', { ascending: false })
      .limit(500)

    if (errCandidates) logger.error('cron.send-followups.candidates.read_failed', { washerId: washer.id }, errCandidates)

    if (!candidates?.length) continue

    // Un seul message par client ; ses rendez-vous plus anciens sont clos.
    const { porteurs, aClore } = repartirParClient(candidates)

    // Qui a demandé qu'on le laisse tranquille (table `clients`, réglage du 2026-09-28) : un
    // seul aller-retour pour tout le laveur, pas un par candidat.
    const { data: refus, error: errRefus } = await admin
      .from('clients')
      .select('cle')
      .eq('washer_id', washer.id)
      .eq('ne_plus_contacter', true)
    if (errRefus) logger.error('cron.send-followups.refus.read_failed', { washerId: washer.id }, errRefus)
    const clesRefusees = new Set((refus ?? []).map(r => r.cle))

    const channel = washer.review_channel ?? 'email'

    // Plafond mensuel de SMS, même valeur que les avis mais compteur à part
    // (`followup_sms_sent_at`) : les relances n'entament pas le quota d'avis. Mois de Paris.
    // Si le compte est illisible on n'envoie aucun SMS : un plafond qui saute en silence
    // laisserait une réservation publique frauduleuse faire partir des SMS sans limite.
    let smsRestants = Infinity
    if (canalSms(channel)) {
      const quota = quotaSmsMensuel(washer)
      if (quota < SMS_ILLIMITES) {
        smsRestants = 0
        if (quota > 0) {
          const debutMois = minuitParisUTC(`${dateStrParis().slice(0, 8)}01`)
          const { count, error: errCount } = await admin
            .from('bookings')
            .select('id', { count: 'exact', head: true })
            .eq('washer_id', washer.id)
            .gte('followup_sms_sent_at', debutMois.toISOString())
          if (errCount) logger.error('cron.send-followups.count.read_failed', { washerId: washer.id }, errCount)
          else smsRestants = Math.max(0, quota - (count ?? 0))
        }
      }
    }
    let sautesLaveur = 0

    for (const booking of porteurs) {
      const clientEmail = booking.client_email

      // Décalée à la main par le laveur (Messages automatiques › Programmé) : pas avant la date
      // choisie. Rien n'est marqué, elle reste candidate pour les passages suivants.
      if (booking.relance_reportee_au && Date.parse(booking.relance_reportee_au) > Date.now()) continue

      // Une relance TRAITÉE, comme n'importe quel rendez-vous devenu inutile — sinon ce
      // candidat resterait éligible pour toujours et reviendrait charger le lot chaque jour.
      if (clesRefusees.has(cleClient(booking.client_email, booking.client_phone))) {
        aClore.push(booking.id)
        continue
      }

      // Destination lointaine (PF, NC, WF, PM) hors du territoire du laveur : pas de SMS, repli sur
      // l'email s'il y en a un, sinon la relance est close ci-dessous. Hors plafond SMS.
      const smsVerrouille = canalSms(channel) && !!booking.client_phone && !smsClientAutorise(washer.phone, booking.client_phone)
      if (smsVerrouille) {
        logger.warn('cron.send-followups.sms_destination_verrouillee', { washerId: washer.id, bookingId: booking.id, repliEmail: !!clientEmail?.trim() })
      }
      const smsPossible = canalSms(channel) && !!booking.client_phone && !smsVerrouille
      // L'email part si c'est le canal choisi (seul ou avec le SMS), ou en repli quand le SMS est verrouillé.
      const emailPossible = !!clientEmail?.trim() && (canalEmail(channel) || smsVerrouille)

      // Sans email (rendez-vous pris par téléphone) : pas de relance par email possible.
      if (!emailPossible && !smsPossible) {
        aClore.push(booking.id)
        continue
      }

      // Les plus proches d'abord : s'il existe un rendez-vous passé, il est dans
      // les premiers lus. Le client est retrouvé par son email, à défaut par son
      // téléphone : filtrer sur un email vide mélangerait tous les clients sans email.
      const { data: plusRecents, error: errRecents } = await admin
        .from('bookings')
        .select('status, scheduled_at')
        .eq('washer_id', washer.id)
        .eq(clientEmail?.trim() ? 'client_email' : 'client_phone', clientEmail?.trim() ? clientEmail : booking.client_phone)
        .not('status', 'eq', 'cancelled')
        .gt('scheduled_at', booking.scheduled_at)
        .order('scheduled_at')
        .limit(20)
      if (errRecents) {
        // Dans le doute, on ne relance pas aujourd'hui : relancer un client déjà
        // revenu est pire qu'une relance décalée d'un jour.
        logger.error('cron.send-followups.recents.read_failed', { washerId: washer.id }, errRecents)
        continue
      }

      const decision = decisionPlusRecents(plusRecents ?? [], new Date())
      if (decision === 'clore') { aClore.push(booking.id); continue }
      if (decision === 'attendre') continue

      const firstName = booking.client_name.split(' ')[0] ?? booking.client_name
      const message = washer.followup_message!.replace(/\{\{nom\}\}/gi, firstName)

      // Plafond atteint : pas de SMS. Seul canal possible → la relance reste en attente (mois suivant) ;
      // avec l'email en plus, l'email part quand même.
      const parSms = smsPossible && smsRestants > 0
      const parEmail = emailPossible
      if (!parSms && !parEmail) { sautesLaveur++; continue }

      let envoye = false
      let smsPartie = false
      if (parSms) {
        try {
          // Le nom du laveur seulement s'il a été approuvé chez Brevo ; sinon
          // l'identifiant commun, qui l'est. Voir EXPEDITEUR_SMS_DEFAUT.
          const sender = expediteurPour(washer)
          await sendSms({ to: booking.client_phone, sender, content: message })
          smsRestants--
          smsSent++
          envoye = true
          smsPartie = true
        } catch (e) {
          failed++
          // La cause telle quelle, pour la notification : « not enough credit »
          // dit quoi faire, « 3 échecs » envoie fouiller les journaux.
          premiereCause ??= e instanceof Error ? e.message : String(e)
          logger.error('cron.followups.send_failed', { bookingId: booking.id }, e)
        }
      }
      if (parEmail) {
        try {
          await sendFollowupEmail({
            to: clientEmail,
            clientName: booking.client_name,
            washerName: washer.name,
            message,
          })
          emailSent++
          envoye = true
        } catch (e) {
          failed++
          premiereCause ??= e instanceof Error ? e.message : String(e)
          logger.error('cron.followups.send_failed', { bookingId: booking.id }, e)
        }
      }
      // Rien n'est parti : on retentera. Une des deux voies est partie : relance traitée.
      if (!envoye) continue

      const { error: errMarqueur } = await admin
        .from('bookings')
        .update(smsPartie ? { followup_sent_at: nowIso, followup_sms_sent_at: nowIso } : { followup_sent_at: nowIso })
        .eq('id', booking.id)
      if (errMarqueur) {
        // Sans marqueur, la relance repartirait à chaque exécution et ne serait
        // pas comptée dans le plafond : on arrête les envois de ce laveur.
        logger.error('cron.send-followups.marqueur_echec', { washerId: washer.id, bookingId: booking.id }, errMarqueur)
        break
      }
    }

    if (sautesLaveur > 0) {
      sautesPlafond += sautesLaveur
      logger.warn('cron.send-followups.plafond_sms', { washerId: washer.id, sautes: sautesLaveur, quota: quotaSmsMensuel(washer) })
    }

    // Les rendez-vous devenus inutiles sortent du lot pour de bon. Par paquets :
    // le filtre part dans l'adresse de la requête, 500 identifiants la
    // rendraient trop longue.
    for (let i = 0; i < aClore.length; i += LOT_CLOTURE) {
      const paquet = aClore.slice(i, i + LOT_CLOTURE)
      const { error: errClore } = await admin
        .from('bookings')
        .update({ followup_sent_at: nowIso })
        .in('id', paquet)
        .eq('washer_id', washer.id)
      if (errClore) logger.error('cron.send-followups.close_failed', { washerId: washer.id, nombre: paquet.length }, errClore)
      else clos += paquet.length
    }
  }

  // Ici, un envoi en échec restait déjà candidat pour la prochaine exécution
  // (`followup_sent_at` n'est posé qu'après un envoi réussi) — mais sans que
  // personne ne l'apprenne. `tag` fixe : les notifications se remplacent au
  // lieu de s'empiler tant que la panne dure.
  if (failed > 0) {
    await notifierEquipe({
      title: '⚠️ Relances en échec',
      body: [
        `${failed} relance${failed > 1 ? 's' : ''} non envoyée${failed > 1 ? 's' : ''}`,
        premiereCause ? `Cause : ${premiereCause.slice(0, 160)}` : null,
        'Nouvelle tentative à la prochaine exécution.',
      ].filter(Boolean).join('\n'),
      url: '/dashboard',
      tag: 'envois-relance-echec',
    })
  }

  return NextResponse.json({ ok: failed === 0, emailSent, smsSent, failed, clos, sautesPlafond, test: test.enabled })
}
