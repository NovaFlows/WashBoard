'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useGrandEcran } from '@/hooks/useGrandEcran'

/**
 * Une carte de « Plus » (ordinateur) peut ouvrir directement la fenêtre d'un écran détaillé :
 * une prestation, la zone, un congé, les créneaux intelligents. Une fois la fenêtre fermée ou
 * enregistrée, on revient à cette carte au lieu de laisser le laveur sur un écran qu'il n'a pas
 * demandé (Yanis, 2026-12-29 : « les chemins doivent être logiques »).
 *
 * Appeler la fonction rendue au moment où l'on ouvre la fenêtre par un lien direct. Sur
 * téléphone, rien ne change : on reste sur l'écran détaillé.
 *
 * Le second élément dit s'il faut cacher l'écran détaillé derrière la fenêtre (ordinateur,
 * arrivée directe) : le laveur vient d'une carte, il ne doit pas voir l'ancienne page en fond
 * (Alexandre, 2026-12-29). Il reste vrai jusqu'au retour à la carte, pour qu'elle ne réapparaisse
 * pas une fraction de seconde à la fermeture.
 */
export function useRetourApresFeuille(ouverte: boolean, retour: string): [() => void, boolean] {
  const router = useRouter()
  const grandEcran = useGrandEcran()
  const directe = useRef(false)
  const vue = useRef(false)
  const [depuisCarte, setDepuisCarte] = useState(false)
  useEffect(() => {
    if (ouverte) { vue.current = true; return }
    if (!directe.current || !vue.current) return
    directe.current = false
    if (grandEcran) router.push(retour)
    // Téléphone : on reste sur l'écran détaillé, il doit donc rester visible.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- suit la fermeture de la fenêtre
    else setDepuisCarte(false)
  }, [ouverte, grandEcran, retour, router])
  const arriver = useCallback(() => { directe.current = true; vue.current = false; setDepuisCarte(true) }, [])
  return [arriver, grandEcran && depuisCarte]
}

/** Classe à poser sur l'écran détaillé quand la fenêtre arrive d'une carte : il disparaît, la fenêtre
 *  (`FeuilleV2`, rendue `visible`) reste affichée par-dessus l'en-tête de Plus. */
export const FOND_MASQUE = 'invisible'
