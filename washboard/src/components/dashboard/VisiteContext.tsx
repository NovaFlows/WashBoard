'use client'

import { createContext, useContext, useEffect } from 'react'
import type { VisitesAFaire } from '@/lib/visiteGuidee'

// Ce qu'une page dit à la visite guidée, qui vit dans le cadre commun (DashboardShell).

export type SignalDeVisite = {
  /** Donné par `/dashboard` seulement : c'est la seule page qui déclenche les tutos. */
  aFaire?: VisitesAFaire
  /** Donné par Prestations et Horaires, chacune son champ : fait avancer la visite quand l'action est déjà faite. */
  avancement?: { servicesCount?: number; availabilitiesCount?: number }
}

export const VisiteContext = createContext<(signal: SignalDeVisite | null) => void>(() => {})

export function SignalVisite({ aFaire, avancement }: SignalDeVisite) {
  const signaler = useContext(VisiteContext)
  const mobile = aFaire?.mobile, ordinateur = aFaire?.ordinateur
  const services = avancement?.servicesCount, horaires = avancement?.availabilitiesCount
  useEffect(() => {
    signaler({
      aFaire: mobile === undefined || ordinateur === undefined ? undefined : { mobile, ordinateur },
      avancement: { servicesCount: services, availabilitiesCount: horaires },
    })
    return () => signaler(null)
  }, [signaler, mobile, ordinateur, services, horaires])
  return null
}
