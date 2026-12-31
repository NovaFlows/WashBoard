import { notFound, redirect } from 'next/navigation'
import { OffreVerrouilleeV2 } from '@/components/dashboard/OffreVerrouilleeV2'
import { getT } from '@/lib/i18n/serveur'
import { iaOuverte, iaPermise } from '@/lib/ia/services'
import { createClient } from '@/lib/supabase/server'
import { washerDuUtilisateur } from '@/lib/washerCourant'

// Ancien écran « Mes assistants », supprimé le 2026-12-28 : tout est dans « Mon équipe ». L'adresse reste valable, et présente l'offre Starter en Découverte.
const COLONNES =
  'id, name, slug, trial_ends_at, subscription_status, plan, grandfathered, pro_offert_jusqu_au, stripe_subscription_id, cancels_at, created_at, subscription_ends_at'

export default async function AssistantsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const washer = await washerDuUtilisateur(supabase, user.id, 'assistants', COLONNES)
  if (!iaOuverte(washer.slug)) notFound()
  if (!iaPermise(washer)) {
    const t = await getT()
    return <OffreVerrouilleeV2 feature="assistants_ia" titre={t('Mon équipe')} description={t('Huit collègues IA vous aident dans WashBoard : agenda, prix, chiffres, réponses aux clients. Et vous pouvez aussi tout gérer en parlant à Claude, ChatGPT ou Muse.')} />
  }
  redirect('/dashboard/parametres/assistants/agents')
}
