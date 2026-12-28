'use client'

import { useEffect } from 'react'
import { cleRepereCarte, jetonRetenuValide } from '@/lib/carteFideliteAcces'

/** Garde le lien de la carte sur CE téléphone : la page de réservation du laveur y affiche ensuite « Ma carte de
 *  fidélité » (components/booking/LienMaCarte.tsx). Un repère par laveur, rien de personnel dedans. */
export default function RetenirCarte({ slug, jeton }: { slug: string; jeton: string }) {
  useEffect(() => {
    if (!jetonRetenuValide(jeton)) return
    try { window.localStorage.setItem(cleRepereCarte(slug), jeton) } catch { /* navigation privée : tant pis */ }
  }, [slug, jeton])
  return null
}
