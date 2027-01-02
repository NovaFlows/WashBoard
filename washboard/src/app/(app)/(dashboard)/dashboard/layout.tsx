import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { DashboardShell } from '@/components/dashboard/DashboardShell'
import { lireFicheCoque } from '@/lib/ficheCoque'
import { estEmploye } from '@/lib/membres'
import { logger } from '@/lib/logger'
import { COOKIE_ACCES_SUPPORT } from '@/lib/lienSupport'

/** Cadre commun (menu, barre du bas, bandeaux) des écrans du laveur. Il reste en place d'un écran à l'autre : seul le
 *  contenu change, et `loading.tsx` montre sa silhouette dès le toucher, sans attendre le serveur.
 *
 *  Les renvois sont faits ici, avant tout affichage : dans une page placée sous `loading.tsx`, la réponse est déjà
 *  partie et `redirect()` ne peut plus répondre par une vraie redirection. Chaque page garde sa propre vérification,
 *  car ce cadre n'est pas recalculé quand on change d'écran.
 *
 *  Les écrans de l'équipe et l'ancienne adresse des publicités vivent dans `(sans-cadre)`. */
export default async function CadreTableauDeBord({ children }: { children: React.ReactNode }) {
  const { user, washer, error } = await lireFicheCoque()
  if (!user) redirect('/login')
  if (error) {
    // Une lecture ratée n'est pas un profil absent : écran « Réessayer », la session reste ouverte.
    logger.error('dashboard.cadre.read_failed', { userId: user.id }, error)
    throw new Error('Lecture du profil laveur impossible')
  }
  if (!washer) redirect((await estEmploye(user.id)) ? '/employe' : '/api/auth/logout')
  // L'équipe est entrée dans ce compte depuis son propre appareil : le chiffre rouge de l'icône n'est pas le sien.
  const accesSupport = (await cookies()).has(COOKIE_ACCES_SUPPORT)

  return (
    <DashboardShell
      washerName={washer.name} slug={washer.slug} brandColor={washer.brand_color} createdAt={washer.created_at}
      plan={washer.plan} grandfathered={washer.grandfathered}
      trialEndsAt={washer.trial_ends_at} subscriptionStatus={washer.subscription_status} subscriptionEndsAt={washer.subscription_ends_at ?? null}
      abonnementStripe={!!washer.stripe_subscription_id} cancelsAt={washer.cancels_at ?? null}
      accesSupport={accesSupport}
    >
      {children}
    </DashboardShell>
  )
}
