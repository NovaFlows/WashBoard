import { redirect } from 'next/navigation'
import RobotV2 from '@/components/dashboard/robot/RobotV2'
import { laveurDesOutils } from '@/lib/outilsAcces'
import { robotPermis } from '@/lib/robot/ouverture'
import { lireEtatRobot } from '@/lib/robot/stockage'
import { createAdminClient } from '@/lib/supabase/admin'

export default async function RobotPage() {
  const { washer, liste } = await laveurDesOutils()
  if (!robotPermis(washer)) redirect('/dashboard/parametres/outils')
  return <RobotV2 nom={washer.name} liste={liste} etat={await lireEtatRobot(createAdminClient(), washer.id)} />
}
