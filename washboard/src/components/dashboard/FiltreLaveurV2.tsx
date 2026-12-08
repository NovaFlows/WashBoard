'use client'

import { useEffect, useState } from 'react'
import { Users2 } from 'lucide-react'
import ListeChoixV2, { type OptionChoix } from '@/components/dashboard/ListeChoixV2'
import { useT } from '@/components/i18n/I18nProvider'
import { useOffre } from '@/components/dashboard/OffreContext'

// Filtre « Laveur » de l'agenda du manager (offre Business) : tous les rendez-vous, ceux d'un laveur, ou ceux
// pas encore attribués. N'apparaît que pour une entreprise Business qui a au moins un laveur (sinon rien à
// filtrer) ; un autre compte n'a aucun appel de plus. Valeurs : 'tous', 'aucun' (non attribué) ou l'id d'un laveur.

type Membre = { id: string; name: string; active: boolean }

export const TOUS_LES_LAVEURS = 'tous'
export const NON_ATTRIBUE = 'aucun'

/** `membres` : les laveurs déjà chargés par l'agenda. Sans eux, le filtre les lit lui-même. */
export default function FiltreLaveurV2({ valeur, onChange, membres }: { valeur: string; onChange: (v: string) => void; membres?: Membre[] }) {
  const { offre } = useOffre()
  if (offre !== 'business') return null
  return <Selecteur valeur={valeur} onChange={onChange} fournis={membres} />
}

function Selecteur({ valeur, onChange, fournis }: { valeur: string; onChange: (v: string) => void; fournis?: Membre[] }) {
  const t = useT()
  const [lus, setLus] = useState<Membre[]>([])
  const membres = fournis ?? lus

  useEffect(() => {
    if (fournis) return
    let actif = true
    fetch('/api/equipe/membres')
      .then(r => (r.ok ? r.json() : null))
      .then(j => { if (actif && j) setLus((j.membres ?? []) as Membre[]) })
      .catch(() => { /* filtre facultatif : en cas de panne, il reste masqué */ })
    return () => { actif = false }
  }, [fournis])

  if (membres.length === 0) return null
  const options: OptionChoix[] = [
    { valeur: TOUS_LES_LAVEURS, libelle: t('Tous les laveurs') },
    { valeur: NON_ATTRIBUE, libelle: t('Non attribué') },
    ...membres.map(m => ({ valeur: m.id, libelle: m.active ? m.name : `${m.name} (${t('désactivé')})` })),
  ]
  return (
    <div className="mt-2">
      <ListeChoixV2
        options={options}
        valeur={valeur}
        onChange={onChange}
        libelleAccessible={t('Laveur')}
        variante="pilule"
        icone={<Users2 size={15} aria-hidden className="shrink-0 text-[color:var(--v2-color-gris)]" />}
      />
    </div>
  )
}
