'use client'

import { useEffect, useRef, useState } from 'react'
import { useT } from '@/components/i18n/I18nProvider'
import { corps, corpsFort } from '@/components/dashboard/typographieV2'
import {
  CLARTE_MAX, CLARTE_MIN, avecClarte, avecTeinte, degradeClarte, degradeTeintes, hexVersTsl, tslVersHex, type Tsl,
} from '@/lib/couleurCurseur'

// « Couleur de ma marque » sur ordinateur (Alexandre, 2026-12-29) : une ligne avec toutes les
// couleurs et un curseur qu'on fait glisser, plus une ligne « plus foncé ↔ plus clair ». La
// couleur suit le doigt (pastille, poignées) ; elle ne s'enregistre qu'au lâcher, ou une demi-
// seconde après la dernière flèche du clavier : une seule écriture, un seul rechargement de l'aperçu.

const ATTENTE_CLAVIER_MS = 500

type Props = {
  /** Couleur enregistrée (ou en cours d'enregistrement). */
  couleur: string
  /** Écriture en cours : un nouveau choix attend qu'elle finisse. */
  enAttente: boolean
  onChoisir: (hex: string) => void
}

export default function CurseurCouleur({ couleur, enAttente, onChoisir }: Props) {
  const t = useT()
  const [brouillon, setBrouillon] = useState<Tsl>(() => hexVersTsl(couleur) ?? { h: 220, s: 80, l: 50 })
  const brouillonRef = useRef(brouillon)
  const touche = useRef(false)
  const enSuspens = useRef<string | null>(null)
  const minuterie = useRef<ReturnType<typeof setTimeout> | null>(null)
  // Lues par la validation différée du clavier : toujours les valeurs du moment, pas celles du premier appui.
  const couleurRef = useRef(couleur)
  const enAttenteRef = useRef(enAttente)
  const choisirRef = useRef(onChoisir)
  useEffect(() => { couleurRef.current = couleur; enAttenteRef.current = enAttente; choisirRef.current = onChoisir })

  // La couleur change ailleurs (« Aux couleurs de mon site », enregistrement fini) : les poignées la suivent,
  // sauf pendant que le laveur les tient.
  useEffect(() => {
    if (touche.current) return
    const lue = hexVersTsl(couleur)
    if (!lue || tslVersHex(lue) === tslVersHex(brouillonRef.current)) return
    brouillonRef.current = lue
    setBrouillon(lue)
  }, [couleur])

  // Un choix fait pendant une écriture part dès qu'elle est finie.
  useEffect(() => {
    if (enAttente || !enSuspens.current) return
    const hex = enSuspens.current
    enSuspens.current = null
    if (hex !== couleur.toLowerCase()) choisirRef.current(hex)
  }, [enAttente, couleur])

  useEffect(() => () => { if (minuterie.current) clearTimeout(minuterie.current) }, [])

  function changer(c: Tsl) {
    brouillonRef.current = c
    setBrouillon(c)
  }

  function valider() {
    touche.current = false
    const hex = tslVersHex(brouillonRef.current)
    if (hex === couleurRef.current.toLowerCase()) return
    if (enAttenteRef.current) { enSuspens.current = hex; return }
    choisirRef.current(hex)
  }

  function validerPlusTard() {
    if (minuterie.current) clearTimeout(minuterie.current)
    minuterie.current = setTimeout(valider, ATTENTE_CLAVIER_MS)
  }

  const hex = tslVersHex(brouillon)

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <span aria-hidden className="h-11 w-11 shrink-0 rounded-full shadow-[inset_0_0_0_1px_rgba(0,0,0,0.08)]" style={{ background: hex }} />
        <div className="min-w-0">
          <span className={`block text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('Votre couleur')}</span>
          <span className={`block text-[14px] uppercase tabular-nums ${corpsFort}`}>{hex}</span>
        </div>
      </div>

      <Glissiere
        libelle={t('Teinte')}
        valeur={brouillon.h}
        min={0}
        max={360}
        pas={2}
        texteValeur={hex}
        fond={degradeTeintes()}
        pouce={hex}
        onDebut={() => { touche.current = true }}
        onChange={v => changer(avecTeinte(brouillonRef.current, v))}
        onFin={valider}
        onClavier={validerPlusTard}
      />
      <Glissiere
        libelle={t('Clarté')}
        valeur={brouillon.l}
        min={CLARTE_MIN}
        max={CLARTE_MAX}
        pas={1}
        texteValeur={hex}
        fond={degradeClarte(brouillon)}
        pouce={hex}
        bornes={[t('Plus foncé'), t('Plus clair')]}
        onDebut={() => { touche.current = true }}
        onChange={v => changer(avecClarte(brouillonRef.current, v))}
        onFin={valider}
        onClavier={validerPlusTard}
      />
    </div>
  )
}

/** Une ligne de couleurs et sa poignée : glisser à la souris ou au doigt, flèches au clavier. */
function Glissiere({ libelle, valeur, min, max, pas, texteValeur, fond, pouce, bornes, onDebut, onChange, onFin, onClavier }: {
  libelle: string
  valeur: number
  min: number
  max: number
  pas: number
  texteValeur: string
  fond: string
  pouce: string
  bornes?: [string, string]
  onDebut: () => void
  onChange: (v: number) => void
  onFin: () => void
  onClavier: () => void
}) {
  const piste = useRef<HTMLDivElement>(null)
  const [tenue, setTenue] = useState(false)
  const part = (valeur - min) / (max - min)

  function depuisPointeur(clientX: number) {
    const r = piste.current?.getBoundingClientRect()
    if (!r || r.width === 0) return
    const p = Math.min(1, Math.max(0, (clientX - r.left) / r.width))
    onChange(min + p * (max - min))
  }

  function clavier(e: React.KeyboardEvent) {
    const pasGrand = (max - min) / 10
    const suivant =
      e.key === 'ArrowRight' || e.key === 'ArrowUp' ? valeur + pas
      : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? valeur - pas
      : e.key === 'PageUp' ? valeur + pasGrand
      : e.key === 'PageDown' ? valeur - pasGrand
      : e.key === 'Home' ? min
      : e.key === 'End' ? max
      : null
    if (suivant === null) return
    e.preventDefault()
    onDebut()
    onChange(Math.min(max, Math.max(min, suivant)))
    onClavier()
  }

  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between">
        <span className={`text-[13px] ${corpsFort}`}>{libelle}</span>
        {bornes && <span className={`text-[12px] ${corps} text-[color:var(--v2-color-gris)]`}>{bornes[0]} · {bornes[1]}</span>}
      </div>
      {/* Zone de prise plus haute que la ligne : on attrape la poignée sans viser au pixel près. */}
      <div
        className="relative flex h-8 cursor-pointer touch-none select-none items-center px-3.5"
        onPointerDown={e => {
          e.currentTarget.setPointerCapture(e.pointerId)
          setTenue(true)
          onDebut()
          depuisPointeur(e.clientX)
          ;(e.currentTarget.querySelector('[role="slider"]') as HTMLElement | null)?.focus({ preventScroll: true })
        }}
        onPointerMove={e => { if (tenue) depuisPointeur(e.clientX) }}
        onPointerUp={() => { if (!tenue) return; setTenue(false); onFin() }}
        onPointerCancel={() => { if (!tenue) return; setTenue(false); onFin() }}
      >
        <div ref={piste} className="relative h-3.5 w-full rounded-full shadow-[inset_0_0_0_1px_rgba(0,0,0,0.08)]" style={{ background: fond }}>
          <div
            role="slider"
            tabIndex={0}
            aria-label={libelle}
            aria-valuemin={min}
            aria-valuemax={max}
            aria-valuenow={Math.round(valeur)}
            aria-valuetext={texteValeur}
            onKeyDown={clavier}
            className={`absolute top-1/2 h-7 w-7 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white outline-none transition-transform duration-150 focus-visible:ring-2 focus-visible:ring-[color:var(--v2-color-encre)] focus-visible:ring-offset-2 motion-reduce:transition-none ${tenue ? 'scale-110' : 'hover:scale-105'}`}
            style={{ left: `${part * 100}%`, background: pouce, boxShadow: '0 2px 6px rgba(0,0,0,0.22), 0 0 0 1px rgba(0,0,0,0.06)' }}
          />
        </div>
      </div>
    </div>
  )
}
