'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import type { ReactNode } from 'react'
import { corps, corpsFort } from '@/components/dashboard/FeuilleV2'

// Liste déroulante aux couleurs de la v2, à la place de la liste du navigateur (qui ne se style pas).
// Clavier : flèches, Entrée/Espace, Échap. Une option peut être désactivée (grisée, non choisissable) avec une
// précision à droite (« Occupé jusqu'à 13:00 »). `variante` : « pilule » (filtre) ou « champ » (formulaire, pleine largeur).

export type OptionChoix = { valeur: string; libelle: string; detail?: string; desactive?: boolean }

export default function ListeChoixV2({
  options, valeur, onChange, libelleAccessible, variante = 'champ', icone, id,
}: {
  options: OptionChoix[]
  valeur: string
  onChange: (v: string) => void
  libelleAccessible: string
  variante?: 'pilule' | 'champ'
  icone?: ReactNode
  id?: string
}) {
  const idListe = useId()
  const [ouvert, setOuvert] = useState(false)
  const [surligne, setSurligne] = useState(0)
  const racine = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!ouvert) return
    function dehors(e: PointerEvent) { if (!racine.current?.contains(e.target as Node)) setOuvert(false) }
    function echap(e: KeyboardEvent) { if (e.key === 'Escape') setOuvert(false) }
    document.addEventListener('pointerdown', dehors)
    document.addEventListener('keydown', echap)
    return () => { document.removeEventListener('pointerdown', dehors); document.removeEventListener('keydown', echap) }
  }, [ouvert])

  const courant = options.find(o => o.valeur === valeur) ?? options[0]
  const choisissable = (i: number) => !options[i]?.desactive

  function ouvrir() {
    const i = options.findIndex(o => o.valeur === valeur)
    setSurligne(i >= 0 ? i : Math.max(0, options.findIndex(o => !o.desactive)))
    setOuvert(true)
  }
  function choisir(i: number) {
    if (!choisissable(i)) return
    onChange(options[i].valeur)
    setOuvert(false)
  }
  function deplacer(sens: 1 | -1) {
    setSurligne(i => {
      let n = i + sens
      while (n >= 0 && n < options.length && !choisissable(n)) n += sens
      return n >= 0 && n < options.length ? n : i
    })
  }
  function touche(e: React.KeyboardEvent) {
    if (!ouvert) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); ouvrir() }
      return
    }
    if (e.key === 'ArrowDown') { e.preventDefault(); deplacer(1) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); deplacer(-1) }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choisir(surligne) }
  }

  const declencheur = variante === 'pilule'
    ? `inline-flex h-10 max-w-[70vw] items-center gap-2 rounded-[var(--v2-radius-pilule)] border border-[color:var(--v2-filet-fort)] bg-[color:var(--v2-color-surface)] pl-3.5 pr-3 text-[13.5px] ${corpsFort}`
    : `flex h-11 w-full items-center gap-2 rounded-[var(--v2-radius-bouton)] border border-[color:var(--v2-filet-fort)] bg-[color:var(--v2-color-surface)] px-3 text-left text-[14px] ${corps}`

  return (
    <div ref={racine} className={variante === 'pilule' ? 'relative inline-block' : 'relative block w-full'}>
      <button
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={ouvert}
        aria-controls={ouvert ? idListe : undefined}
        aria-label={libelleAccessible}
        onClick={() => (ouvert ? setOuvert(false) : ouvrir())}
        onKeyDown={touche}
        className={`${declencheur} text-[color:var(--v2-color-encre)]`}
      >
        {icone}
        <span className="min-w-0 flex-1 truncate">{courant?.libelle}</span>
        <ChevronDown size={15} aria-hidden className={`shrink-0 text-[color:var(--v2-color-gris)] transition-transform ${ouvert ? 'rotate-180' : ''}`} />
      </button>
      {ouvert && (
        <ul
          id={idListe}
          role="listbox"
          aria-label={libelleAccessible}
          className={`absolute left-0 top-full z-30 mt-1.5 overflow-hidden rounded-[var(--v2-radius-carte)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)] p-1 shadow-[0_10px_30px_rgba(0,0,0,0.14)] ${variante === 'pilule' ? 'min-w-[13rem] max-w-[80vw]' : 'w-full'}`}
        >
          {options.map((o, i) => {
            const selectionne = o.valeur === courant?.valeur
            return (
              <li
                key={o.valeur}
                role="option"
                aria-selected={selectionne}
                aria-disabled={o.desactive || undefined}
                onPointerEnter={() => { if (!o.desactive) setSurligne(i) }}
                onClick={() => choisir(i)}
                className={`flex min-h-11 items-center justify-between gap-3 rounded-[10px] px-3 text-[14px] ${selectionne ? corpsFort : corps} ${
                  o.desactive
                    ? 'cursor-not-allowed text-[color:var(--v2-color-gris)] opacity-70'
                    : `cursor-pointer text-[color:var(--v2-color-encre)] ${i === surligne ? 'bg-[color:var(--v2-filet)]' : ''}`
                }`}
              >
                <span className="min-w-0 truncate">{o.libelle}</span>
                {o.detail && <span className={`shrink-0 text-[12px] ${corps} text-[color:var(--v2-color-gris)]`}>{o.detail}</span>}
                {selectionne && !o.desactive && <Check size={15} strokeWidth={2.5} aria-hidden className="shrink-0" style={{ color: 'var(--v2-color-vert)' }} />}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
