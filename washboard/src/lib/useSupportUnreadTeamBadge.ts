'use client'

// Pendant de `useSupportUnreadBadge`, côté équipe cette fois : nombre de
// messages de laveurs non lus par l'équipe, tous laveurs confondus — affiché
// sur l'entrée « Support (équipe) » de la navigation (voir DashboardShell).
//
// Montée sur chaque page du dashboard, mais l'appel ne part que si `actif` (le
// compte est confirmé de l'équipe par /api/support/est-equipe) : la route
// /api/support/non-lues-equipe répond 401, et journalise un refus, à qui n'est
// pas de l'équipe. Ce filtre n'est qu'un confort, la garde reste côté serveur.
// Un 401 reçu malgré tout n'est pas une erreur à tracer ici.
//
// Purement décoratif, même règle que côté laveur : si l'appel échoue (503),
// on garde la dernière valeur connue plutôt que de retomber à zéro.
//
// Pas d'événement dédié pour un rafraîchissement instantané inter-composants
// ici : la page où l'équipe lit les conversations (/dashboard/support) ne
// rend pas ce menu (voir son commentaire « Volontairement sans la coque du
// tableau de bord ») — il n'y a donc pas de cas où badge et boîte de
// réception coexistent sur le même écran pendant la lecture. Le montage de ce
// hook à l'arrivée sur une page du dashboard, plus le focus pour le cas de
// deux fenêtres/onglets côte à côte, suffisent à garder le nombre à jour.

import { useCallback, useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { pastilleEnMemoire, retenirPastille } from '@/lib/memoirePastilles'

/** `null` : rien à afficher (pas encore chargé, pas membre de l'équipe, ou
 *  aucun appel réussi jusqu'ici). */
export function useSupportUnreadTeamBadge(actif: boolean, slug?: string | null): number | null {
  // Le cadre reste en place d'un écran à l'autre : c'est l'adresse qui dit qu'on a changé d'écran.
  const pathname = usePathname()
  const [count, setCount] = useState<number | null>(() => pastilleEnMemoire<number>('non-lues-equipe', slug))

  const rafraichir = useCallback(() => {
    fetch('/api/support/non-lues-equipe')
      .then(async res => {
        if (!res.ok) return // 401 (pas de l'équipe) ou 503 : rien à afficher, jamais d'erreur ici
        const json = await res.json().catch(() => null)
        if (typeof json?.count !== 'number') return
        retenirPastille('non-lues-equipe', slug, json.count)
        setCount(json.count)
      })
      .catch(() => { /* décoratif : jamais d'erreur visible pour une pastille */ })
  }, [slug])

  useEffect(() => {
    if (!actif) return
    // Toujours relu, contrairement au côté laveur : la boîte de réception n'a pas cette coque, rien ne préviendrait
    // qu'un message vient d'y être lu. La mémoire évite seulement que la pastille clignote.
    rafraichir()
    window.addEventListener('focus', rafraichir)
    return () => window.removeEventListener('focus', rafraichir)
  }, [actif, rafraichir, pathname])

  return count
}
