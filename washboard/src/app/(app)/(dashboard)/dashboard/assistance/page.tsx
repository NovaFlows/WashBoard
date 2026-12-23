import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { Suspense } from 'react'
import AssistanceV2 from '@/components/dashboard/AssistanceV2'
import { estEmploye } from '@/lib/membres'

// Un lien direct `?fil=<id>` (notification, email) doit toujours retomber
// sur les vraies données du laveur qui clique, jamais sur un instantané mis
// en cache — même raison que /dashboard/support (page équipe).
export const dynamic = 'force-dynamic'

export default async function AssistancePage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: washer } = await supabase.from('washers').select('id').eq('user_id', user.id).single()
  if (!washer) redirect((await estEmploye(user.id)) ? '/employe' : '/login')

  return (
    <>
      {/* useSearchParams (lecture de ?fil=) exige une limite Suspense. */}
      <Suspense fallback={null}>
        <AssistanceV2 />
      </Suspense>
    </>
  )
}
