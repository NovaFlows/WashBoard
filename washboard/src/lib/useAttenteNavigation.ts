'use client'

import { useCallback, useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'

/** Destination touchée, tant que sa page n'est pas arrivée : le menu l'allume sans attendre le serveur. L'attente
 *  s'éteint d'elle-même quand l'adresse change, ou au bout de 15 s si la navigation n'aboutit pas (réseau coupé). */
export function useAttenteNavigation(): [string | null, (href: string) => void] {
  const pathname = usePathname() ?? ''
  const [attente, setAttente] = useState<{ href: string; depuis: string } | null>(null)
  const enAttente = attente && attente.depuis === pathname ? attente.href : null

  useEffect(() => {
    if (!enAttente) return
    const minuteur = setTimeout(() => setAttente(null), 15_000)
    return () => clearTimeout(minuteur)
  }, [enAttente])

  // Retoucher l'écran affiché pendant une attente l'annule.
  const viser = useCallback((href: string) => setAttente(href === pathname ? null : { href, depuis: pathname }), [pathname])
  return [enAttente, viser]
}
