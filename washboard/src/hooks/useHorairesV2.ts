'use client'

import { useMemo, useState } from 'react'
import type { Availability } from '@/types'
import { ajouterPlages, creerPlage, retirerPlage } from '@/lib/horairesApi'
import { unSeulALaFois, type ResultatJour } from '@/lib/horaires'
import { signalerAvancement } from '@/lib/visiteGuidee'

// État de l'écran « Horaires » de la PWA (`HorairesV2`) : les plages affichées et
// leurs deux écritures. La liste locale ne change QU'APRÈS un succès du serveur :
// une plage qui semble retirée et qui ne l'est pas, c'est un créneau qu'on croit
// avoir fermé et que les clients continuent de réserver.
//
// `ajouter` rend un résultat PAR JOUR (`null` si un appel était déjà en cours :
// le second tap est ignoré). Les jours créés entrent dans la liste même quand
// d'autres ont échoué — c'est ce qui est réellement enregistré.
//
// Mêmes routes, mêmes corps que `DisponibilitesManager` (le site).

export function useHorairesV2(plagesInitiales: Availability[]) {
  const [plages, setPlages] = useState(plagesInitiales)

  // Créé une seule fois : le verrou doit survivre aux rendus. L'action n'utilise
  // que `setPlages` (stable) et des fonctions de module.
  const ajouter = useMemo(
    () => unSeulALaFois(async (jours: number[], debut: string, fin: string, centreId?: string | null): Promise<ResultatJour[]> => {
      const resultats = await ajouterPlages(jours, debut, fin, centreId)
      const creees = resultats.flatMap(r => (r.ok ? [r.plage] : []))
      if (creees.length > 0) { setPlages(p => [...p, ...creees]); signalerAvancement('availabilities') }
      return resultats
    }),
    [],
  )

  /** `null` si la plage est retirée, sinon la phrase d'erreur. */
  async function retirer(id: string): Promise<string | null> {
    const r = await retirerPlage(id)
    if (!r.ok) return r.message
    setPlages(p => p.filter(x => x.id !== id))
    return null
  }

  // Horaires propres à un centre : on part d'une COPIE des horaires généraux, que le laveur
  // retouche ensuite. Rend la phrase d'erreur (ou `null`) ; `undefined` si un appel était déjà en cours.
  const copierVers = useMemo(
    () => unSeulALaFois(async (centreId: string, modeles: Availability[]): Promise<string | null> => {
      const resultats = await Promise.all(modeles.map(m => creerPlage(m.day_of_week, m.start_time, m.end_time, centreId)))
      const creees = resultats.flatMap(r => (r.ok ? [r.data] : []))
      if (creees.length > 0) setPlages(p => [...p, ...creees])
      const echec = resultats.find(r => !r.ok)
      return echec && !echec.ok ? echec.message : null
    }),
    [],
  )

  /** Retire toutes les plages données (retour aux horaires généraux d'un centre). `null` si tout est retiré. */
  async function retirerPlusieurs(ids: string[]): Promise<string | null> {
    const resultats = await Promise.all(ids.map(async id => ({ id, r: await retirerPlage(id) })))
    const retirees = new Set(resultats.filter(x => x.r.ok).map(x => x.id))
    if (retirees.size > 0) setPlages(p => p.filter(x => !retirees.has(x.id)))
    const echec = resultats.find(x => !x.r.ok)
    return echec && !echec.r.ok ? echec.r.message : null
  }

  return { plages, ajouter, retirer, copierVers, retirerPlusieurs }
}
