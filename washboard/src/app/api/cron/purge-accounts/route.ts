import { NextRequest, NextResponse } from 'next/server'
import { errorResponse } from '@/lib/apiError'
import { isAuthorizedCron, createAdminClient } from '@/lib/cronRequest'
import { logger } from '@/lib/logger'
import { purgerPhotosAnciennes, purgerPhotosDuLaveur } from '@/lib/photosSupportServeur'
import { selectionnerFantomes } from '@/lib/ghostAccounts'
import { fichiersImagesDuLaveur } from '@/lib/imagesLaveur'
import { TABLE_PASSAGES } from '@/lib/antiRobotCompteurs'
import { migrationEnAttente } from '@/lib/migrationEnAttente'
import { limiteConservation } from '@/lib/demandesAbandonnees'
import { purgerDemandesDevis } from '@/lib/demandesDevisServeur'
import { purgerPhotosRobot } from '@/lib/robot/demandesServeur'
import { purgerDiscussions } from '@/lib/ia/discussionsServeur'
import { poserTousLesPassages } from '@/lib/contratsServeur'

// Purge définitive des comptes dont la suppression a été demandée il y a plus
// de 30 jours. Appelée quotidiennement par Vercel Cron (voir vercel.json).
// Vercel ajoute automatiquement l'en-tête « Authorization: Bearer <CRON_SECRET> »
// si la variable d'environnement CRON_SECRET est définie.
//
// Fait aussi office de purge RGPD pour `booking_funnel_events` (recommandation
// CNIL : 13 mois max pour des données de mesure d'audience). Rattachée ici
// plutôt qu'à un cron dédié : même nature (purge programmée, service-role,
// déjà planifiée quotidiennement dans vercel.json), et créer une seconde
// entrée de cron pour quelques lignes de purge serait disproportionné.
const GRACE_DAYS = 30
const FUNNEL_EVENTS_RETENTION_MONTHS = 13

export async function GET(request: NextRequest) {
  if (!isAuthorizedCron(request)) {
    return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })
  }

  const admin = createAdminClient()

  // Purge des événements d'entonnoir de plus de 13 mois, indépendamment du
  // statut des comptes : cette rétention s'applique à tous les laveurs, pas
  // seulement à ceux en cours de suppression.
  const funnelCutoff = new Date()
  funnelCutoff.setMonth(funnelCutoff.getMonth() - FUNNEL_EVENTS_RETENTION_MONTHS)
  const { error: funnelPurgeError, count: funnelPurged } = await admin
    .from('booking_funnel_events')
    .delete({ count: 'exact' })
    .lt('created_at', funnelCutoff.toISOString())

  if (funnelPurgeError) {
    logger.error('purge.funnel_events.delete_failed', {}, funnelPurgeError)
  }

  // Passages anti-robots : seule la dernière heure sert, rien n'est gardé au-delà de 24 h.
  const { error: passagesError } = await admin
    .from(TABLE_PASSAGES)
    .delete()
    .lt('cree_le', new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString())
  if (passagesError && !migrationEnAttente(passagesError)) {
    logger.error('purge.antirobot_passages.delete_failed', {}, passagesError)
  }

  // Demandes non terminées (coordonnées d'un visiteur qui n'a pas réservé) : 30 jours, jamais plus. Les « ne plus
  // relancer » durent autant : passé ce délai, le visiteur n'est plus gardé en mémoire du tout.
  const { error: demandesError } = await admin
    .from('demandes_abandonnees')
    .delete()
    .lt('updated_at', limiteConservation())
  if (demandesError && !migrationEnAttente(demandesError)) {
    logger.error('purge.demandes_abandonnees.delete_failed', {}, demandesError)
  }

  // Discussions avec « Mon équipe » : 30 jours (lib/ia/discussionsServeur.ts).
  await purgerDiscussions(admin)

  // Demandes de devis et leurs photos : six mois après la dernière action (lib/demandesDevis.ts).
  await purgerDemandesDevis(admin)
  // Photos envoyées au robot sans demande derrière : 30 jours.
  await purgerPhotosRobot(admin)

  // Captures jointes à l'assistance : six mois, le texte reste (lib/photosSupport.ts).
  await purgerPhotosAnciennes(admin)

  const cutoff = new Date(Date.now() - GRACE_DAYS * 24 * 60 * 60 * 1000).toISOString()

  const { data: toPurge, error } = await admin
    .from('washers')
    .select('id, user_id, logo_url')
    .eq('account_status', 'pending_deletion')
    .lt('deletion_scheduled_at', cutoff)

  if (error) return errorResponse('cron.purge-accounts.get.db', error)

  let purged = 0
  let failed = 0
  for (const w of toPurge ?? []) {
    // 1. Dépenses (au cas où elles ne se cascadent pas via le washer).
    //
    // L'échec était avalé : le service_role n'avait pas le droit de supprimer
    // ces tables (42501), donc les données de dépenses d'un compte supprimé
    // pouvaient survivre à la purge RGPD sans que personne ne le sache.
    // On saute ce laveur plutôt que de supprimer son compte auth : sans le
    // washer, ces lignes deviendraient orphelines et non rattachables. La purge
    // reessaiera au prochain passage.
    const depenses = await Promise.all([
      admin.from('washer_expenses').delete().eq('washer_id', w.id),
      admin.from('washer_recurring_expenses').delete().eq('washer_id', w.id),
    ])
    const echec = depenses.find(r => r.error)
    if (echec?.error) {
      logger.error('purge.expenses.delete_failed', { washerId: w.id }, echec.error)
      failed++
      continue
    }

    // 1 bis. Questions support : la cascade FK (washer_id → support_questions
    // → support_messages) devrait suivre la suppression du washer, mais cyber
    // n'a pas pu vérifier qu'elle traverse bien la RLS sous service_role.
    // Même prudence que pour les dépenses : on ne parie pas dessus.
    const { error: supportError } = await admin.from('support_questions').delete().eq('washer_id', w.id)
    if (supportError) {
      logger.error('purge.support_questions.delete_failed', { washerId: w.id }, supportError)
      failed++
      continue
    }

    // 1 ter. Demandes de devis : leurs photos ne partent pas avec la fiche. Un échec garde le compte pour le prochain passage.
    if (!await purgerDemandesDevis(admin, w.id) || !await purgerPhotosRobot(admin, w.id) || !await purgerPhotosDuLaveur(admin, w.id)) {
      failed++
      continue
    }

    // 2. Logo et fond dans le storage (best-effort). Seulement les fichiers que le serveur a
    // lui-même écrits pour CE compte (`logos/<user_id>.<ext>`, `backgrounds/<user_id>.<ext>`) :
    // l'adresse `logo_url`, que le laveur peut remplir librement, désignait sinon le fichier
    // d'un autre laveur, effacé avec les droits du serveur (audit Claude Security, 2026-11-30, F20).
    if (w.user_id) {
      for (const { bucket, chemins } of fichiersImagesDuLaveur(w.user_id)) {
        try {
          await admin.storage.from(bucket).remove(chemins)
        } catch (e) {
          logger.error('purge.images.remove_failed', { washerId: w.id, bucket }, e)
        }
      }
    }

    // 2 bis. Factures importées : les lignes partent en cascade avec la fiche,
    // mais pas les fichiers du stockage privé, qui portent les noms et adresses
    // des clients du laveur. Best-effort comme le logo : un échec est tracé.
    try {
      const { data: fichiers } = await admin.storage.from('factures-importees').list(w.id, { limit: 1000 })
      const chemins = (fichiers ?? []).map(f => `${w.id}/${f.name}`)
      if (chemins.length > 0) await admin.storage.from('factures-importees').remove(chemins)
    } catch (e) {
      logger.error('purge.factures_importees.remove_failed', { washerId: w.id }, e)
    }

    // 2 ter. Comptes de connexion des employés (offre Business) : sans fiche `washers` à leur nom, ils
    // survivraient à celle de leur manager. Leur suppression emporte aussi leur ligne `washer_members`.
    // Table absente (SQL pas encore passé) : aucun employé possible, on passe.
    {
      const { data: membres, error: errMembres } = await admin.from('washer_members').select('user_id').eq('washer_id', w.id)
      if (errMembres && errMembres.code !== '42P01' && errMembres.code !== 'PGRST205') {
        logger.error('purge.members.read_failed', { washerId: w.id }, errMembres)
        failed++
        continue
      }
      let membreEchoue = false
      for (const m of (membres ?? []) as { user_id: string }[]) {
        const { error: errSuppr } = await admin.auth.admin.deleteUser(m.user_id)
        if (errSuppr) { logger.error('purge.member_delete_failed', { washerId: w.id, userId: m.user_id }, errSuppr); membreEchoue = true }
      }
      // Un compte employé resté en place : on n'efface pas le manager, la purge reprendra au prochain passage.
      if (membreEchoue) { failed++; continue }
    }

    // 3. Utilisateur auth → cascade sur washers + services/bookings/dispos/catégories
    if (w.user_id) {
      const { error: delErr } = await admin.auth.admin.deleteUser(w.user_id)
      if (delErr) {
        logger.error('purge.delete_user_failed', { washerId: w.id, userId: w.user_id }, delErr)
        failed++
        continue
      }
    } else {
      await admin.from('washers').delete().eq('id', w.id)
    }
    purged++
  }

  // ── Comptes fantômes ─────────────────────────────────────────────
  //
  // Un utilisateur d'authentification sans fiche laveur ne sert à rien, mais
  // bloque son adresse email à vie : la personne ne peut plus se réinscrire, et
  // rien ne le signale. L'inscription tente déjà d'annuler la création quand
  // l'insertion de la fiche échoue, mais cette annulation peut échouer à son
  // tour (réseau coupé, processus interrompu) — et personne ne repasse derrière.
  // Trois de ces comptes traînaient en production le 2026-09-03, dont un qui
  // empêchéait une vraie réinscription.
  //
  // Le délai de 24 h est essentiel : sans lui, on supprimerait le compte d'un
  // laveur en train de s'inscrire, entre la création de l'utilisateur et
  // l'insertion de sa fiche.
  const AGE_MIN_HEURES = 24
  let ghostsPurged = 0
  let ghostsFailed = 0

  try {
    // Les deux listes sont PAGINÉES, et c'est vital.
    //
    // Sans cela, un compte absent d'une page tronquée passait pour un fantôme
    // et était DÉFINITIVEMENT supprimé, avec ses réservations en cascade.
    // Invisible aujourd'hui (7 comptes), catastrophique au premier millier :
    // PostgREST plafonne à 1000 lignes SANS erreur, et l'API d'authentification
    // pagine elle aussi. Signalé par un audit externe le 2026-09-05.
    const utilisateurs: { id: string; created_at: string }[] = []
    for (let page = 1; page <= 100; page++) {
      const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 })
      if (error) throw error
      // Un employé (offre Business) n'a jamais de fiche `washers` : ce n'est pas un fantôme. Marqueur posé à la
      // création (app_metadata, non modifiable par l'utilisateur) ; la table `washer_members` double ce garde-fou plus bas.
      utilisateurs.push(...data.users
        .filter(u => (u.app_metadata as { role?: string } | undefined)?.role !== 'employee')
        .map(u => ({ id: u.id, created_at: u.created_at })))
      if (data.users.length < 200) break
    }

    const rattaches: string[] = []
    for (let debut = 0; ; debut += 1000) {
      const { data, error } = await admin
        .from('washers').select('user_id').range(debut, debut + 999)
      if (error) throw error
      rattaches.push(...(data ?? []).map(w => w.user_id).filter(Boolean))
      if (!data || data.length < 1000) break
    }

    // Les employés inscrits dans `washer_members` comptent aussi comme rattachés. Une erreur autre que « table
    // absente » arrête tout : une liste incomplète ferait passer des employés pour des fantômes.
    for (let debut = 0; ; debut += 1000) {
      const { data, error } = await admin.from('washer_members').select('user_id').range(debut, debut + 999)
      if (error) {
        if (error.code === '42P01' || error.code === 'PGRST205') break
        throw error
      }
      rattaches.push(...(data ?? []).map(m => m.user_id).filter(Boolean))
      if (!data || data.length < 1000) break
    }

    // La sélection vit dans `lib/ghostAccounts` : elle décide de suppressions
    // définitives et mérite d'être vérifiable sans base de données.
    // Les erreurs de lecture ont déjà été relevées plus haut : sans cela une
    // liste vide ferait passer TOUS les utilisateurs pour des fantômes.
    const aSupprimer = selectionnerFantomes(
      utilisateurs,
      rattaches,
      new Date(),
      AGE_MIN_HEURES,
    )

    for (const id of aSupprimer) {
      const u = { id, created_at: utilisateurs.find(x => x.id === id)?.created_at }
      const { error: delErr } = await admin.auth.admin.deleteUser(u.id)
      if (delErr) {
        logger.error('purge.ghost.delete_failed', { userId: u.id }, delErr)
        ghostsFailed++
      } else {
        logger.info('purge.ghost.deleted', { userId: u.id, createdAt: u.created_at })
        ghostsPurged++
      }
    }
  } catch (e) {
    logger.error('purge.ghost.scan_failed', {}, e)
    ghostsFailed++
  }

  // Contrats actifs : les lavages des 60 prochains jours entrent dans l'agenda. En dernier : une coupure ici ne touche pas la purge.
  const contrats = await poserTousLesPassages(admin)

  return NextResponse.json({
    ok: failed === 0 && ghostsFailed === 0 && !funnelPurgeError,
    purged,
    failed,
    ghostsPurged,
    ghostsFailed,
    funnelEventsPurged: funnelPurged ?? 0,
    contratsPoses: contrats.poses,
    contratsEchecs: contrats.echecs,
  })
}
