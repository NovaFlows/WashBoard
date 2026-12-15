'use client'

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { Check, Search, X } from 'lucide-react'
import { useT } from '@/components/i18n/I18nProvider'
import { useBloquerDefilement, useGlisserPourFermer } from '@/hooks/useFeuilleTactile'
import { GROUPES_CHAMP, filtrerPays, type CodePaysChamp, type PaysChamp } from '@/lib/phoneChamp'
import { Drapeau } from '@/components/ui/Drapeau'

// Liste des indicatifs du champ téléphone : feuille du bas sur mobile, fenêtre ancrée au champ sur ordinateur.
// Rendue dans un portail sur <body> : une feuille du tableau de bord (`overflow-hidden`) la rognerait, et les
// variables de la page de réservation (--booking-accent) n'y arrivent pas, d'où la couleur passée en propriété.

export type StyleListe = 'clair' | 'v2'

const LARGEUR_POPOVER = 340
const HAUTEUR_POPOVER = 360
const SELECTEUR_FOCUSABLE = 'button, [href], input, [tabindex]:not([tabindex="-1"])'

export default function ListeIndicatifs({
  idChamp, ancre, mobile, courant, pays, style, accent, onChoisir, onFermer,
}: {
  idChamp: string
  ancre: HTMLElement
  mobile: boolean
  courant: CodePaysChamp
  pays: readonly PaysChamp[]
  style: StyleListe
  /** Couleur de marque (page de réservation) ; absente : l'accent du tableau de bord. */
  accent?: string
  onChoisir: (code: CodePaysChamp) => void
  onFermer: () => void
}) {
  const t = useT()
  const [requete, setRequete] = useState('')
  const [actif, setActif] = useState(-1)
  const [visible, setVisible] = useState(!mobile)
  const racine = useRef<HTMLDivElement>(null)
  const recherche = useRef<HTMLInputElement>(null)
  const fermer = useRef<HTMLButtonElement>(null)
  const glisser = useGlisserPourFermer(onFermer)
  useBloquerDefilement(mobile)

  const filtrees = filtrerPays(requete, pays)
  const groupes = requete.trim() === ''
  const couleur = accent ?? 'var(--v2-color-accent)'

  useEffect(() => {
    if (!mobile) return
    const id = requestAnimationFrame(() => setVisible(true))
    return () => cancelAnimationFrame(id)
  }, [mobile])

  // Sur mobile, pas de focus sur la recherche : le clavier couvrirait la moitié des quinze lignes.
  useEffect(() => { (mobile ? fermer.current : recherche.current)?.focus() }, [mobile])

  // Échap en phase de capture, sur window : une feuille du tableau de bord écoute `document` et se
  // fermerait tout entière. Ici seule la liste se ferme.
  useEffect(() => {
    const touche = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); onFermer(); return }
      if (e.key !== 'Tab' || !racine.current) return
      // Le piège de tabulation d'une feuille ne voit pas ce portail : on garde le focus dans la liste.
      const items = [...racine.current.querySelectorAll<HTMLElement>(SELECTEUR_FOCUSABLE)].filter(el => el.tabIndex >= 0)
      if (items.length === 0) return
      const premier = items[0]
      const dernier = items[items.length - 1]
      if (!racine.current.contains(document.activeElement)) { e.preventDefault(); premier.focus() }
      else if (e.shiftKey && document.activeElement === premier) { e.preventDefault(); dernier.focus() }
      else if (!e.shiftKey && document.activeElement === dernier) { e.preventDefault(); premier.focus() }
    }
    window.addEventListener('keydown', touche, true)
    return () => window.removeEventListener('keydown', touche, true)
  }, [onFermer])

  // Fenêtre ancrée : la position est calculée une fois, un défilement ou un redimensionnement la ferme.
  useEffect(() => {
    if (mobile) return
    const defile = (e: Event) => { if (!racine.current?.contains(e.target as Node)) onFermer() }
    window.addEventListener('scroll', defile, true)
    window.addEventListener('resize', onFermer)
    return () => { window.removeEventListener('scroll', defile, true); window.removeEventListener('resize', onFermer) }
  }, [mobile, onFermer])

  function clavier(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (filtrees.length === 0) return
      setActif(a => (e.key === 'ArrowDown' ? (a + 1) % filtrees.length : (a <= 0 ? filtrees.length - 1 : a - 1)))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const p = filtrees[actif] ?? (filtrees.length === 1 ? filtrees[0] : null)
      if (p) onChoisir(p.code)
    }
  }

  const clair = style === 'clair'
  const surface = clair ? 'bg-white text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100' : 'bg-[color:var(--v2-color-surface)] text-[color:var(--v2-color-encre)] [font-family:var(--font-archivo)]'
  const bordureChamp = clair ? 'border-zinc-300 dark:border-zinc-700' : 'border-[color:var(--v2-filet-fort)]'

  let position: CSSProperties | undefined
  if (!mobile) {
    const r = ancre.getBoundingClientRect()
    const dessous = window.innerHeight - r.bottom - 12
    const dessus = r.top - 12
    const enBas = dessous >= 300 || dessous >= dessus
    position = {
      left: Math.max(8, Math.min(r.left, window.innerWidth - LARGEUR_POPOVER - 16)),
      width: LARGEUR_POPOVER,
      ...(enBas
        ? { top: r.bottom + 6, maxHeight: Math.min(HAUTEUR_POPOVER, dessous - 6) }
        : { bottom: window.innerHeight - r.top + 6, maxHeight: Math.min(HAUTEUR_POPOVER, dessus - 6) }),
    }
  }

  const ligne = (p: PaysChamp) => {
    const i = filtrees.indexOf(p)
    const choisi = p.code === courant
    return (
      <button
        key={p.code}
        id={`${idChamp}-opt-${p.code}`}
        type="button"
        role="option"
        aria-selected={choisi}
        tabIndex={-1}
        onClick={() => onChoisir(p.code)}
        onMouseMove={() => setActif(i)}
        className={`flex w-full items-center gap-3 rounded-xl px-3 text-left text-[16px] ${mobile ? 'min-h-[52px]' : 'min-h-11'} ${choisi ? 'font-semibold' : ''} ${i === actif ? 'bg-black/[.14] dark:bg-white/[.14]' : ''}`}
        style={choisi && i !== actif ? { background: `color-mix(in srgb, ${couleur} 11%, transparent)` } : undefined}
      >
        <Drapeau pays={p.code} />
        <span className="flex-1">{t(p.libelle)}</span>
        <span className="tabular-nums opacity-60">{p.indicatif}</span>
        <span className="flex w-[18px] justify-center" style={{ color: couleur }}>{choisi && <Check size={18} strokeWidth={2.2} aria-hidden />}</span>
      </button>
    )
  }

  const corps = (
    <>
      <div className={`relative mx-4 mb-2 ${mobile ? 'mt-1' : 'mt-2.5'}`}>
        <Search size={18} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 opacity-50" />
        <input
          ref={recherche}
          type="search"
          role="combobox"
          aria-expanded="true"
          aria-controls={`${idChamp}-liste`}
          aria-activedescendant={filtrees[actif] ? `${idChamp}-opt-${filtrees[actif].code}` : undefined}
          aria-label={t('Rechercher un pays ou un indicatif')}
          placeholder={t('Pays ou indicatif')}
          autoComplete="off"
          enterKeyHint="search"
          value={requete}
          onChange={e => { setRequete(e.target.value); setActif(-1) }}
          onKeyDown={clavier}
          className={`h-11 w-full rounded-xl border bg-transparent pl-[38px] pr-3 text-[16px] outline-none focus:border-current ${bordureChamp}`}
        />
      </div>
      <div id={`${idChamp}-liste`} role="listbox" aria-label={t('Pays')} className="overflow-y-auto overscroll-contain px-2 pb-3" style={{ overscrollBehavior: 'contain' }}>
        {filtrees.length === 0 && <p className="px-3 pb-6 pt-5 text-[14.5px] leading-relaxed opacity-75">{t('Aucun pays trouvé. Tape le début du nom ou l’indicatif, par exemple 689.')}</p>}
        {groupes
          ? GROUPES_CHAMP.map((g, i) => (
            <div key={g}>
              <p role="presentation" className="px-3 pb-1 pt-3 text-[12.5px] font-medium opacity-60">{t(g)}</p>
              {filtrees.filter(p => p.groupe === i).map(ligne)}
            </div>
          ))
          : filtrees.map(ligne)}
      </div>
    </>
  )

  return createPortal(
    <div className="fixed inset-0 z-[80]">
      <button
        type="button"
        tabIndex={-1}
        aria-hidden
        onClick={onFermer}
        className={`absolute inset-0 cursor-default ${mobile ? `bg-black/40 transition-opacity motion-reduce:transition-none ${visible ? 'opacity-100' : 'opacity-0'}` : ''}`}
      />
      {mobile ? (
        <div
          ref={racine}
          role="dialog"
          aria-modal="true"
          aria-label={t('Indicatif du pays')}
          className={`absolute inset-x-0 bottom-0 flex max-h-[78dvh] flex-col rounded-t-[24px] transition-transform motion-reduce:transition-none ${surface} ${visible ? 'translate-y-0' : 'translate-y-full'}`}
          style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)', touchAction: 'pan-y', transitionDuration: '320ms', transitionTimingFunction: 'cubic-bezier(.32,.72,0,1)', ...glisser.styleFeuille }}
        >
          <div {...glisser.poignee}>
            <div className="flex justify-center pb-1 pt-2.5" aria-hidden><span className="h-1 w-9 rounded-full bg-current opacity-25" /></div>
            <div className="flex items-center pb-1.5 pl-5 pr-2 pt-1.5">
              <p className="flex-1 text-[17px] font-semibold tracking-tight">{t('Indicatif du pays')}</p>
              <button ref={fermer} type="button" onClick={onFermer} aria-label={t('Fermer la liste')} className="flex h-11 w-11 items-center justify-center rounded-full opacity-60">
                <X size={20} strokeWidth={2} aria-hidden />
              </button>
            </div>
          </div>
          {corps}
        </div>
      ) : (
        <div
          ref={racine}
          role="dialog"
          aria-modal="true"
          aria-label={t('Indicatif du pays')}
          className={`absolute flex flex-col overflow-hidden rounded-[14px] border shadow-[0_12px_32px_rgba(0,0,0,.18)] ${surface} ${clair ? 'border-zinc-300 dark:border-zinc-700' : 'border-[color:var(--v2-filet-fort)]'}`}
          style={position}
        >
          {corps}
        </div>
      )}
    </div>,
    document.body,
  )
}
