'use client'

import { useState } from 'react'
import { MARQUES, modelesDe, nomDeVoiture, typePourClasse } from '@/lib/voitures'
import ChampListe from './ChampListe'
import { useT } from '@/components/i18n/I18nProvider'

// « Trouvez votre voiture » : marque, puis modèle, et le type de véhicule se choisit tout seul
// (Alexandre, 2026-12-11 : un client voulait taper « Renault », puis « Clio 5 », au lieu de savoir
// que c'est une citadine). Facultatif : les boutons de type restent en dessous, et le client peut
// toujours les changer.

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
      <ChampListe libelle={tr('Marque')} vide={tr('Marque')} options={MARQUES} valeur={marque}
        onChoisir={m => { setMarque(m); setModele(''); setTrouve(undefined) }} />
      <ChampListe libelle={tr('Modèle')} vide={tr('Modèle')} options={modelesDe(marque).map(m => m.nom)} valeur={modele}
        desactive={!marque} onChoisir={choisirModele} />
    </div>
    {trouve && <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-2" role="status">
      {tr('Type choisi : {type}. Vous pouvez le changer ci-dessous.', { type: nomDuType(trouve) })}</p>}
    {trouve === null && <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-2" role="status">
      {tr('Choisissez ci-dessous le type qui s’en rapproche le plus.')}</p>}
  </div>
}
