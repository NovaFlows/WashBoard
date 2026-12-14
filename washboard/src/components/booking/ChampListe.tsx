'use client'

import { useEffect, useId, useRef, useState } from 'react'

// Liste déroulante soignée avec recherche (marque, modèle) : on tape quelques lettres pour
// filtrer, on touche une ligne pour choisir. Remplace le <select> du navigateur, dont la liste
// s'affichait brute (Alexandre, 2026-12-12).

export default function ChampListe({ libelle, vide, options, valeur, onChoisir, desactive = false, accent }: {
  libelle: string
  /** Texte quand rien n'est choisi. */
  vide: string
  options: string[]
  valeur: string
  onChoisir: (v: string) => void
  desactive?: boolean
  accent?: string
}) {
  const id = useId()
  const [ouvert, setOuvert] = useState(false)
  const [saisie, setSaisie] = useState('')
  const [actif, setActif] = useState(0)
  const [hauteurMax, setHauteurMax] = useState(256)
  const racine = useRef<HTMLDivElement>(null)
  const actifRef = useRef<HTMLLIElement>(null)

  const filtre = saisie.trim().toLowerCase()
  const liste = filtre ? options.filter(o => o.toLowerCase().includes(filtre)) : options

  useEffect(() => {
    if (!ouvert) return
    const dehors = (e: PointerEvent) => { if (!racine.current?.contains(e.target as Node)) fermer() }
    document.addEventListener('pointerdown', dehors)
    return () => document.removeEventListener('pointerdown', dehors)
  }, [ouvert])

  // Sur téléphone, le clavier cache le bas de l'écran : la liste, posée sous le champ, passait derrière lui. On mesure donc la
  // place réellement visible entre le champ et le clavier (`visualViewport`), on limite la hauteur de la liste à cette place, et
  // si elle est trop étroite on remonte le champ en haut de l'écran une fois par ouverture.
  useEffect(() => {
    if (!ouvert) return
    const vv = window.visualViewport
    let remonte = false
    const calculer = () => {
      const r = racine.current?.getBoundingClientRect()
      if (!r) return
      const bas = vv ? vv.offsetTop + vv.height : window.innerHeight
      const place = bas - r.bottom - 16
      if (place < 180 && !remonte) { remonte = true; racine.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' }) }
      setHauteurMax(Math.max(120, Math.min(256, place)))
    }
    calculer()
    vv?.addEventListener('resize', calculer)
    vv?.addEventListener('scroll', calculer)
    window.addEventListener('scroll', calculer, true)
    return () => {
      vv?.removeEventListener('resize', calculer)
      vv?.removeEventListener('scroll', calculer)
      window.removeEventListener('scroll', calculer, true)
    }
  }, [ouvert])

  useEffect(() => { actifRef.current?.scrollIntoView?.({ block: 'nearest' }) }, [actif, ouvert])

  function fermer() { setOuvert(false); setSaisie('') }
  function choisir(v: string) { onChoisir(v); fermer() }

  return <div ref={racine} className="relative">
    <input
      role="combobox"
      aria-label={libelle}
      aria-expanded={ouvert}
      aria-controls={`${id}-liste`}
      aria-autocomplete="list"
      autoComplete="off"
      disabled={desactive}
      placeholder={vide}
      value={ouvert ? saisie : valeur}
      onFocus={() => { setOuvert(true); setActif(Math.max(0, options.indexOf(valeur))) }}
      onClick={() => setOuvert(true)}
      onChange={e => { setSaisie(e.target.value); setOuvert(true); setActif(0) }}
      onKeyDown={e => {
        if (e.key === 'ArrowDown') { e.preventDefault(); setOuvert(true); setActif(a => Math.min(liste.length - 1, a + 1)) }
        else if (e.key === 'ArrowUp') { e.preventDefault(); setActif(a => Math.max(0, a - 1)) }
        else if (e.key === 'Enter' && ouvert) { e.preventDefault(); if (liste[actif]) choisir(liste[actif]) }
        else if (e.key === 'Escape' || e.key === 'Tab') fermer()
      }}
      className="w-full min-h-12 rounded-xl border border-zinc-300 bg-white px-3.5 py-3 pr-9 text-base outline-none transition-colors placeholder:text-zinc-500 focus:border-zinc-500 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900"
      style={ouvert && accent ? { borderColor: accent } : undefined}
    />
    <svg aria-hidden="true" viewBox="0 0 20 20" className={`pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500 transition-transform ${ouvert ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m5 8 5 5 5-5" /></svg>
    {ouvert && <ul id={`${id}-liste`} role="listbox" aria-label={libelle}
      style={{ maxHeight: hauteurMax }}
      className="absolute left-0 right-0 top-full z-30 mt-1.5 overflow-y-auto overscroll-contain touch-pan-y rounded-2xl border border-zinc-200 bg-white p-1.5 shadow-[0_12px_32px_-8px_rgba(0,0,0,0.25)] dark:border-zinc-700 dark:bg-zinc-900">
      {liste.length === 0 && <li className="px-3 py-2.5 text-sm text-zinc-500">—</li>}
      {liste.map((o, i) => <li key={o} ref={i === actif ? actifRef : undefined} role="option" aria-selected={o === valeur}
        // Un tap (`click`), pas `pointerdown` : sur téléphone, poser le doigt pour faire défiler la liste choisissait la ligne touchée.
        // `mousedown` bloqué pour garder le champ actif (et le clavier) quand on clique à la souris.
        onMouseDown={e => e.preventDefault()}
        onClick={() => choisir(o)}
        onMouseEnter={() => setActif(i)}
        className={`flex min-h-11 cursor-pointer items-center justify-between rounded-xl px-3 py-2.5 text-[15px] ${i === actif ? 'bg-zinc-100 dark:bg-zinc-800' : ''} ${o === valeur ? 'font-semibold' : ''}`}>
        <span>{o}</span>
        {o === valeur && <svg aria-hidden="true" viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m4 10 4 4 8-8" /></svg>}
      </li>)}
    </ul>}
  </div>
}
