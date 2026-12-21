import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { redirect } from 'next/navigation'
import { DashboardShell } from '@/components/dashboard/DashboardShell'
import ClientsViewV2 from '@/components/dashboard/ClientsViewV2'
import { logger } from '@/lib/logger'
import { toutesLesLignes } from '@/lib/supabase/toutesLesLignes'
import type { ClientBooking, ClientDocument, ClientReglages } from '@/lib/clientProfile'
import { washerDuUtilisateur } from '@/lib/washerCourant'
import type { ReglagesRelance } from '@/lib/clientsARelancer'
import type { ContactEntreprise, EntrepriseListItem } from '@/lib/entrepriseProfile'
import { quotaReservations, planEffectif, offreQuiCouvre, hasFeature, requiredPlanLabel, PLAN_LABELS, promosOuvertes } from '@/lib/plan'
import { DELAI_AVIS_DEFAUT_HEURES, DELAI_RELANCE_DEFAUT_JOURS } from '@/lib/messagesAutomatiques'
import { seuilsVerrouillage, masquerVerrouillees, compterReservationsDeLaPeriode, montantVerrouille } from '@/lib/reservationsVerrouillees'
import { FUSEAU } from '@/lib/dateUtils'
import { demandesAbandonneesActives } from '@/lib/demandesAbandonnees'
import { compterProspectsARappeler } from '@/lib/demandesAbandonneesCompte'

// Fichier clients : tiré des réservations, un client par email (voir
// lib/listeClients.ts). Seules les colonnes utiles à la liste et à la fiche
// partent vers le navigateur — ni notes internes, ni contenu des factures.
//
// `created_at` et `followup_sent_at` s'ajoutent depuis le 2026-09-28 : c'est ce qu'il faut pour
// reproduire la décision du cron de relance (`lib/clientsARelancer.ts`, onglet « À relancer »).
// `review_request_sent_at` sert à la timeline mélangée de la fiche (`lib/clientTimeline.ts`).
// `vehicles_detail` s'ajoute le même jour : le modèle que le client tape lui-même en réservant
// (`StepService.tsx`), repris dans la fiche plutôt que redemandé au laveur (`clientProfile.ts`,
// `vehiculesReserves`). `created_at` sert AUSSI au verrouillage des réservations hors quota :
// sans lui, la règle ne peut rien trancher et l'annuaire les afficherait toutes.
const COLONNES = 'id, client_name, client_email, client_phone, address, scheduled_at, created_at, saisie_par_laveur, facture_numero, status, closed_late, booked_price, is_professional, company_name, followup_sent_at, review_request_sent_at, vehicles_detail, selected_addons, source_decouverte, services(name, price, duration_minutes)'

export default async function ClientsPage({ searchParams }: { searchParams: Promise<{ client?: string }> }) {
  // `?client=` : on arrive d'un devis ou d'une facture (« Voir la fiche client ») ; la fiche s'ouvre.
  const { client: clientOuvert } = await searchParams
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const washer = await washerDuUtilisateur(supabase, user.id, 'clients')
  // `bookings` via l'admin : `authenticated` ne la lit plus (le laveur y
  // contournait le masque en direct). Le filtre `washer_id` est la seule
  // barrière entre laveurs.
  const admin = createAdminClient()

  // Les lectures indépendantes partent ENSEMBLE (2026-12-21, mesure à 0,5-0,8 s de chargement) : huit attentes
  // réseau se suivaient l'une derrière l'autre. Seules les suites qui dépendent d'un résultat (les sites d'une
  // entreprise, le volume du mois) restent après.
  const [
    // Page par page : l'API coupe à 1 000 lignes sans erreur (voir `toutesLesLignes`).
    { data: bookings, error },
    seuils,
    // Les devis et factures écrits à la main font naître des clients qui n'ont jamais réservé
    // (Alexandre, 2026-09-27). La RLS limite déjà la lecture à ce laveur ; le filtre explicite
    // est là pour que la requête reste juste si la policy change un jour.
    { data: documents, error: errDocuments },
    // Réglages écrits à la main (table `clients`, SQL du 2026-09-28) : « ne plus contacter », le
    // rattachement à une entreprise, « masque_le » (glisser pour supprimer), et les notes et
    // véhicules du client. UNE lecture pour tout (même table, même filtre). Absente de la base tant
    // que le SQL n'a pas été exécuté : une erreur ici dégrade la liste, elle ne la casse pas.
    { data: lignesClients, error: errClients },
    // Entreprises (fiche entreprise, 2026-09-28) : leurs sites, et leurs contacts tirés de
    // `lignesClients` (un contact EST un client `entreprise_id` renseigné — voir
    // `lib/entrepriseProfile.ts`). Aucune agrégation ici : le chiffre d'affaires et les derniers
    // passages se calculent dans le navigateur.
    { data: entreprisesBrutes, error: errEntreprises, sitesBruts, errSites },
    // Groupe « Prospects » (visiteurs partis sans réserver, page `clients/demandes`) : seulement là
    // où la fonction est ouverte ; `null` = pas de groupe.
    nbProspects,
    // Les campagnes déclarées, pour le résumé de la ligne « Publicités » des Automatismes. Table
    // seule, sans agrégation. Un échec est silencieux et rend une liste vide : la migration 006
    // peut ne pas avoir tourné, et l'écran Clients n'a aucune raison de tomber pour ça.
    { data: campagnesLues },
  ] = await Promise.all([
    toutesLesLignes(
      (debut, fin) => admin
        .from('bookings')
        .select(COLONNES)
        .eq('washer_id', washer.id)
        .order('scheduled_at', { ascending: false })
        .order('id')
        .range(debut, fin),
    ),
    seuilsVerrouillage(admin, washer, quotaReservations(washer)),
    supabase
      .from('documents')
      .select('id, genre, numero, statut, emis_le, created_at, contenu, paye_le')
      .eq('washer_id', washer.id)
      .order('created_at', { ascending: false })
      .limit(500),
    supabase
      .from('clients')
      .select('cle, ne_plus_contacter, entreprise_id, role_entreprise, masque_le, notes, vehicules, nom, telephone')
      .eq('washer_id', washer.id),
    supabase
      .from('entreprises')
      .select('id, nom, delai_paiement_jours')
      .eq('washer_id', washer.id)
      .order('nom')
      .then(async r => {
        const ids = (r.data ?? []).map(e => e.id)
        if (ids.length === 0) return { ...r, sitesBruts: [] as { id: string; entreprise_id: string; adresse: string; note: string | null }[], errSites: null }
        const s = await supabase.from('sites').select('id, entreprise_id, adresse, note').in('entreprise_id', ids)
        return { ...r, sitesBruts: s.data, errSites: s.error }
      }),
    demandesAbandonneesActives(washer) ? compterProspectsARappeler(admin, washer.id, 'clients') : Promise.resolve(null),
    supabase
      .from('campagnes')
      .select('debut, fin, budget_maj_le')
      .eq('washer_id', washer.id),
  ])
  // Sans trace, un fichier vide ne se distinguerait pas d'un laveur sans client.
  if (error) logger.error('clients.bookings.fetch_failed', { washerId: washer.id }, error)
  // Sans eux la liste reste celle des réservations : dégradée, pas cassée.
  if (errDocuments) logger.warn('clients.documents.fetch_failed', { washerId: washer.id }, errDocuments)
  if (errClients) logger.warn('clients.reglages.fetch_failed', { washerId: washer.id }, errClients)
  if (errEntreprises) logger.warn('clients.entreprises.fetch_failed', { washerId: washer.id }, errEntreprises)
  if (errSites) logger.warn('clients.sites.fetch_failed', { washerId: washer.id }, errSites)

  // Réservations au-delà du quota. Elles ne rejoignent PAS l'annuaire : celui-ci
  // regroupe par email, et ces réservations n'en ont pas — elles se fondraient
  // toutes en une seule fiche fantôme. Elles ont donc leur propre carte,
  // au-dessus, avec le jour seul — le nom est masqué comme le reste.
  const montantBloque = montantVerrouille(bookings, seuils)
  const marquees = masquerVerrouillees(bookings, seuils)
  const visibles = marquees.filter(b => !b.verrouillee)
  const bloquees = marquees
    .filter(b => b.verrouillee)
    // Midi UTC du jour de Paris : le jour quitte le serveur, jamais l'heure (même règle que
    // dashboard/page.tsx — oubliée ici, l'heure exacte se lisait au Ctrl+U malgré l'écran qui
    // ne l'affiche pas, trouvé le 2026-10-02).
    .map(b => ({
      id: b.id as string,
      scheduled_at: `${new Date(b.scheduled_at as string).toLocaleDateString('en-CA', { timeZone: FUSEAU })}T12:00:00Z`,
    }))

  // L'offre proposée dépend du VOLUME du mois, pas du simple fait d'être
  // bloqué : à sept réservations sur une offre plafonnée à cinq, le Starter
  // suffit et coûte trente euros de moins que le Pro. Le comptage n'a lieu que
  // s'il y a quelque chose à débloquer — sinon c'est une requête pour rien sur
  // chaque affichage de la page.
  const volumeDuMois = bloquees.length === 0 ? null : await compterReservationsDeLaPeriode(admin, washer)
  const offreProposee = offreQuiCouvre(planEffectif(washer), volumeDuMois)

  // Le typage déduit une LISTE pour la jointure `services`, mais PostgREST
  // renvoie un objet : une réservation n'a qu'une prestation. On accepte les
  // deux formes plutôt que de forcer le type.
  const lignes: ClientBooking[] = visibles.map(b => ({
    ...b,
    services: (Array.isArray(b.services) ? b.services[0] : b.services) ?? null,
  }))
  const reglages: ClientReglages[] = (lignesClients ?? []).map(r => ({
    cle: r.cle, nePlusContacter: r.ne_plus_contacter, masque: !!r.masque_le,
    notes: r.notes, vehicules: r.vehicules, nom: r.nom, telephone: r.telephone,
  }))
  const contactsBruts: ContactEntreprise[] = (lignesClients ?? [])
    .filter(r => r.entreprise_id)
    .map(r => ({ cle: r.cle, entrepriseId: r.entreprise_id as string, role: r.role_entreprise }))
  const entreprises: EntrepriseListItem[] = (entreprisesBrutes ?? []).map(e => ({
    id: e.id,
    nom: e.nom,
    delaiPaiementJours: e.delai_paiement_jours,
    sites: (sitesBruts ?? [])
      .filter(s => s.entreprise_id === e.id)
      .map(s => ({ id: s.id, entrepriseId: s.entreprise_id, adresse: s.adresse, note: s.note })),
    contacts: contactsBruts.filter(c => c.entrepriseId === e.id),
  }))

  return (
    <DashboardShell washerName={washer.name} trialEndsAt={washer.trial_ends_at} subscriptionStatus={washer.subscription_status} plan={washer.plan} grandfathered={washer.grandfathered} subscriptionEndsAt={washer.subscription_ends_at ?? null} createdAt={washer.created_at} slug={washer.slug} abonnementStripe={!!washer.stripe_subscription_id} cancelsAt={washer.cancels_at ?? null}>
      <ClientsViewV2
        nomLaveur={washer.name}
        bookings={lignes}
        bloques={bloquees}
        offreDeblocage={PLAN_LABELS[offreProposee]}
        montantBloque={montantBloque}
        documents={(documents ?? []) as unknown as ClientDocument[]}
        reglages={reglages}
        reglagesMessages={{
          followup_enabled: !!washer.followup_enabled,
          followup_delay_days: washer.followup_delay_days ?? 90,
          followup_message: washer.followup_message ?? null,
        } satisfies ReglagesRelance}
        entreprises={entreprises}
        nbProspects={nbProspects}
        clientOuvert={clientOuvert ?? null}
        automatismes={{
          messages: {
            review_enabled: !!washer.review_enabled,
            review_delay_hours: washer.review_delay_hours ?? DELAI_AVIS_DEFAUT_HEURES,
            google_review_url: washer.google_review_url ?? null,
            review_channel: washer.review_channel === 'sms' ? 'sms' : 'email',
            followup_enabled: !!washer.followup_enabled,
            followup_delay_days: washer.followup_delay_days ?? DELAI_RELANCE_DEFAUT_JOURS,
            followup_message: washer.followup_message ?? null,
          },
          smsAutorise: hasFeature(washer, 'avis_sms'),
          avisAutorise: hasFeature(washer, 'avis_email'),
          relanceAutorisee: hasFeature(washer, 'followup'),
          libellePlanAvis: requiredPlanLabel('avis_email'),
          libellePlanRelance: requiredPlanLabel('followup'),
          campagnes: (campagnesLues ?? []).map(c => ({
            debut: c.debut as string,
            fin: (c.fin as string | null) ?? null,
            budget_maj_le: (c.budget_maj_le as string | null | undefined) ?? null,
          })),
          publicitesAutorisees: hasFeature(washer, 'campagnes'),
          promosAutorisees: promosOuvertes(washer),
          libellePlanPromos: requiredPlanLabel('promos'),
          libellePlanPublicites: requiredPlanLabel('campagnes'),
        }}
      />
    </DashboardShell>
  )
}
