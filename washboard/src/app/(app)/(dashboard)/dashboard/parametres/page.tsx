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

  // Prestations (nombre de la tuile « Prestations et prix » sur téléphone, liste de la carte sur
  // ordinateur), plages d'ouverture (résumé « Horaires » et jours ouverts de la carte).
  const [services, availabilities, categories] = await Promise.all([
    supabase.from('services').select('*').eq('washer_id', washer.id).order('created_at'),
    supabase.from('availabilities').select('*').eq('washer_id', washer.id),
    supabase.from('service_categories').select('id, name, types').eq('washer_id', washer.id).order('display_order'),
  ])
  const plages = availabilities.error ? undefined : plagesGenerales(availabilities.data ?? [])

  if (services.error) logger.warn('parametres.services_count_failed', { washerId: washer.id }, services.error)
  if (availabilities.error) logger.warn('parametres.availabilities_count_failed', { washerId: washer.id }, availabilities.error)
  if (categories.error) logger.warn('parametres.categories_failed', { washerId: washer.id }, categories.error)

  return (
    <>
      <EnteteParametres />
      {/* `undefined` si la lecture a échoué : ligne affichée sans nombre plutôt qu'un zéro inventé. */}
      <ParametresFormV2
        washer={pourLeNavigateur(washer)}
        servicesCount={services.error ? undefined : (services.data ?? []).length}
        resumeHoraires={plages ? resumeHorairesCourt(plages, await getT()) : undefined}
        prestations={services.error ? undefined : (services.data ?? []).map(s => ({
          id: s.id, name: s.name, price: s.price, duration_minutes: s.duration_minutes, en_veille: s.en_veille,
          vehicle_types: s.vehicle_types ?? [], vehicle_price_overrides: s.vehicle_price_overrides ?? null, category_id: s.category_id ?? null,
        }))}
        categories={categories.error ? undefined : (categories.data ?? []).map(c => ({ id: c.id, name: c.name, types: Array.isArray(c.types) ? c.types : [] }))}
        plages={plages?.map(p => ({ day_of_week: p.day_of_week, start_time: p.start_time, end_time: p.end_time }))}
      />
    </>
  )
}
