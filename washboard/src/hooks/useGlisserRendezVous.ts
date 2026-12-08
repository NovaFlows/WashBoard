'use client'

import { useCallback, useEffect, useRef, useState, type PointerEvent as PointerReact, type MouseEvent as SourisReact } from 'react'
import type { Booking } from '@/components/dashboard/calendrierTypes'
import { DELAI_APPUI_MS, TOLERANCE_PX, dateDepuisMinutes, nouveauDebutMin } from '@/lib/glisserRdv'

// Le geste « maintenir, puis glisser » sur un rendez-vous de la grille de l'agenda.
//  - Au doigt : appui long (le temps de distinguer un appui d'un défilement), puis glissement. Un doigt qui bouge avant la
//    fin de l'appui long fait défiler la page. Une fois le rendez-vous « détaché », la page ne défile plus.
//  - À la souris : clic maintenu. Il n'y a pas de défilement à protéger, donc le rendez-vous suit la souris dès qu'elle
//    bouge, sans attendre la fin de l'appui ; et il reste « accroché » même quand le curseur sort de sa zone.
// Un simple clic (sans maintien ni mouvement) ouvre la fiche comme avant.

export type RetourDeplacement = { type: 'ok' | 'erreur'; texte: string; annuler?: () => void }

type Geste = {
  booking: Booking
  jour: Date
  pointerId: number
  /** Le bouton du rendez-vous, qui garde le pointeur même quand il en sort. */
  cible: HTMLElement
  /** Doigt (vrai) ou souris/stylet (faux). */
  tactile: boolean
  x0: number
  y0: number
  actif: boolean
  minuteur: number | null
  debutMin: number
  dureeMin: number
  plageDebutMin: number
  plageFinMin: number
  minParPx: number
  nouveau: number
}

export type PoigneesRdv = {
  onPointerDown: (e: PointerReact<HTMLElement>) => void
  onPointerMove: (e: PointerReact<HTMLElement>) => void
  onPointerUp: (e: PointerReact<HTMLElement>) => void
  onPointerCancel: (e: PointerReact<HTMLElement>) => void
  onClick: (e: SourisReact<HTMLElement>) => void
  onContextMenu: (e: SourisReact<HTMLElement>) => void
}

/**
 * @param onDeplacer déplace le rendez-vous au nouveau début ; rend `null` si c'est fait, sinon le message d'erreur.
 *                   `undefined` : rien n'est déplaçable (agenda en lecture seule) et le geste est désactivé.
 * @param libelleDeplace texte de confirmation (« Rendez-vous déplacé à 14:30 »), déjà traduit.
 */
export function useGlisserRendezVous(
  onDeplacer: ((b: Booking, debut: Date) => Promise<string | null>) | undefined,
  libelleDeplace: (debut: Date) => string,
) {
  const geste = useRef<Geste | null>(null)
  const clicSupprime = useRef(false)
  const deplacer = useRef(onDeplacer)
  const libelle = useRef(libelleDeplace)
  useEffect(() => { deplacer.current = onDeplacer; libelle.current = libelleDeplace })

  /** Le rendez-vous détaché, avec son début d'aperçu (minutes depuis minuit) ; `attente` pendant l'enregistrement. */
  const [glisse, setGlisse] = useState<{ id: string; debutMin: number; attente: boolean } | null>(null)
  const [retour, setRetour] = useState<RetourDeplacement | null>(null)

  // La page ne défile pas pendant qu'on déplace un rendez-vous : un écouteur non passif est le seul moyen de l'empêcher
  // sur iPhone et Android.
  useEffect(() => {
    const bloquer = (e: TouchEvent) => { if (geste.current?.actif) e.preventDefault() }
    window.addEventListener('touchmove', bloquer, { passive: false })
    return () => window.removeEventListener('touchmove', bloquer)
  }, [])

  // La confirmation (avec « Annuler ») disparaît seule.
  useEffect(() => {
    if (!retour) return
    const t = window.setTimeout(() => setRetour(null), retour.type === 'ok' ? 7000 : 6000)
    return () => window.clearTimeout(t)
  }, [retour])

  const deposer = useCallback(async (g: Geste) => {
    const ancien = new Date(g.booking.scheduled_at)
    const nouveau = dateDepuisMinutes(g.jour, g.nouveau)
    const faire = deplacer.current
    if (!faire) { setGlisse(null); return }
    let erreur: string | null
    try { erreur = await faire(g.booking, nouveau) } catch { erreur = 'Erreur lors de la modification' }
    setGlisse(null)
    if (erreur) { setRetour({ type: 'erreur', texte: erreur }); return }
    setRetour({
      type: 'ok',
      texte: libelle.current(nouveau),
      // Annuler remet le rendez-vous à son ancienne heure, avec les mêmes vérifications.
      annuler: () => {
        void (async () => {
          const f = deplacer.current
          const e2 = f ? await f(g.booking, ancien) : null
          setRetour(e2 ? { type: 'erreur', texte: e2 } : null)
        })()
      },
    })
  }, [])

  /** Détache le rendez-vous : à partir de là il suit le pointeur. */
  const activer = useCallback((g: Geste) => {
    if (g.actif) return
    if (g.minuteur) window.clearTimeout(g.minuteur)
    g.minuteur = null
    g.actif = true
    try { g.cible.setPointerCapture(g.pointerId) } catch { /* le geste marche aussi sans capture */ }
    try { navigator.vibrate?.(12) } catch { /* pas de vibration sur cet appareil */ }
    setGlisse({ id: g.booking.id, debutMin: g.nouveau, attente: false })
  }, [])

  const abandonner = useCallback(() => {
    const g = geste.current
    if (g?.minuteur) window.clearTimeout(g.minuteur)
    geste.current = null
    setGlisse(null)
  }, [])

  /** Les poignées à poser sur le bouton d'un rendez-vous. */
  const poignees = useCallback((p: {
    booking: Booking
    jour: Date
    debutMin: number
    dureeMin: number
    plageDebutMin: number
    plageFinMin: number
    ouvrir: () => void
  }): PoigneesRdv => ({
    onPointerDown: e => {
      if (!deplacer.current || e.button !== 0) return
      // Un geste resté en plan (relâchement perdu) ne doit pas bloquer le suivant.
      if (geste.current?.minuteur) window.clearTimeout(geste.current.minuteur)
      geste.current = null
      // Un rendez-vous annulé ou terminé ne se déplace pas.
      if (p.booking.status === 'cancelled' || p.booking.status === 'done') return
      const colonne = e.currentTarget.closest('[data-grille-colonne]') as HTMLElement | null
      const hauteur = colonne?.getBoundingClientRect().height ?? 0
      if (hauteur <= 0) return
      const cible = e.currentTarget
      const g: Geste = {
        booking: p.booking, jour: p.jour, pointerId: e.pointerId, cible, tactile: e.pointerType === 'touch',
        x0: e.clientX, y0: e.clientY, actif: false, minuteur: null,
        debutMin: p.debutMin, dureeMin: p.dureeMin, plageDebutMin: p.plageDebutMin, plageFinMin: p.plageFinMin,
        minParPx: (p.plageFinMin - p.plageDebutMin) / hauteur, nouveau: p.debutMin,
      }
      // À la souris, le pointeur est gardé dès l'appui : même si le curseur sort du rendez-vous en bougeant vite,
      // les mouvements suivants arrivent toujours au geste.
      if (!g.tactile) { try { cible.setPointerCapture(g.pointerId) } catch { /* sans capture, le geste reste possible */ } }
      g.minuteur = window.setTimeout(() => { if (geste.current === g) activer(g) }, DELAI_APPUI_MS)
      geste.current = g
    },
    onPointerMove: e => {
      const g = geste.current
      if (!g || e.pointerId !== g.pointerId) return
      if (!g.actif) {
        if (Math.hypot(e.clientX - g.x0, e.clientY - g.y0) <= TOLERANCE_PX) return
        // Au doigt, bouger avant la fin de l'appui long = on fait défiler la page, pas glisser un rendez-vous.
        if (g.tactile) { abandonner(); return }
        // À la souris, bouger en maintenant le clic = on déplace : le rendez-vous suit tout de suite.
        activer(g)
      }
      g.nouveau = nouveauDebutMin({
        debutMin: g.debutMin, dureeMin: g.dureeMin, deltaPx: e.clientY - g.y0, minParPx: g.minParPx,
        plageDebutMin: g.plageDebutMin, plageFinMin: g.plageFinMin,
      })
      setGlisse({ id: g.booking.id, debutMin: g.nouveau, attente: false })
    },
    onPointerUp: e => {
      const g = geste.current
      if (!g || e.pointerId !== g.pointerId) return
      if (g.minuteur) window.clearTimeout(g.minuteur)
      geste.current = null
      if (!g.actif) return // appui court : le clic ouvre la fiche
      // Le « clic » qui suit le relâchement ne doit pas ouvrir la fiche.
      clicSupprime.current = true
      window.setTimeout(() => { clicSupprime.current = false }, 60)
      if (g.nouveau === g.debutMin) { setGlisse(null); return }
      setGlisse({ id: g.booking.id, debutMin: g.nouveau, attente: true })
      void deposer(g)
    },
    onPointerCancel: () => abandonner(),
    onClick: e => {
      if (clicSupprime.current) { e.preventDefault(); e.stopPropagation(); return }
      p.ouvrir()
    },
    // L'appui long ouvre sinon le menu du navigateur (clic droit, « copier l'image »…).
    onContextMenu: e => { if (geste.current) e.preventDefault() },
  }), [abandonner, activer, deposer])

  return { glisse, retour, fermerRetour: () => setRetour(null), poignees, actif: !!onDeplacer }
}
