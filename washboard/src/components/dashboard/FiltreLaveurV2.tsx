'use client'

import { useEffect, useState } from 'react'
import { corps, corpsFort } from '@/components/dashboard/FeuilleV2'
import { useT } from '@/components/i18n/I18nProvider'
import { useOffre } from '@/components/dashboard/OffreContext'

// Filtre « Laveur » de l'agenda du manager (offre Business) : tous les rendez-vous, ceux d'un laveur, ou ceux
// pas encore attribués. N'apparaît que pour une entreprise Business qui a au moins un laveur (sinon rien à
// filtrer) ; un autre compte n'a aucun appel de plus. Valeurs : 'tous', 'aucun' (non attribué) ou l'id d'un laveur.

type Membre = { id: string; name: string; active: boolean }

export const TOUS_LES_LAVEURS = 'tous'
export const NON_ATTRIBUE = 'aucun'

export default function FiltreLaveurV2({ valeur, onChange }: { valeur: string; onChange: (v: string) => void }) {
  const { offre } = useOffre()
  if (offre !== 'business') return null
  return <Selecteur valeur={valeur} onChange={onChange} />
}

function Selecteur({ valeur, onChange }: { valeur: string; onChange: (v: string) => void }) {
  const t = useT()
  const [membres, setMembres] = useState<Membre[]>([])

  useEffect(() => {
    let actif = true
    fetch('/api/equipe/membres')
      .then(r => (r.ok ? r.json() : null))
      .then(j => { if (actif && j) setMembres((j.membres ?? []) as Membre[]) })
      .catch(() => { /* filtre facultatif : en cas de panne, il reste masqué */ })
    return () => { actif = false }
  }, [])

  if (membres.length === 0) return null
  return (
    <div className="mt-2 flex items-center gap-2">
      <label htmlFor="filtre-laveur" className={`text-[12.5px] ${corpsFort} text-[color:var(--v2-color-gris)]`}>{t('Laveur')}</label>
      <select
        id="filtre-laveur"
        value={valeur}
        onChange={e => onChange(e.target.value)}
        className={`h-9 rounded-[var(--v2-radius-bouton)] border border-[color:var(--v2-filet-fort)] bg-[color:var(--v2-color-surface)] px-2 text-[13px] ${corps} text-[color:var(--v2-color-encre)]`}
      >
        <option value={TOUS_LES_LAVEURS}>{t('Tous les laveurs')}</option>
        <option value={NON_ATTRIBUE}>{t('Non attribué')}</option>
        {membres.map(m => <option key={m.id} value={m.id}>{m.active ? m.name : `${m.name} (${t('désactivé')})`}</option>)}
      </select>
    </div>
  )
}
