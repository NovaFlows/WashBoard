import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { redirect } from 'next/navigation'
import { DashboardShell } from '@/components/dashboard/DashboardShell'
import PromosV2, { type CodeLigne, type PromoHistorique } from '@/components/dashboard/PromosV2'
import { OffreVerrouilleeV2 } from '@/components/dashboard/OffreVerrouilleeV2'
import { washerDuUtilisateur } from '@/lib/washerCourant'
import { fuseauDuLaveur } from '@/lib/fuseaux'
import { promosOuvertes } from '@/lib/plan'
import { logger } from '@/lib/logger'

// « Clients › Promos » (offre Pro) : envoi d'une offre par e-mail aux clients du laveur (lib/promos.ts). L'adresse est
// sous `/dashboard/clients/` pour que « Clients » reste allumé dans la barre du bas. `promos_envoyees` n'est lisible
// que par le serveur : le filtre `washer_id` est la seule barrière entre laveurs.

export default async function PromosPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const washer = await washerDuUtilisateur(supabase, user.id, 'promos')

  const autorise = promosOuvertes(washer)
  let historique: PromoHistorique[] = []
  let codes: CodeLigne[] = []
  let promotionEnCours: string | null = null
  if (autorise) {
    const { data, error } = await createAdminClient()
      .from('promos_envoyees').select('id, sujet, nb_envoyes, cree_le')
      .eq('washer_id', washer.id).order('cree_le', { ascending: false }).limit(20)
    // Table pas encore créée (SQL à passer) : liste vide, sans casser l'écran.
    if (error) logger.warn('promos.page.lecture_impossible', { washerId: washer.id }, error)
    // Codes promo du laveur et promotion en cours (pour prévenir quand les deux se croisent). Table pas encore créée : rien.
    const maintenant = new Date().toISOString()
    const [{ data: lignesCodes, error: errCodes }, { data: promo }] = await Promise.all([
      createAdminClient().from('codes_promo').select('id, code, type_remise, valeur, fin, actif').eq('washer_id', washer.id).order('cree_le', { ascending: false }).limit(50),
      createAdminClient().from('promotions').select('nom').eq('washer_id', washer.id).lte('debut', maintenant).gt('fin', maintenant).order('debut', { ascending: false }).limit(1).maybeSingle(),
    ])
    if (errCodes) logger.warn('promos.page.codes_illisibles', { washerId: washer.id }, errCodes)
    codes = (lignesCodes ?? []).map(c => ({ id: c.id as string, code: c.code as string, type_remise: c.type_remise as CodeLigne['type_remise'], valeur: Number(c.valeur), fin: c.fin as string, actif: !!c.actif }))
    promotionEnCours = (promo?.nom as string | undefined) ?? null
    historique = (data ?? []).map(r => ({ id: r.id as string, sujet: r.sujet as string, envoyes: Number(r.nb_envoyes ?? 0), date: r.cree_le as string }))
  }

  return (
    <DashboardShell washerName={washer.name} trialEndsAt={washer.trial_ends_at} subscriptionStatus={washer.subscription_status} plan={washer.plan} grandfathered={washer.grandfathered} subscriptionEndsAt={washer.subscription_ends_at ?? null} createdAt={washer.created_at} slug={washer.slug} abonnementStripe={!!washer.stripe_subscription_id} cancelsAt={washer.cancels_at ?? null}>
      {autorise ? (
        <PromosV2 historique={historique} codes={codes} promotionEnCours={promotionEnCours} fuseau={fuseauDuLaveur(washer)} />
      ) : (
        <OffreVerrouilleeV2
          feature="promos"
          titre="Offres à mes clients"
          description="Envoyez une offre par e-mail à vos clients : une remise, une période creuse, une nouvelle prestation."
        />
      )}
    </DashboardShell>
  )
}
