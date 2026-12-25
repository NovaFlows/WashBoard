'use client'

import { useEffect } from 'react'
import './booking.css'

const CLE = 'wb-integre'

/** Page affichée dans le site du laveur (public/integration.js) : elle donne sa hauteur au site, et lui demande de défiler
 *  à sa place, un cadre à sa pleine hauteur ne pouvant pas défiler lui-même. Sans effet partout ailleurs, aperçu du tableau de bord compris. */
export default function PageIntegree() {
  useEffect(() => {
    if (window.parent === window) return
    // Gardé d'une page à l'autre : après la réservation, l'abonnement s'ouvre dans le même cadre, sans le paramètre.
    const mode = new URLSearchParams(window.location.search).get('integre')
    let integre = mode === '1'
    try {
      if (integre) sessionStorage.setItem(CLE, '1')
      else if (mode) sessionStorage.removeItem(CLE)
      else integre = sessionStorage.getItem(CLE) === '1'
    } catch { /* stockage refusé par le navigateur : seule l'adresse compte */ }
    if (!integre) return

    const racine = document.documentElement
    racine.classList.add('wb-integre')
    const dire = (m: object) => window.parent.postMessage(m, '*')
    let derniere = 0
    const mesurer = () => {
      const hauteur = Math.ceil(document.body.getBoundingClientRect().height)
      if (hauteur === derniere) return
      derniere = hauteur
      dire({ type: 'washboard:hauteur', hauteur })
    }
    const guet = new ResizeObserver(mesurer)
    guet.observe(document.body)
    mesurer()
    // Tant que le cadre est hors de l'écran, le navigateur met le guet en pause : une mesure de plus évite un saut à l'arrivée.
    const rattrapage = setTimeout(mesurer, 1500)

    const defiler = window.scrollTo
    const montrer = Element.prototype.scrollIntoView
    window.scrollTo = (() => dire({ type: 'washboard:aller', y: 0 })) as typeof window.scrollTo
    Element.prototype.scrollIntoView = function (options) {
      if (typeof options === 'object' && options?.block === 'nearest') return montrer.call(this, options)
      // Après la mise en page de l'étape qui vient de s'ouvrir.
      requestAnimationFrame(() => { mesurer(); dire({ type: 'washboard:aller', y: this.getBoundingClientRect().top }) })
    }
    return () => {
      guet.disconnect()
      clearTimeout(rattrapage)
      racine.classList.remove('wb-integre')
      window.scrollTo = defiler
      Element.prototype.scrollIntoView = montrer
    }
  }, [])
  return null
}
