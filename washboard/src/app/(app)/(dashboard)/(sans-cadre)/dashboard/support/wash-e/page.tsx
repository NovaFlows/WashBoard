import { exigerEquipe } from '@/lib/ficheLaveurDonnees'
import CoqueEquipe from '@/components/dashboard/equipe/CoqueEquipe'
import NotificationWashEV2 from '@/components/dashboard/equipe/NotificationWashEV2'

export const dynamic = 'force-dynamic'

export default async function NotificationWashEPage() {
  const { washer } = await exigerEquipe()
  return <CoqueEquipe washer={washer}><NotificationWashEV2 /></CoqueEquipe>
}
