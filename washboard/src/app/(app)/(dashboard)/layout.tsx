import { redirect } from 'next/navigation'
import { cookies } from 'next/headers'
import { createClient } from '@/lib/supabase/server'
import { logger } from '@/lib/logger'
import { quotaPrestations, planEffectif } from '@/lib/plan'
import { aMettreEnVeille, estVisibleParLesClients } from '@/lib/prestation'
import { COOKIE_REPORT } from '@/lib/veilleReport'
import { estEmploye } from '@/lib/membres'
import { telephoneAVerifier } from '@/lib/telephoneAVerifier'
import { ChoixVeilleModal } from '@/components/dashboard/ChoixVeilleModal'
import { FuseauProvider } from '@/components/FuseauContext'
import { fuseauDuLaveur, type SourceFuseau } from '@/lib/fuseaux'
import { IndicatifLaveurProvider } from '@/components/TelephoneLaveurContext'
import { codeParDefautDuTelephone, type CodePaysChamp } from '@/lib/phoneChamp'
import { ProOffertFourni } from '@/components/dashboard/ProOffertContext'

/** Fuseau du laveur connecté, déduit de son adresse et de son téléphone
 *  (lib/fuseaux.ts), pour tous les écrans du tableau de bord, et indicatif de
 *  son pays pour les champs téléphone. Sans fiche ou en cas d'échec, Paris
 *  et la France — l'affichage d'avant, à l'identique. */
function reglagesDe(washer: SourceFuseau | null): { fuseau: string; indicatif: CodePaysChamp } {
  const parDefaut = { fuseau: fuseauDuLaveur(null), indicatif: 'FR' as CodePaysChamp }
  if (!washer) return parDefaut
  try {
    return { fuseau: fuseauDuLaveur(washer), indicatif: codeParDefautDuTelephone(washer.phone) }
  } catch (e) {
    logger.warn('dashboard.layout.reglages_laveur_failed', {}, e)
    return parDefaut
  }
}

/** Enveloppe commune à tout le tableau de bord.
 *
 *  Deux rôles distincts : fermer le tableau de bord à un compte dont l'email
 *  n'est pas confirmé (en pratique Supabase refuse déjà la connexion d'un tel
 *  compte ; cette garde couvre toute session qui y parviendrait par un autre
 *  chemin — elle ne remplace PAS la vérification `if (!user) redirect('/login')`
 *  de chaque page, qui reste le filet de sécurité si la session est absente),
 *  et demander au laveur quelles prestations garder en ligne, quand il en a
 *  plus que son offre n'en affiche.
 *
 *  Pourquoi ce deuxième rôle ici et pas sur la seule page d'accueil : le
 *  laveur n'arrive pas toujours par là. L'application installée se rouvre là
 *  où il l'avait laissée — son agenda, le plus souvent — et une notification
 *  de réservation l'emmène droit sur une fiche de rendez-vous. La question
 *  posée sur `/dashboard` seulement ne lui serait jamais arrivée, alors que sa
 *  page de réservation n'affiche déjà plus tout son catalogue.
 *
 *  « Plus tard » reste toujours possible, sinon ce serait une porte fermée —
 *  et il pose un cookie, sans quoi la fenêtre resurgirait au premier clic dans
 *  le menu.
 *
 *  Coût : une lecture de la fiche laveur par page, sur un index (`user_id`).
 *  Les offres sans plafond — Pro, Business, clients historiques — s'arrêtent
 *  là ; seules celles qui en ont un lisent le catalogue. La fiche est certes
 *  déjà lue par chaque page, mais la mutualiser demanderait de faire descendre
 *  le résultat du layout vers les pages, ce que Next ne permet pas sans
 *  contexte : une requête indexée de plus coûte moins cher que cette plomberie.
 */
export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  // Pas de session : les pages elles-mêmes redirigent vers la connexion.
  if (!user) return avecReglages(<>{children}</>, null)

  if (!user.email_confirmed_at) redirect('/verifier-email')

  // Une seule lecture de la fiche pour le contenu (offre, téléphone vérifié) et pour les réglages
  // (fuseau, indicatif). Les `redirect()` ci-dessous restent hors de tout try/catch : Next les
  // implémente par une exception, un catch les avalerait et le laveur ne serait plus renvoyé.
  const { data: washer, error } = await supabase
    .from('washers')
    .select('id, plan, grandfathered, slug, created_at, subscription_status, trial_ends_at, subscription_ends_at, pro_offert_jusqu_au, telephone_verifie_le, base_address, phone')
    .eq('user_id', user.id)
    .maybeSingle()
  // Lecture ratée : fuseau de Paris et indicatif de la France, comme avant, mais la panne est tracée.
  if (error) logger.warn('dashboard.layout.reglages_laveur_read_failed', { userId: user.id }, error)

  // Pas de fiche laveur : un employé d'une entreprise Business va à son agenda (ailleurs, on laisse faire la page).
  if (!washer && await estEmploye(user.id)) redirect('/employe')


  // Numéro jamais vérifié par le code SMS (lib/telephoneAVerifier, audit 2026-11-30, F12).
  if (telephoneAVerifier(washer)) redirect(`/verifier-email?email=${encodeURIComponent(user.email ?? '')}`)

  // « Plus tard » : la question des prestations a déjà été repoussée, on ne lit que le Pro offert.
  if ((await cookies()).get(COOKIE_REPORT)) {
    return avecReglages(<ProOffertFourni jusquAu={washer?.pro_offert_jusqu_au ?? null}>{children}</ProOffertFourni>, washer)
  }

  const envelopper = (contenu: React.ReactNode) => avecReglages(<ProOffertFourni jusquAu={washer?.pro_offert_jusqu_au ?? null}>{contenu}</ProOffertFourni>, washer)
  const plafond = quotaPrestations(washer)
  if (!washer || plafond === null) return envelopper(children)

  // La colonne `en_veille` est demandée EXPLICITEMENT : tant que la migration
  // 005 n'a pas tourné, cette lecture échoue, on n'a rien, et on ne redirige
  // nulle part. L'écran ne peut donc pas proposer une action que le serveur
  // refuserait. Voir `compterPrestations` pour le même raisonnement côté API.
  const { data: services, error: errServices } = await supabase
    .from('services')
    .select('id, name, price, duration_minutes, vehicle_types, en_veille')
    .order('created_at', { ascending: true })
    .eq('washer_id', washer.id)

  // Migration en attente ou vraie panne : dans les deux cas on laisse passer.
  // Interrompre la navigation sur une lecture ratée serait pire que le
  // problème qu'on cherche à signaler.
  if (errServices) return envelopper(children)

  const actives = (services ?? []).filter(estVisibleParLesClients)
  const aRanger = aMettreEnVeille(actives.length, plafond)

  return envelopper(
    <>
      {children}
      {aRanger > 0 && (
        <ChoixVeilleModal
          actives={actives}
          plafond={plafond}
          aRanger={aRanger}
          offre={planEffectif(washer)}
        />
      )}
    </>
  )
}

function avecReglages(contenu: React.ReactNode, washer: SourceFuseau | null) {
  const { fuseau, indicatif } = reglagesDe(washer)
  return <FuseauProvider fuseau={fuseau}><IndicatifLaveurProvider code={indicatif}>{contenu}</IndicatifLaveurProvider></FuseauProvider>
}
