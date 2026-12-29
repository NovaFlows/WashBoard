'use client'

import Link from 'next/link'
import { ChevronLeft } from 'lucide-react'
import { corpsFort } from '@/components/dashboard/typographieV2'
import { useGrandEcran } from '@/hooks/useGrandEcran'

// Retour des écrans secondaires (demande de Yanis, 2026-12-29). Sur téléphone : la flèche seule,
// vers la liste « Plus ». Sur ordinateur : un vrai bouton qui dit où il mène, et qui revient à la
// CARTE d'où l'on vient (`hrefBureau`, avec son ancre), dans le bon onglet.

type Props = {
  /** Où revient la flèche du téléphone (et le bouton d'ordinateur si `hrefBureau` est absent). */
  href?: string
  hrefBureau?: string
  /** Retour sans changer d'adresse (formulaire ouvert dans la même page). */
  onClick?: () => void
  /** Nom de l'écran d'arrivée, écrit sur le bouton d'ordinateur. */
  label: string
  /** Libellé lu par les lecteurs d'écran sur téléphone (« Retour à Plus »). */
  ariaLabel: string
}

export const BOUTON_RETOUR_BUREAU = `mr-3 inline-flex h-11 shrink-0 items-center gap-1.5 rounded-[12px] border border-[color:var(--v2-filet-fort)] bg-[color:var(--v2-color-surface)] pl-2.5 pr-4 text-[14px] ${corpsFort} text-[color:var(--v2-color-encre)] transition-colors hover:bg-[color:var(--v2-filet)]`

export default function RetourV2({ href, hrefBureau, onClick, label, ariaLabel }: Props) {
  const grandEcran = useGrandEcran()
  const classe = grandEcran ? BOUTON_RETOUR_BUREAU : '-ml-2 flex h-11 w-11 shrink-0 items-center justify-center text-[color:var(--v2-color-encre)]'
  const contenu = grandEcran
    ? <><ChevronLeft size={18} strokeWidth={2.2} aria-hidden />{label}</>
    : <ChevronLeft size={22} strokeWidth={2} />
  const nom = grandEcran ? undefined : ariaLabel
  if (onClick) return <button type="button" onClick={onClick} aria-label={nom} className={classe}>{contenu}</button>
  return <Link href={(grandEcran ? hrefBureau : undefined) ?? href ?? '/dashboard'} aria-label={nom} className={classe}>{contenu}</Link>
}
