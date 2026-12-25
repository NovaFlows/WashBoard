import type { Metadata } from 'next'
import { createAdminClient } from '@/lib/supabase/admin'
import { jetonAbonnementValide } from '@/lib/bookingToken'
import { uuidValide } from '@/lib/uuid'
import { chargerProposition } from '@/lib/contratsServeur'
import { getTAvec } from '@/lib/i18n/serveur'
import PageClientLaveur, { habillage, LienInvalide } from '@/components/contrats/PageClientLaveur'
import SignerAbonnement from '@/components/contrats/SignerAbonnement'

export const metadata: Metadata = { title: 'Votre abonnement | WashBoard', robots: { index: false, follow: false } }

export default async function PageAbonnement({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ j?: string | string[] }> }) {
  const [{ id }, { j }] = await Promise.all([params, searchParams])
  const jeton = typeof j === 'string' ? j : ''
  const { t } = await getTAvec()
  const p = uuidValide(id) && jetonAbonnementValide(id, jeton) ? await chargerProposition(createAdminClient(), id) : null
  if (!p) return <LienInvalide titre={t('Votre abonnement')} texte={t('Cette proposition n’est plus disponible. Si vous avez déjà signé, le lien de votre abonnement est dans votre e-mail.')} />
  return <PageClientLaveur laveur={p.laveur} message={t('Votre abonnement')}>
    <SignerAbonnement id={id} jeton={jeton} accent={habillage(p.laveur).accent} fuseau={p.fuseau} nom={p.booking.client_name} prestation={p.prestation} plein={p.plein}
      proPossible={p.laveur.clients_pro !== false}
      proInitial={p.booking.is_professional ? { entreprise: p.booking.company_name ?? '', siret: p.booking.siret ?? '', facturation: p.booking.billing_address ?? '', fonction: '' } : null}
      offres={p.offres.map(o => ({ rythme: o.rythme, prix: o.prix, dates: o.dates, papier: o.papier, durees: o.durees }))} />
  </PageClientLaveur>
}
