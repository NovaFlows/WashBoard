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

export type ReponseEstEquipe = { membre: boolean; compte: string | null; listeConfiguree: boolean }

export function useEstEquipeSupport(): { estEquipe: boolean; reponse: ReponseEstEquipe | null } {
  const [reponse, setReponse] = useState<ReponseEstEquipe | null>(null)

  useEffect(() => {
    let annule = false
    fetch('/api/support/est-equipe')
      .then(async res => {
        if (!res.ok) return
        const json = await res.json().catch(() => null)
        if (!annule && typeof json?.membre === 'boolean') setReponse(json)
      })
      .catch(() => { /* silencieux : jamais d'entrée affichée par erreur */ })
    return () => { annule = true }
  }, [])

  return { estEquipe: reponse?.membre === true, reponse }
}
