import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import DepensesV2 from '@/components/dashboard/DepensesV2'
import { washerDuUtilisateur } from '@/lib/washerCourant'

// Refonte 2026 — « Dépenses » : saisir, lire et supprimer ses frais (dont ceux qui reviennent
// chaque mois). Ouverte depuis Chiffres › Argent.
//
// L'adresse est sous `/dashboard/chiffres/` pour que « Chiffres » reste allumé dans la barre du
// bas (BarreBasV2 : `startsWith('/dashboard/chiffres')`).
//
// Aucune donnée n'est chargée ici : l'écran lit `/api/expenses` depuis le navigateur, période
// par période (elle change sans recharger la page). Cette page ne sert qu'au cadre et à la
// vérification de session — d'où la liste de colonnes minimale (jamais `*` : la fiche laveur
// porte des jetons Google et des identifiants Stripe).
const COLONNES =
  'id, name, trial_ends_at, subscription_status, plan, grandfathered, pro_offert_jusqu_au, stripe_subscription_id, cancels_at, created_at, slug, subscription_ends_at'

export default async function DepensesPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const washer = await washerDuUtilisateur(supabase, user.id, 'depenses', COLONNES)

  return (
    <>
      <DepensesV2 />
    </>
  )
}
