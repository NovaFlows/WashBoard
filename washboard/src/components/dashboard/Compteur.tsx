'use client'

import { useLayoutEffect, useRef } from 'react'

/** Durée de la montée. Au-delà d'une seconde, le laveur attend son chiffre. */
const DUREE_MS = 900

/** Un chiffre qui monte jusqu'à sa valeur à l'arrivée sur l'écran, puis glisse de l'ancienne à la
 *  nouvelle quand elle change (période suivante). Le rendu React porte toujours la vraie valeur :
 *  sans JavaScript, ou en mouvement réduit, elle s'affiche d'un coup.
 *  `formater` doit être stable (défini hors du composant), sinon la montée repart à chaque rendu. */
export function Compteur({ valeur, formater }: { valeur: number; formater: (v: number) => string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const affiche = useRef(0)

  useLayoutEffect(() => {
    const el = ref.current
    const depart = affiche.current
    if (!el || depart === valeur || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let image = 0
    let debut: number | null = null
    el.textContent = formater(depart)
    const avancer = (maintenant: number) => {
      debut ??= maintenant
      const p = Math.min((maintenant - debut) / DUREE_MS, 1)
      affiche.current = p === 1 ? valeur : Math.round(depart + (valeur - depart) * (1 - (1 - p) ** 4)) // les centimes n'arrivent qu'à la fin
      el.textContent = formater(affiche.current)
      if (p < 1) image = requestAnimationFrame(avancer)
    }
    image = requestAnimationFrame(avancer)
    return () => {
      cancelAnimationFrame(image)
      el.textContent = formater(valeur)
    }
  }, [valeur, formater])

  return <span ref={ref} className="tabular-nums">{formater(valeur)}</span>
}
