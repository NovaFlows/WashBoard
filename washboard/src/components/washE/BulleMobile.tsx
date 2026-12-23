'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { RobotWashE } from './RobotWashE'

// La bulle de Wash-E sur téléphone : posée en bas à droite, mais le laveur peut la prendre et la lâcher ailleurs. Elle ne reste jamais là où on la lâche : elle file vers le coin
// le plus proche (haut/bas selon la moitié de l'écran, gauche/droite aussi). Le coin n'est PAS retenu : la bulle n'existe que sur l'accueil et revient en bas à droite
// à chaque retour (demande d'Alexandre, 2026-12-23), parce que le composant est démonté quand on quitte l'accueil.

type Coin = { h: 'haut' | 'bas'; g: 'gauche' | 'droite' }
const TAILLE = 58
const MARGE = 14
const SEUIL_GLISSE = 6

type Reperes = { haut: number; bas: number }

/** Les marges sûres de l'appareil (encoche, barre d'accueil), lues une fois dans le navigateur : `env()` n'existe qu'en CSS. */
function lireReperes(sonde: HTMLElement | null): Reperes {
  const s = sonde ? getComputedStyle(sonde) : null
  const haut = s ? parseFloat(s.paddingTop) || 0 : 0
  const bas = s ? parseFloat(s.paddingBottom) || 0 : 0
  // Haut : sous l'en-tête de l'accueil. Bas : au-dessus de la barre de menu, comme la bulle posée d'origine.
  return { haut: haut + 76, bas: bas + 66 + MARGE + 8 + MARGE }
}

function position(coin: Coin, r: Reperes): { left: number; top: number } {
  const largeur = window.innerWidth
  const hauteur = window.innerHeight
  return {
    left: coin.g === 'gauche' ? MARGE : largeur - TAILLE - MARGE,
    top: coin.h === 'haut' ? r.haut : hauteur - TAILLE - r.bas,
  }
}

export function coinLePlusProche(x: number, y: number, largeur: number, hauteur: number): Coin {
  return { g: x < largeur / 2 ? 'gauche' : 'droite', h: y < hauteur / 2 ? 'haut' : 'bas' }
}

export default function BulleMobile({ onOuvrir, label }: { onOuvrir: () => void; label: string }) {
  const sonde = useRef<HTMLDivElement>(null)
  const bouton = useRef<HTMLButtonElement>(null)
  const depart = useRef<{ x: number; y: number; left: number; top: number } | null>(null)
  const aGlisse = useRef(false)
  // null = jamais touchée : placée en CSS, en bas à droite, comme avant. Dès qu'on la prend, on passe en coordonnées.
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null)
  const [glisse, setGlisse] = useState(false)
  const coin = useRef<Coin>({ h: 'bas', g: 'droite' })

  // Tourner le téléphone ou changer la taille de la fenêtre : la bulle reste dans son coin.
  useEffect(() => {
    function recaler() {
      setPos(p => (p ? position(coin.current, lireReperes(sonde.current)) : p))
    }
    window.addEventListener('resize', recaler)
    return () => window.removeEventListener('resize', recaler)
  }, [])

  const surAppui = useCallback((e: React.PointerEvent<HTMLButtonElement>) => {
    const r = bouton.current?.getBoundingClientRect()
    if (!r) return
    aGlisse.current = false
    depart.current = { x: e.clientX, y: e.clientY, left: r.left, top: r.top }
    e.currentTarget.setPointerCapture(e.pointerId)
  }, [])

  const surMouvement = useCallback((e: React.PointerEvent<HTMLButtonElement>) => {
    const d = depart.current
    if (!d) return
    const dx = e.clientX - d.x
    const dy = e.clientY - d.y
    if (!aGlisse.current && Math.hypot(dx, dy) < SEUIL_GLISSE) return
    aGlisse.current = true
    setGlisse(true)
    setPos({ left: d.left + dx, top: d.top + dy })
  }, [])

  const surRelache = useCallback(() => {
    if (!depart.current) return
    depart.current = null
    if (!aGlisse.current) return
    setGlisse(false)
    const r = bouton.current?.getBoundingClientRect()
    if (!r) return
    coin.current = coinLePlusProche(r.left + TAILLE / 2, r.top + TAILLE / 2, window.innerWidth, window.innerHeight)
    setPos(position(coin.current, lireReperes(sonde.current)))
  }, [])

  return (
    <>
      <div ref={sonde} aria-hidden className="pointer-events-none invisible fixed left-0 top-0 h-0 w-0"
        style={{ paddingTop: 'env(safe-area-inset-top, 0px)', paddingBottom: 'env(safe-area-inset-bottom, 0px)' }} />
      <button ref={bouton} type="button" aria-label={label}
        onPointerDown={surAppui} onPointerMove={surMouvement} onPointerUp={surRelache} onPointerCancel={surRelache}
        onClick={() => { if (aGlisse.current) { aGlisse.current = false; return } onOuvrir() }}
        className={`${pos ? '' : 'right-3.5 '}we-glisse fixed z-[16] flex items-center justify-center rounded-full border border-[color:var(--v2-filet-fort)] bg-[color:var(--v2-color-surface)] shadow-[0_8px_22px_rgba(22,22,26,0.2)]`}
        style={{
          width: TAILLE, height: TAILLE, touchAction: 'none',
          ...(pos
            ? { left: pos.left, top: pos.top, transition: glisse ? 'none' : 'left 260ms cubic-bezier(.2,.8,.2,1), top 260ms cubic-bezier(.2,.8,.2,1)' }
            : { bottom: 'calc(66px + 14px + 8px + 14px + env(safe-area-inset-bottom, 0px))' }),
        }}>
        <RobotWashE size={44} />
      </button>
    </>
  )
}
