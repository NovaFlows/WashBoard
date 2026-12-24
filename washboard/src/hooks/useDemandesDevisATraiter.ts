'use client'

// Combien de demandes de devis attendent un prix : pastille du menu, de « Plus » et de l'accueil. Une notification ratée
// ne doit pas faire perdre un client (Alexandre, 2026-12-24). Une panne garde la dernière valeur connue.

import { useCallback, useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { devisEnLigneOuvert } from '@/lib/demandesDevis'
import { EVENEMENT_NOTIFICATION } from '@/lib/pastilleIcone'
import { FRAICHEUR_NON_LUES_MS, pastilleEnMemoire, pastilleFraiche, retenirPastille } from '@/lib/memoirePastilles'

const NOM = 'demandes-devis'
const EVENEMENT = 'wb-demandes-devis'
/** Un ordinateur laissé ouvert toute la journée voit arriver les demandes sans changer d'écran. */
const RELECTURE_MS = 2 * 60_000

/** L'écran des demandes vient de les relire : la pastille suit tout de suite. */
export function annoncerDemandesATraiter(n: number) {
  window.dispatchEvent(new CustomEvent(EVENEMENT, { detail: n }))
}

/** `null` : fonction pas ouverte à ce laveur, ou pas encore lu. */
export function useDemandesDevisATraiter(slug?: string | null): number | null {
  const pathname = usePathname()
  const ouvert = devisEnLigneOuvert(slug)
  const [n, setN] = useState<number | null>(() => (ouvert ? pastilleEnMemoire<number>(NOM, slug) : null))
  const retenir = useCallback((valeur: number) => { retenirPastille(NOM, slug, valeur); setN(valeur) }, [slug])
  const lire = useCallback(() => {
    fetch('/api/demandes-devis?compte=1', { cache: 'no-store' })
      .then(async res => {
        const json = res.ok ? await res.json().catch(() => null) as { aTraiter?: unknown } | null : null
        if (typeof json?.aTraiter === 'number') retenir(json.aTraiter)
      })
      .catch(() => { /* pastille facultative : la notification et l'e-mail restent */ })
  }, [retenir])

  useEffect(() => {
    if (!ouvert) return
    if (!pastilleFraiche(NOM, slug, FRAICHEUR_NON_LUES_MS)) lire()
  }, [ouvert, slug, pathname, lire])

  useEffect(() => {
    if (!ouvert) return
    const siVisible = () => { if (document.visibilityState === 'visible') lire() }
    const surAnnonce = (e: Event) => retenir((e as CustomEvent<number>).detail)
    const minuteur = window.setInterval(siVisible, RELECTURE_MS)
    document.addEventListener('visibilitychange', siVisible)
    window.addEventListener(EVENEMENT, surAnnonce)
    window.addEventListener(EVENEMENT_NOTIFICATION, lire)
    return () => {
      window.clearInterval(minuteur)
      document.removeEventListener('visibilitychange', siVisible)
      window.removeEventListener(EVENEMENT, surAnnonce)
      window.removeEventListener(EVENEMENT_NOTIFICATION, lire)
    }
  }, [ouvert, lire, retenir])

  return ouvert ? n : null
}
