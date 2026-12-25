import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { washerDuUtilisateur } from '@/lib/washerCourant'
import { fuseauDuLaveur } from '@/lib/fuseaux'
import { dateStrParis } from '@/lib/dateUtils'
import { contratsPermis, lireModeles, listerContrats, vendeurDe } from '@/lib/contratsServeur'
import ContratsV2 from '@/components/dashboard/contrats/ContratsV2'

export default async function PageContrats({ searchParams }: { searchParams: Promise<{ contrat?: string | string[] }> }) {
  const [{ contrat }, supabase] = await Promise.all([searchParams, createClient()])
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const washer = await washerDuUtilisateur(supabase, user.id, 'contrats')
  if (!contratsPermis(washer)) notFound()
  const admin = createAdminClient()
  const [modeles, contrats, { data: services }] = await Promise.all([
    lireModeles(admin, washer.id), listerContrats(admin, washer.id),
    supabase.from('services').select('id, name, price, duration_minutes').eq('washer_id', washer.id).order('name'),
  ])
  const fuseau = fuseauDuLaveur(washer)
  return <ContratsV2 initial={{ modeles, contrats, vendeur: vendeurDe(washer) }} fuseau={fuseau} aujourdhui={dateStrParis(new Date(), fuseau)}
    ouvertInitial={typeof contrat === 'string' ? contrat : null}
    prestations={(services ?? []).map(s => ({ id: s.id, nom: s.name, prix: Number(s.price), duree: Number(s.duration_minutes) }))} />
}
