'use client'

import { useState } from 'react'
import { MARQUES, modelesDe, nomDeVoiture, typePourClasse } from '@/lib/voitures'
import { useT } from '@/components/i18n/I18nProvider'

// « Trouvez votre voiture » : marque, puis modèle, et le type de véhicule se choisit tout seul
// (Alexandre, 2026-12-11 : un client voulait taper « Renault », puis « Clio 5 », au lieu de savoir
// que c'est une citadine). Facultatif : les boutons de type restent en dessous, et le client peut
// toujours les changer.

const CHAMP = 'w-full min-h-12 border border-zinc-300 dark:border-zinc-700 rounded-xl px-3 py-3 bg-white dark:bg-zinc-900 outline-none focus:border-zinc-500 text-base'

export default function ChoixVoiture({ types, nomDuType, onChoisir }: {
  /** Les types que la prestation propose, avec leur nom. */
  types: { id: string; nom: string }[]
  nomDuType: (id: string) => string
  /** Le type trouvé et le nom de la voiture, à garder dans la réservation. */
  onChoisir: (type: string, voiture: string) => void
}) {
  const tr = useT()
  const [marque, setMarque] = useState('')
  const [modele, setModele] = useState('')
  const [trouve, setTrouve] = useState<string | null | undefined>(undefined)

  function choisirModele(nom: string) {
    setModele(nom)
    const m = modelesDe(marque).find(x => x.nom === nom)
    if (!m) { setTrouve(undefined); return }
    const type = typePourClasse(m.classe, types)
    setTrouve(type)
    if (type) onChoisir(type, nomDeVoiture(marque, nom))
  }

  return <div className="mb-4">
    <p className="text-sm font-medium mb-2">{tr('Trouvez votre voiture')} <span className="font-normal text-zinc-500">· {tr('facultatif')}</span></p>
    <div className="grid grid-cols-2 gap-2">
      <select aria-label={tr('Marque')} className={CHAMP} value={marque}
        onChange={e => { setMarque(e.target.value); setModele(''); setTrouve(undefined) }}>
        <option value="">{tr('Marque')}</option>
        {MARQUES.map(m => <option key={m} value={m}>{m}</option>)}
      </select>
      <select aria-label={tr('Modèle')} className={CHAMP} value={modele} disabled={!marque}
        onChange={e => choisirModele(e.target.value)}>
        <option value="">{tr('Modèle')}</option>
        {modelesDe(marque).map(m => <option key={m.nom} value={m.nom}>{m.nom}</option>)}
      </select>
    </div>
    {trouve && <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-2" role="status">
      {tr('Type choisi : {type}. Vous pouvez le changer ci-dessous.', { type: nomDuType(trouve) })}</p>}
    {trouve === null && <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-2" role="status">
      {tr('Choisissez ci-dessous le type qui s’en rapproche le plus.')}</p>}
  </div>
}
