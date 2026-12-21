'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import CalendrierDashboardV2 from '@/components/dashboard/CalendrierDashboardV2'
import { useT } from '@/components/i18n/I18nProvider'
import type { DonneesAgenda } from '@/lib/agendaDonnees'
import { agendaEnMemoire, lireAgenda, retenirAgenda } from '@/lib/agendaMemoire'

// L'écran « Agenda » (essai du 2026-12-21, à la demande d'Alexandre : « sur nakastream c'est limite l'instantané »).
//
// Avant, la page serveur lisait tout l'agenda avant d'envoyer le moindre pixel : on touchait « Agenda » et l'écran ne
// bougeait plus pendant 0,4 à 1 s. Maintenant la page ne prépare que le cadre (menu, barre du bas) ; l'agenda se lit
// par `/api/agenda` pendant que le cadre est déjà affiché.
//
// MÉMOIRE : ce que l'écran a lu reste en mémoire de l'onglet (jamais écrit sur le téléphone : un appareil partagé ne
// garde rien après fermeture). À chaque retour sur l'agenda, il s'affiche TOUT DE SUITE avec ce qu'il avait, puis
// se met à jour : si quelque chose a changé entre-temps (une réservation arrivée), il se redessine avec les données
// fraîches. Rien n'est jamais affiché sans être revérifié.

function Squelette() {
  const t = useT()
  return (
    <div role="status" aria-label={t('Chargement de l’agenda')} className="animate-pulse space-y-3 px-4 pt-4">
      <div className="h-10 w-2/3 rounded-2xl bg-[color:var(--v2-filet)]" />
      <div className="h-24 rounded-2xl bg-[color:var(--v2-filet)]" />
      <div className="h-24 rounded-2xl bg-[color:var(--v2-filet)]" />
      <div className="h-24 rounded-2xl bg-[color:var(--v2-filet)]" />
    </div>
  )
}

export default function AgendaClient({ washerId }: { washerId: string }) {
  const t = useT()
  const [donnees, setDonnees] = useState<DonneesAgenda | null>(() => agendaEnMemoire(washerId))
  const [echec, setEchec] = useState(false)
  // Change quand les données fraîches diffèrent de celles affichées : l'agenda repart de ce qu'il vient de lire.
  const [version, setVersion] = useState(0)
  const affichees = useRef(donnees ? JSON.stringify(donnees) : null)

  useEffect(() => {
    let vivant = true
    void lireAgenda().then(fraiches => {
      if (!vivant) return
      if (!fraiches) {
        // Rien de lu : on garde ce qui est affiché, et on ne signale la panne que s'il n'y a rien à montrer.
        if (!affichees.current) setEchec(true)
        return
      }
      retenirAgenda(fraiches)
      const texte = JSON.stringify(fraiches)
      if (texte === affichees.current) return
      affichees.current = texte
      setDonnees(fraiches)
      setVersion(v => v + 1)
    })
    return () => { vivant = false }
  }, [])

  // L'agenda en mémoire suit ce que le laveur en fait (un rendez-vous clôturé, un congé ajouté) : à son retour, il
  // retrouve l'écran tel qu'il l'a laissé, pas tel qu'il l'avait trouvé.
  const surChangement = useCallback((bookings: DonneesAgenda['bookings'], unavailabilities: DonneesAgenda['unavailabilities']) => {
    const courant = agendaEnMemoire(washerId)
    if (courant) retenirAgenda({ ...courant, bookings, unavailabilities })
  }, [washerId])

  if (!donnees) {
    if (!echec) return <Squelette />
    return (
      <div role="alert" className="px-4 pt-6 text-[15px]">
        <p>{t('Impossible de charger l’agenda pour le moment.')}</p>
        <button type="button" onClick={() => { setEchec(false); void lireAgenda().then(d => { if (d) { retenirAgenda(d); affichees.current = JSON.stringify(d); setDonnees(d) } else setEchec(true) }) }}
          className="mt-3 min-h-11 rounded-2xl bg-[color:var(--v2-color-accent)] px-4 font-semibold text-white">
          {t('Réessayer')}
        </button>
      </div>
    )
  }
  return <CalendrierDashboardV2 key={version} {...donnees} surChangement={surChangement} />
}
