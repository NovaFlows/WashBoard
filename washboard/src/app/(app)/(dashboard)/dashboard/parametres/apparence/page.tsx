import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { DashboardShell } from '@/components/dashboard/DashboardShell'
import ApparenceV2 from '@/components/dashboard/ApparenceV2'
import { washerDuUtilisateur } from '@/lib/washerCourant'
import { lireCouleursSite } from '@/lib/couleursSite'
import { couleursSiteOuvertes } from '@/lib/plan'

// Refonte 2026 — « Apparence de ma page » : le logo, la couleur, le fond, le message
// d'accueil, le site web et l'ID de fiche Google de la page de réservation. Réservé
// à la PWA installée (voir Apparence.tsx, le garde-fou : le site est renvoyé vers
// `/dashboard/admin#identite`).
//
// L'adresse est sous `/dashboard/parametres/` pour que « Plus » reste allumé dans la
// barre du bas (BarreBasV2 : `startsWith('/dashboard/parametres')`) — c'est un écran
// de « Plus », comme `parametres/horaires`.
//
// Lecture seule ici : les écritures passent par `/api/washer` et ses deux routes
// d'envoi d'image (`/logo`, `/background`) depuis le navigateur.
//
// Les colonnes sont ÉNUMÉRÉES (jamais `*`) : tout ce qui franchit la frontière
// serveur → navigateur est sérialisé dans la page, et la fiche laveur porte des
// jetons Google et des identifiants Stripe. Seuls partent vers le navigateur les
// six réglages, le nom et le lien de la page ; le reste sert au cadre
// (`DashboardShell`), comme sur les autres écrans.
//
// Une lecture qui échoue ne rend jamais un écran « sans logo, sans message » : la
// lecture de la fiche lève (voir `washerDuUtilisateur`) et l'écran d'erreur du
// tableau de bord propose « Réessayer ». Un compte vide et une panne ne se
// confondent donc pas.
const COLONNES =
  'id, name, slug, logo_url, brand_color, background_theme, couleurs_site, couleurs_site_actives, welcome_message, website_url, google_place_id, booking_page_mode, ' +
  'trial_ends_at, subscription_status, plan, grandfathered, pro_offert_jusqu_au, stripe_subscription_id, cancels_at'

export default async function ApparencePage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const washer = await washerDuUtilisateur(supabase, user.id, 'apparence', COLONNES)

  return (
    <DashboardShell washerName={washer.name} trialEndsAt={washer.trial_ends_at} subscriptionStatus={washer.subscription_status} plan={washer.plan} grandfathered={washer.grandfathered} createdAt={washer.created_at} slug={washer.slug} subscriptionEndsAt={washer.subscription_ends_at ?? null} abonnementStripe={!!washer.stripe_subscription_id} cancelsAt={washer.cancels_at ?? null}>
      <ApparenceV2
        nom={washer.name}
        slug={washer.slug}
        initial={{
          pageMode: washer.booking_page_mode,
          logoUrl: washer.logo_url ?? null,
          couleur: washer.brand_color ?? null,
          fond: washer.background_theme ?? null,
          message: washer.welcome_message ?? null,
          site: washer.website_url ?? null,
          avisGoogle: washer.google_place_id ?? null,
        }}
        // Liste « Plus », pour la colonne de gauche sur grand écran (voir Apparence.tsx) :
        // tout est déjà dans COLONNES ci-dessus, aucune lecture de plus. `servicesCount` et
        // `resumeHoraires` restent absents : cet écran n'a jamais lu les prestations ni les
        // horaires, et les deviner ici inventerait un chiffre (voir ListeReglagesV2.tsx).
        couleursSite={{ couleurs: lireCouleursSite(washer.couleurs_site), actives: washer.couleurs_site_actives === true }}
        couleursSiteAutorisees={couleursSiteOuvertes(washer)}
        liste={{
          nom: washer.name,
          slug: washer.slug,
          brandColor: washer.brand_color,
          plan: washer.plan,
          grandfathered: washer.grandfathered,
        }}
      />
    </DashboardShell>
  )
}
