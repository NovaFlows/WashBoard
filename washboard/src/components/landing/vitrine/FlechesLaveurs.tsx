'use client'

import { useRef } from 'react'
import { useT } from '@/components/i18n/I18nProvider'

// Flèches du bandeau des laveurs (Alexandre, 2026-12-29) : le bandeau défile tout seul, mais un
// visiteur qui cherche un logo doit pouvoir aller plus vite. Un clic fait glisser la bande jusqu'au
// logo suivant (ou précédent), calé juste après le fondu de gauche, puis le défilement reprend.
// On ne remplace pas l'animation CSS (elle marche sans JS, page pré-calculée) : on avance son horloge.
// Pas de pause()/play() : ils figeraient l'animation et le survol ne la mettrait plus en pause.

const DUREE_GLISSE = 560
/** Largeur du fondu de chaque côté du bandeau (le masque de .defile, 6 %). */
const FONDU = 0.06
/** En dessous de ce déplacement (px), on passe au logo d'après. */
const SAUT_MINI = 28

export default function FlechesLaveurs() {
  const t = useT()
  const racine = useRef<HTMLDivElement>(null)
  const glisse = useRef<{ cible: number; image: number } | null>(null)

  function glisser(sens: 1 | -1) {
    const piste = racine.current?.closest('.laveurs')?.querySelector<HTMLElement>('.defile-piste')
    const liste = piste?.querySelector('ul')
    const anim = piste?.getAnimations()[0]
    if (!piste || !liste || !anim) return // mouvement réduit : pas d'animation, les flèches sont cachées
    const duree = Number(anim.effect?.getTiming().duration)
    const longueur = piste.offsetWidth / 2 // l'animation glisse d'une liste entière (-50 %)
    if (!duree || !longueur) return

    const maintenant = Number(anim.currentTime ?? 0)
    // Pendant une glissade, le clic suivant part de là où elle arrivera : on peut enchaîner vite.
    const depuis = glisse.current?.cible ?? maintenant
    const position = ((depuis % duree) / duree) * longueur
    const marge = (piste.parentElement?.clientWidth ?? 0) * FONDU + 4
    const gauche = piste.getBoundingClientRect().left
    const debuts = [...liste.children].map(li => li.getBoundingClientRect().left - gauche)
    // La liste est doublée : on regarde aussi le tour d'avant et le tour d'après.
    const candidats = [-1, 0, 1, 2].flatMap(tour => debuts.map(d => d + tour * longueur))
    const bord = position + marge
    // Un logo déjà presque en place ne compte pas : chaque clic doit faire bouger franchement la bande.
    const suivants = sens > 0 ? candidats.filter(d => d > bord + SAUT_MINI) : candidats.filter(d => d < bord - SAUT_MINI)
    if (suivants.length === 0) return
    const cible = sens > 0 ? Math.min(...suivants) : Math.max(...suivants)

    let arrivee = depuis + ((cible - marge - position) / longueur) * duree
    let depart = maintenant
    // Jamais d'horloge négative (l'animation disparaîtrait) : même image, un tour plus loin.
    while (arrivee < duree) { arrivee += duree; depart += duree }

    if (glisse.current) cancelAnimationFrame(glisse.current.image)
    const debut = performance.now()
    const pas = (instant: number) => {
      const p = Math.min(1, (instant - debut) / DUREE_GLISSE)
      const adouci = 1 - Math.pow(1 - p, 3)
      anim.currentTime = depart + (arrivee - depart) * adouci
      glisse.current = p < 1 ? { cible: arrivee, image: requestAnimationFrame(pas) } : null
    }
    glisse.current = { cible: arrivee, image: requestAnimationFrame(pas) }
  }

  return (
    <div ref={racine} className="laveurs-fleches">
      <button type="button" onClick={() => glisser(-1)} aria-label={t('Logo précédent')}>
        <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M12.5 4.5 7 10l5.5 5.5" /></svg>
      </button>
      <button type="button" onClick={() => glisser(1)} aria-label={t('Logo suivant')}>
        <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M7.5 4.5 13 10l-5.5 5.5" /></svg>
      </button>
    </div>
  )
}
