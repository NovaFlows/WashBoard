import { notFound, redirect } from 'next/navigation'
import { OffreVerrouilleeV2 } from '@/components/dashboard/OffreVerrouilleeV2'
import AssistantsV2 from '@/components/ia/AssistantsV2'
import { listerConnexions } from '@/lib/ia/connexions'
import { equipeOuverte } from '@/lib/ia/equipe'
import { adresseMcp } from '@/lib/ia/regles'
import { getT } from '@/lib/i18n/serveur'
import { iaOuverte, iaPermise } from '@/lib/ia/services'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { washerDuUtilisateur } from '@/lib/washerCourant'

// « Mes assistants » : relier Claude, ChatGPT ou Gemini à WashBoard, et couper l'accès (lib/ia/). En essai sur AutoNett ; à partir du Starter.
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
    return <OffreVerrouilleeV2 feature="assistants_ia" titre={t('Mes assistants')} description={t('Demandez votre planning, déplacez un rendez-vous ou changez vos réglages en parlant à Claude ou ChatGPT.')} />
  }
  return (
    <AssistantsV2
      adresse={adresseMcp()}
      equipe={equipeOuverte(washer.slug)}
      connexions={await listerConnexions(createAdminClient(), washer.id)}
      liste={{ nom: washer.name, slug: washer.slug, plan: washer.plan, grandfathered: washer.grandfathered }}
    />
  )
}
