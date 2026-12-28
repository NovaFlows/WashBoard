import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { washerDuUtilisateur } from '@/lib/washerCourant'
import { infosFacturationManquantes } from '@/lib/facture'
import { PLAN_LABELS, planEffectif } from '@/lib/plan'
import PlusCompteBureau from '@/components/dashboard/plus/PlusCompteBureau'

// Onglet « Mon compte » de Plus sur ordinateur (étape 2 de la piste H, 2026-12-27) : une page de
// cartes (Infos d'entreprise, Abonnement, Inviter un collègue, Notifications et langue, Aide).
// Colonnes ÉNUMÉRÉES, jamais `*` : seul ce que les cartes affichent part vers le navigateur.
const COLONNES =
  'id, name, slug, brand_color, phone, base_address, ' +
  'facture_statut, facture_nom_legal, facture_siret, facture_adresse, facture_forme_juridique, ' +
  'facture_capital, facture_immatriculation, ' +
  'trial_ends_at, subscription_status, plan, grandfathered, pro_offert_jusqu_au, stripe_subscription_id, cancels_at, created_at, subscription_ends_at'

export default async function ComptePage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const washer = await washerDuUtilisateur(supabase, user.id, 'compte', COLONNES)
  const manques = infosFacturationManquantes(washer)
  const plan = planEffectif(washer)

  return (
    <PlusCompteBureau
      liste={{ nom: washer.name, slug: washer.slug, brandColor: washer.brand_color, plan: washer.plan, grandfathered: washer.grandfathered, facturationIncomplete: manques.length > 0 }}
      entreprise={{
        nom: washer.facture_nom_legal || washer.name,
        siret: washer.facture_siret ?? null,
        adresse: washer.facture_adresse || washer.base_address || null,
        telephone: washer.phone ?? null,
        email: user.email ?? null,
      }}
      manques={manques}
      offre={washer.grandfathered ? null : PLAN_LABELS[plan]}
      resilieLe={washer.cancels_at ?? null}
    />
  )
}
