'use client'

// Indicatif du laveur connecté, pour les champs téléphone du tableau de bord (lib/phoneChamp.ts).
//
// Posé une fois par la mise en page du tableau de bord, lu par `useIndicatifLaveur()`. Seul le code du
// pays y passe, jamais le numéro. Sans fournisseur — démo, espace employé, test — la valeur est la France.

import { createContext, useContext } from 'react'
import type { CodePaysChamp } from '@/lib/phoneChamp'

const ContexteIndicatif = createContext<CodePaysChamp>('FR')

export function IndicatifLaveurProvider({ code, children }: { code: CodePaysChamp; children: React.ReactNode }) {
  return <ContexteIndicatif.Provider value={code}>{children}</ContexteIndicatif.Provider>
}

/** Indicatif proposé d'abord dans un champ téléphone : celui du pays du laveur. */
export function useIndicatifLaveur(): CodePaysChamp {
  return useContext(ContexteIndicatif)
}
