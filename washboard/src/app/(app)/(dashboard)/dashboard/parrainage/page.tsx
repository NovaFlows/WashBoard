import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import ParrainageV2 from '@/components/dashboard/ParrainageV2'
import { washerDuUtilisateur } from '@/lib/washerCourant'
import { infosFacturationManquantes } from '@/lib/facture'

export default async function ParrainagePage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const washer = await washerDuUtilisateur(supabase, user.id, 'parrainage')

  return (
    <>
      <ParrainageV2
        liste={{
          nom: washer.name,
          slug: washer.slug,
          brandColor: washer.brand_color,
          plan: washer.plan,
          grandfathered: washer.grandfathered,
          facturationIncomplete: infosFacturationManquantes(washer).length > 0,
        }}
      />
    </>
  )
}
