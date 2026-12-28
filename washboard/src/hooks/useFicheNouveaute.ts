'use client'

import { useCallback, useEffect, useState } from 'react'
import { washEOuvert, CLE_INTRO_WASH_E, EVENEMENT_FIN_INTRO_WASH_E } from '@/lib/washE/ouverture'

/** Fiche d'annonce montrée UNE fois par appareil, peu après l'arrivée. `cle` retient qu'elle a été vue.
 *  Une seule nouveauté à la fois : si Wash-E doit encore se présenter, elle attend la fin de sa présentation. `avant` : une autre fiche à voir d'abord ;
 *  tant qu'elle ne l'a pas été, celle-ci attend une prochaine ouverture. */
export function useFicheNouveaute(cle: string, permise: boolean, slug: string, avant?: string): [ouverte: boolean, fermer: () => void] {
  const [ouverte, setOuverte] = useState(false)

  useEffect(() => {
    if (!permise) return
    const vue = () => { try { return !!localStorage.getItem(cle) } catch { return false } }
    if (vue()) return
    try { if (avant && !localStorage.getItem(avant)) return } catch { /* pas d'attente */ }
    let introVue = true
    try { introVue = !washEOuvert(slug) || !!localStorage.getItem(CLE_INTRO_WASH_E) } catch { /* pas d'attente */ }
    let id: ReturnType<typeof setTimeout> | undefined
    // Relue au moment d'ouvrir : l'annonce a pu être vue entre-temps à l'endroit même où elle mène.
    const ouvrir = (delai: number) => { id = setTimeout(() => { if (!vue()) setOuverte(true) }, delai) }
    const surFinIntro = () => ouvrir(900)
    if (introVue) ouvrir(1200)
    else window.addEventListener(EVENEMENT_FIN_INTRO_WASH_E, surFinIntro, { once: true })
    return () => { clearTimeout(id); window.removeEventListener(EVENEMENT_FIN_INTRO_WASH_E, surFinIntro) }
  }, [cle, permise, slug, avant])

  const fermer = useCallback(() => {
    try { localStorage.setItem(cle, '1') } catch { /* rien à faire */ }
    setOuverte(false)
  }, [cle])

  return [ouverte, fermer]
}
