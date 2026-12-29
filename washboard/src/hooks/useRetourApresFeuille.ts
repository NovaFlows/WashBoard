'use client'

import { useEffect, useRef } from 'react'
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
 */
export function useRetourApresFeuille(ouverte: boolean, retour: string): () => void {
  const router = useRouter()
  const grandEcran = useGrandEcran()
  const directe = useRef(false)
  const vue = useRef(false)
  useEffect(() => {
    if (ouverte) { vue.current = true; return }
    if (!directe.current || !vue.current) return
    directe.current = false
    if (grandEcran) router.push(retour)
  }, [ouverte, grandEcran, retour, router])
  return () => { directe.current = true; vue.current = false }
}
