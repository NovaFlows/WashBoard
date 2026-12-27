import { notFound, redirect } from 'next/navigation'
import AgentsV2 from '@/components/ia/AgentsV2'
import EquipeV2 from '@/components/ia/EquipeV2'
import { listerConnexions } from '@/lib/ia/connexions'
import { equipeOuverte } from '@/lib/ia/equipe'
import { lireEquipe } from '@/lib/ia/equipeServeur'
import { adresseMcp } from '@/lib/ia/regles'
import { iaOuverte, iaPermise } from '@/lib/ia/services'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { washerDuUtilisateur } from '@/lib/washerCourant'

// « Agents IA » : les rôles tout prêts à donner à l'assistant relié (lib/ia/agents.ts). Mêmes conditions d'accès que « Mes assistants ».
const COLONNES =
  'id, name, slug, trial_ends_at, subscription_status, plan, grandfathered, pro_offert_jusqu_au, stripe_subscription_id, cancels_at, created_at, subscription_ends_at'

export default async function AgentsPage({ searchParams }: { searchParams: Promise<{ qui?: string }> }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const washer = await washerDuUtilisateur(supabase, user.id, 'agents-ia', COLONNES)
  if (!iaOuverte(washer.slug)) notFound()
  // L'écran du dessus présente l'offre Starter.
  if (!iaPermise(washer)) redirect('/dashboard/parametres/assistants')
  const admin = createAdminClient()
  const [connexions, equipe] = await Promise.all([listerConnexions(admin, washer.id), equipeOuverte(washer.slug) ? lireEquipe(admin, washer.id) : null])
  const liste = { nom: washer.name, slug: washer.slug, plan: washer.plan, grandfathered: washer.grandfathered }
  return equipe ? <EquipeV2 equipe={equipe} qui={(await searchParams).qui} adresse={adresseMcp()} connexions={connexions} liste={liste} /> : <AgentsV2 relies={connexions.map(c => c.service)} liste={liste} />
}
