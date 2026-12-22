'use client'

// Visibilité de l'entrée « Support » du menu (outil interne, réservé à
// l'équipe) : décidée uniquement par le serveur via /api/support/est-equipe
// (route de `dev`), jamais devinée côté client à partir de l'adresse du
// compte connecté. On part de `false` et on ne passe à `true` que sur une
// réponse serveur qui le confirme explicitement — un échec réseau ou une
// route pas encore déployée ne doivent jamais faire apparaître une entrée
// réservée à l'équipe chez un laveur.
//
// La réponse complète est gardée : `DiagnosticPwa` (écran « Plus ») affiche aussi
// `compte` et `listeConfiguree`, et la lit via SupportBadgesContext au lieu de
// refaire le même appel.

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { FRAICHEUR_EQUIPE_MS, pastilleEnMemoire, pastilleFraiche, retenirPastille } from '@/lib/memoirePastilles'

export type ReponseEstEquipe = { membre: boolean; compte: string | null; listeConfiguree: boolean }

export function useEstEquipeSupport(slug?: string | null): { estEquipe: boolean; reponse: ReponseEstEquipe | null } {
  // Le cadre reste en place d'un écran à l'autre : c'est l'adresse qui dit qu'on a changé d'écran.
  const pathname = usePathname()
  const [reponse, setReponse] = useState<ReponseEstEquipe | null>(() => pastilleEnMemoire<ReponseEstEquipe>('est-equipe', slug))

  useEffect(() => {
    if (pastilleFraiche('est-equipe', slug, FRAICHEUR_EQUIPE_MS)) return
    let annule = false
    fetch('/api/support/est-equipe')
      .then(async res => {
        if (!res.ok) return
        const json = await res.json().catch(() => null)
        if (typeof json?.membre !== 'boolean') return
        retenirPastille('est-equipe', slug, json)
        if (!annule) setReponse(json)
      })
      .catch(() => { /* silencieux : jamais d'entrée affichée par erreur */ })
    return () => { annule = true }
  }, [slug, pathname])

  return { estEquipe: reponse?.membre === true, reponse }
}
