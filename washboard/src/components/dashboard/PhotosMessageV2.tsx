'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { corps } from '@/components/dashboard/typographieV2'
import { useT } from '@/components/i18n/I18nProvider'

// Photos jointes à un message de support, dans la bulle (laveur et équipe). Tailles fixes : une image qui
// charge après coup ne déplace rien, donc le défilement vers le dernier message reste juste.

function Indisponible({ className }: { className: string }) {
  const tr = useT()
  return (
    <span className={`flex items-center justify-center bg-[color:var(--v2-color-fond)] px-2 text-center text-[12px] leading-snug ${corps} text-[color:var(--v2-color-gris)] ${className}`}>
      {tr('Photo indisponible')}
    </span>
  )
}

function Vignette({ src, numero, large, onOuvrir }: { src: string; numero: number; large: boolean; onOuvrir: () => void }) {
  const tr = useT()
  const [cassee, setCassee] = useState(false)
  const taille = large ? 'h-[200px] w-[200px]' : 'h-[116px] w-[116px]'
  if (cassee) return <Indisponible className={`${taille} rounded-[12px] border border-black/10`} />
  return (
    <button
      type="button"
      onClick={onOuvrir}
      aria-label={tr('Agrandir la photo {n}', { n: numero })}
      className={`block overflow-hidden rounded-[12px] border border-black/10 bg-[color:var(--v2-color-fond)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--v2-color-accent)] focus-visible:ring-offset-2 ${taille}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- adresse protégée qui redirige vers un lien privé */}
      <img
        src={src}
        alt=""
        decoding="async"
        onError={() => setCassee(true)}
        className="h-full w-full object-cover [object-position:50%_0%]"
      />
    </button>
  )
}

/** Plein écran : fermer par la croix, Échap ou le fond. Posée sur `document.body` : une feuille qui monte
 *  porte un `transform`, qui ferait de `fixed` un simple « en bas de la feuille ». */
function Visionneuse({ src, onClose }: { src: string; onClose: () => void }) {
  const tr = useT()
  const [cassee, setCassee] = useState(false)
  const croix = useRef<HTMLButtonElement>(null)
  const fermer = useRef(onClose)
  useEffect(() => { fermer.current = onClose })

  useEffect(() => {
    const avant = document.activeElement instanceof HTMLElement ? document.activeElement : null
    croix.current?.focus()
    // En capture, pour que Échap ne ferme pas aussi la feuille qui est dessous.
    const auClavier = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fermer.current() }
      else if (e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); croix.current?.focus() }
    }
    document.addEventListener('keydown', auClavier, true)
    return () => {
      document.removeEventListener('keydown', auClavier, true)
      if (avant?.isConnected) avant.focus()
    }
  }, [])

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={tr('Photo jointe')}
      onClick={e => { e.stopPropagation(); onClose() }}
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/85 p-4 overscroll-contain"
      style={{ paddingTop: 'max(16px, env(safe-area-inset-top))', paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}
    >
      <button
        ref={croix}
        type="button"
        onClick={e => { e.stopPropagation(); onClose() }}
        aria-label={tr('Fermer')}
        className="absolute right-3 flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        style={{ top: 'max(12px, env(safe-area-inset-top))' }}
      >
        <X size={22} strokeWidth={2} aria-hidden />
      </button>
      {cassee ? (
        <Indisponible className="h-40 w-56 rounded-[12px]" />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- adresse protégée qui redirige vers un lien privé
        <img
          src={src}
          alt=""
          onClick={e => e.stopPropagation()}
          onError={() => setCassee(true)}
          className="max-h-full max-w-full rounded-[10px] object-contain"
        />
      )}
    </div>,
    document.body,
  )
}

/** Les photos d'une bulle. Un appui sur une vignette l'ouvre en grand. */
export function PhotosMessageV2({ photos }: { photos: string[] }) {
  const [ouverte, setOuverte] = useState<number | null>(null)
  const fermer = useCallback(() => setOuverte(null), [])
  if (photos.length === 0) return null
  return (
    <>
      <ul className="mb-2 flex flex-wrap gap-1.5">
        {photos.map((src, i) => (
          <li key={i}>
            <Vignette key={src} src={src} numero={i + 1} large={photos.length === 1} onOuvrir={() => setOuverte(i)} />
          </li>
        ))}
      </ul>
      {ouverte !== null && photos[ouverte] && <Visionneuse key={photos[ouverte]} src={photos[ouverte]} onClose={fermer} />}
    </>
  )
}
