'use client'

import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { corps, corpsFort } from '@/components/dashboard/FeuilleV2'
import { useOffre } from '@/components/dashboard/OffreContext'
import { useT } from '@/components/i18n/I18nProvider'
import { COULEUR_NON_ATTRIBUE, couleursDesLaveurs } from '@/lib/couleursLaveurs'

// Code couleur des laveurs dans l'agenda du manager (offre Business) : chaque laveur a la couleur choisie dans « Mes
// laveurs », chaque rendez-vous la porte et affiche le nom de son laveur ; un rendez-vous que personne n'a reçu reste
// blanc et dit « Non attribué ». Une légende sous l'agenda relie les couleurs aux noms.
//
// Rien ne change pour un compte sans multi-laveurs, ni pour une entreprise Business sans laveur : le contexte est vide
// et chaque écran garde son habillage d'avant.

export type MembreAgenda = { id: string; name: string; active: boolean; couleur?: string | null }

export type LaveursAgenda = {
  membres: MembreAgenda[]
  couleurs: Map<string, string>
}

export const LaveursAgendaCtx = createContext<LaveursAgenda | null>(null)

/** Charge les laveurs une seule fois (offre Business seulement) et calcule leurs couleurs. */
export function useMembresAgenda(actif: boolean): LaveursAgenda | null {
  const { offre } = useOffre()
  const [membres, setMembres] = useState<MembreAgenda[] | null>(null)
  const veut = actif && offre === 'business'

  useEffect(() => {
    if (!veut) return
    let vivant = true
    fetch('/api/equipe/membres')
      .then(r => (r.ok ? r.json() : null))
      .then(j => { if (vivant && j) setMembres((j.membres ?? []) as MembreAgenda[]) })
      .catch(() => { /* facultatif : sans réponse, l'agenda garde ses couleurs d'avant */ })
    return () => { vivant = false }
  }, [veut])

  return useMemo(() => {
    if (!veut || !membres || membres.length === 0) return null
    return { membres, couleurs: couleursDesLaveurs(membres) }
  }, [veut, membres])
}

export type LaveurDuRdv = { nom: string; couleur: string; attribue: boolean }

/** Le laveur d'un rendez-vous, ou `null` quand l'agenda n'a pas de laveurs à montrer. */
export function laveurDuRdv(laveurs: LaveursAgenda | null, assignedMemberId: string | null | undefined, nonAttribue: string): LaveurDuRdv | null {
  if (!laveurs) return null
  if (!assignedMemberId) return { nom: nonAttribue, couleur: COULEUR_NON_ATTRIBUE, attribue: false }
  const membre = laveurs.membres.find(m => m.id === assignedMemberId)
  if (!membre) return { nom: nonAttribue, couleur: COULEUR_NON_ATTRIBUE, attribue: false }
  return { nom: membre.name, couleur: laveurs.couleurs.get(membre.id) ?? COULEUR_NON_ATTRIBUE, attribue: true }
}

/** Pastille de couleur : un cercle plein, ou un cercle blanc cerclé pour « Non attribué ». */
export function Pastille({ couleur, taille = 10 }: { couleur: string; taille?: number }) {
  const blanc = couleur === COULEUR_NON_ATTRIBUE
  return (
    <span
      aria-hidden
      className="inline-block shrink-0 rounded-full"
      style={{ width: taille, height: taille, background: couleur, border: blanc ? '1.5px solid var(--v2-filet-fort)' : undefined }}
    />
  )
}

/** Pastille + nom du laveur d'un rendez-vous, pour les listes. */
export function PuceLaveur({ rdv, className = '' }: { rdv: { assigned_member_id?: string | null }; className?: string }) {
  const t = useT()
  const laveur = laveurDuRdv(useContext(LaveursAgendaCtx), rdv.assigned_member_id, t('Non attribué'))
  if (!laveur) return null
  return (
    <span className={`flex min-w-0 items-center gap-1.5 text-[12.5px] ${corpsFort} ${laveur.attribue ? '' : 'text-[color:var(--v2-color-gris)]'} ${className}`}>
      <Pastille couleur={laveur.couleur} />
      <span className="truncate">{laveur.nom}</span>
    </span>
  )
}

/** Légende sous l'agenda : une pastille et un nom par laveur, et « Non attribué » en blanc. */
export function LegendeLaveursV2({ className = '' }: { className?: string }) {
  const t = useT()
  const laveurs = useContext(LaveursAgendaCtx)
  if (!laveurs) return null
  // Un laveur désactivé n'apparaît dans la légende que s'il porte encore des rendez-vous visibles : il reste utile
  // pour les reconnaître, mais n'encombre pas la légende des autres.
  const visibles = laveurs.membres.filter(m => m.active)
  return (
    <ul aria-label={t('Légende des laveurs')} className={`flex flex-wrap items-center gap-x-4 gap-y-1.5 ${className}`}>
      {visibles.map(m => (
        <li key={m.id} className={`flex items-center gap-1.5 text-[12.5px] ${corps}`}>
          <Pastille couleur={laveurs.couleurs.get(m.id) ?? COULEUR_NON_ATTRIBUE} />
          {m.name}
        </li>
      ))}
      <li className={`flex items-center gap-1.5 text-[12.5px] ${corps} text-[color:var(--v2-color-gris)]`}>
        <Pastille couleur={COULEUR_NON_ATTRIBUE} />
        {t('Non attribué')}
      </li>
    </ul>
  )
}
