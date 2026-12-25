'use client'

import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { SIGNATURE_HAUTEUR, SIGNATURE_LARGEUR, signatureValide, traceSignature } from '@/lib/contrats'
import { useT } from '@/components/i18n/I18nProvider'

type Point = { x: number; y: number }

/** Cadre où l'on signe au doigt, au stylet ou à la souris. Rend le tracé dès qu'il ressemble à une signature, `null` sinon.
 *  Toujours blanc, l'encre bleue : la même signature finit sur la feuille. */
export default function ZoneSignature({ initiale = null, onChange, libelle }: { initiale?: string | null; onChange: (trace: string | null) => void; libelle?: string }) {
  const t = useT()
  const svg = useRef<SVGSVGElement>(null)
  const traits = useRef<Point[][]>([])
  const enCours = useRef(false)
  const [trace, setTrace] = useState(initiale ?? '')

  // Safari sur iPhone fait défiler la page malgré `touch-action: none` : seul un écouteur non passif l'en empêche, et React
  // pose les siens en passif.
  useEffect(() => {
    const cadre = svg.current
    if (!cadre) return
    const retenir = (e: TouchEvent) => { if (e.cancelable) e.preventDefault() }
    cadre.addEventListener('touchstart', retenir, { passive: false })
    cadre.addEventListener('touchmove', retenir, { passive: false })
    return () => { cadre.removeEventListener('touchstart', retenir); cadre.removeEventListener('touchmove', retenir) }
  }, [])

  const point = (e: PointerEvent): Point => {
    const r = svg.current!.getBoundingClientRect()
    return { x: (e.clientX - r.left) / r.width * SIGNATURE_LARGEUR, y: (e.clientY - r.top) / r.height * SIGNATURE_HAUTEUR }
  }
  function commencer(e: PointerEvent<SVGSVGElement>) {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    // Une signature déjà enregistrée se remplace, elle ne se complète pas.
    if (traits.current.length === 0 && trace) setTrace('')
    enCours.current = true
    traits.current.push([point(e)])
  }
  function suivre(e: PointerEvent<SVGSVGElement>) {
    if (!enCours.current) return
    const trait = traits.current[traits.current.length - 1]
    const p = point(e), dernier = trait[trait.length - 1]
    // Un point tous les 2 unités : le trait reste lisse et le tracé court.
    if (Math.hypot(p.x - dernier.x, p.y - dernier.y) < 2) return
    trait.push(p)
    setTrace(traceSignature(traits.current))
  }
  function finir() {
    if (!enCours.current) return
    enCours.current = false
    onChange(signatureValide(traceSignature(traits.current)))
  }
  function effacer() {
    traits.current = []
    setTrace('')
    onChange(null)
  }

  return <div className="select-none [-webkit-touch-callout:none]">
    <div className="mb-1 flex min-h-11 items-center justify-between gap-3 text-sm">
      <span className="font-medium">{libelle ?? t('Signez avec le doigt')}</span>
      {trace && <button type="button" onClick={effacer} className="min-h-11 px-1 underline underline-offset-2 opacity-70">{t('Effacer')}</button>}
    </div>
    <svg ref={svg} viewBox={`0 0 ${SIGNATURE_LARGEUR} ${SIGNATURE_HAUTEUR}`} role="img" aria-label={trace ? t('Votre signature') : t('Cadre de signature vide')}
      onPointerDown={commencer} onPointerMove={suivre} onPointerUp={finir} onPointerCancel={finir}
      className="block w-full cursor-crosshair touch-none select-none rounded-xl border-2 border-dashed border-zinc-300 bg-white"
      fill="none" stroke="#1b3a8a" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
      <path d="M24 94H296" stroke="#d9d9de" strokeWidth={1} />
      {trace && <path d={trace} />}
    </svg>
  </div>
}
