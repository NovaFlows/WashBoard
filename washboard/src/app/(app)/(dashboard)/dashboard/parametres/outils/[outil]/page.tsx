import { notFound } from 'next/navigation'
import OutilsV2 from '@/components/dashboard/OutilsV2'
import { etatPourEcran, lireLiaison } from '@/lib/liaisonServeur'
import { estOutilGuide } from '@/lib/mesOutils'
import { laveurDesOutils } from '@/lib/outilsAcces'
import { createAdminClient } from '@/lib/supabase/admin'

// Les étapes d'un outil de « Mes outils » (lib/liaison.ts). Les clés viennent du serveur.
export default async function OutilPage({ params }: { params: Promise<{ outil: string }> }) {
  const { outil } = await params
  if (!estOutilGuide(outil)) notFound()
  const { washer, liste } = await laveurDesOutils()
  return <OutilsV2 outil={outil} etat={etatPourEcran(await lireLiaison(createAdminClient(), washer.id))} liste={liste} />
}
