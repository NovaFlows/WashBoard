import { createClient } from '@/lib/supabase/server'
import { washerDuUtilisateur } from '@/lib/washerCourant'
import { pourLeNavigateur } from '@/lib/washerNavigateur'
import { redirect } from 'next/navigation'
import ParametresFormV2 from '@/components/dashboard/ParametresFormV2'
import { EnteteParametres } from '@/components/dashboard/EnteteParametres'
import { resumeHorairesCourt } from '@/lib/horaires'
import { plagesGenerales } from '@/lib/horairesCentre'
import { logger } from '@/lib/logger'
import { getT } from '@/lib/i18n/serveur'

export default async function ParametresPage() {
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const washer = await washerDuUtilisateur(supabase, user.id, 'parametres')

  // Prestations comptées (nombre de la ligne « Prestations et prix »), plages d'ouverture
  // lues pour la phrase de résumé de la ligne « Horaires ».
  const [services, availabilities] = await Promise.all([
    supabase.from('services').select('id', { count: 'exact', head: true }).eq('washer_id', washer.id),
    supabase.from('availabilities').select('*').eq('washer_id', washer.id),
  ])

  if (services.error) logger.warn('parametres.services_count_failed', { washerId: washer.id }, services.error)
  if (availabilities.error) logger.warn('parametres.availabilities_count_failed', { washerId: washer.id }, availabilities.error)

  return (
    <>
      <EnteteParametres />
      {/* `undefined` si la lecture a échoué : ligne affichée sans nombre plutôt qu'un zéro inventé. */}
      <ParametresFormV2
        washer={pourLeNavigateur(washer)}
        servicesCount={services.error ? undefined : (services.count ?? 0)}
        resumeHoraires={availabilities.error ? undefined : resumeHorairesCourt(plagesGenerales(availabilities.data ?? []), await getT())}
      />
    </>
  )
}
