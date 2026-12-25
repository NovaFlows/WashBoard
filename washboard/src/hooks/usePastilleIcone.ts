'use client'

import { useEffect } from 'react'
import { EVENEMENT_NOTIFICATION, pastilleIconeOuverte, reglerPastilleIcone } from '@/lib/pastilleIcone'

/** Application ouverte : l'icône ne garde que ce qui attend encore une réponse (devis à traiter, messages du support). */
export function usePastilleIcone(slug: string | null | undefined, enAttente: number) {
  const ouverte = pastilleIconeOuverte(slug)
  useEffect(() => {
    if (!ouverte) return
    const poser = () => { if (document.visibilityState === 'visible') void reglerPastilleIcone(enAttente, navigator, window.caches) }
    poser()
    document.addEventListener('visibilitychange', poser)
    return () => document.removeEventListener('visibilitychange', poser)
  }, [ouverte, enAttente])

  // Une notification arrive pendant que l'application est ouverte : les pastilles des menus suivent sans attendre.
  useEffect(() => {
    const sw = navigator.serviceWorker
    if (!ouverte || !sw) return
    const surMessage = (e: MessageEvent) => { if (e.data?.type === EVENEMENT_NOTIFICATION) window.dispatchEvent(new Event(EVENEMENT_NOTIFICATION)) }
    sw.addEventListener('message', surMessage)
    return () => sw.removeEventListener('message', surMessage)
  }, [ouverte])
}
