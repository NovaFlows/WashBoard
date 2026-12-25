'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { ImagePlus, X } from 'lucide-react'
import { MAX_PHOTOS_SUPPORT, preparerCapture } from '@/lib/photosSupport'
import { Constat } from '@/components/dashboard/PrestationsUiV2'
import { corps, corpsFort } from '@/components/dashboard/typographieV2'
import { useT } from '@/components/i18n/I18nProvider'

// Captures d'écran jointes à un message d'« Aide et assistance » : choix d'un fichier, collage (Ctrl+V),
// glisser-déposer, vignettes avant envoi. L'envoi lui-même est dans `useSupportThreads`.

type Item = { id: string; fichier: File | null; url: string | null }

export type PhotosJointes = ReturnType<typeof usePhotosJointes>

/** État des photos d'un champ de message. Les vignettes sont des `blob:` créés ici et libérés au retrait,
 *  à l'envoi et au démontage. `prets` ne contient que les photos déjà réduites. */
export function usePhotosJointes() {
  const tr = useT()
  const [items, setItems] = useState<Item[]>([])
  const [erreur, setErreur] = useState<string | null>(null)
  const [survol, setSurvol] = useState(false)
  const courant = useRef<Item[]>([])
  const vivant = useRef(true)

  const maj = useCallback((f: (cur: Item[]) => Item[]) => {
    courant.current = f(courant.current)
    setItems(courant.current)
  }, [])

  useEffect(() => {
    vivant.current = true
    return () => {
      vivant.current = false
      for (const i of courant.current) if (i.url) URL.revokeObjectURL(i.url)
    }
  }, [])

  const ajouter = useCallback((fichiers: File[]) => {
    if (fichiers.length === 0) return
    const place = MAX_PHOTOS_SUPPORT - courant.current.length
    setErreur(fichiers.length > place ? tr('Quatre photos au maximum par message.') : null)
    for (const fichier of fichiers.slice(0, Math.max(place, 0))) {
      const id = crypto.randomUUID()
      maj(cur => [...cur, { id, fichier: null, url: null }])
      preparerCapture(fichier)
        // `preparerCapture` rend le fichier d'origine quand le navigateur ne sait pas le décoder (HEIC hors Safari,
        // fichier abîmé) : on vérifie ici qu'il s'affichera, sinon l'aperçu serait cassé et le serveur le refuserait.
        .then(async prete => (prete && await createImageBitmap(prete).then(b => { b.close(); return true }, () => false) ? prete : null))
        .catch(() => null)
        .then(prete => {
          if (!vivant.current || !courant.current.some(i => i.id === id)) return // retirée pendant la préparation
          if (!prete) {
            maj(cur => cur.filter(i => i.id !== id))
            setErreur(tr('Cette photo n’a pas pu être lue. Essayez en JPEG ou en PNG.'))
            return
          }
          const url = URL.createObjectURL(prete)
          maj(cur => cur.map(i => (i.id === id ? { id, fichier: prete, url } : i)))
        })
    }
  }, [maj, tr])

  const retirer = useCallback((id: string) => {
    const i = courant.current.find(x => x.id === id)
    if (i?.url) URL.revokeObjectURL(i.url)
    maj(cur => cur.filter(x => x.id !== id))
    setErreur(null)
  }, [maj])

  const vider = useCallback(() => {
    for (const i of courant.current) if (i.url) URL.revokeObjectURL(i.url)
    maj(() => [])
    setErreur(null)
  }, [maj])

  /** Remet des photos déjà prêtes (envoi en échec : elles reviennent dans le champ). */
  const restituer = useCallback((fichiers: File[]) => {
    for (const i of courant.current) if (i.url) URL.revokeObjectURL(i.url)
    maj(() => fichiers.slice(0, MAX_PHOTOS_SUPPORT).map(f => ({ id: crypto.randomUUID(), fichier: f, url: URL.createObjectURL(f) })))
    setErreur(null)
  }, [maj])

  /** Ctrl+V dans le champ : une capture seule est jointe ; si du texte accompagne, le collage de texte passe d'abord. */
  const surColle = useCallback((e: React.ClipboardEvent) => {
    const images = Array.from(e.clipboardData.files).filter(f => f.type.startsWith('image/'))
    if (images.length === 0 || e.clipboardData.getData('text/plain')) return
    e.preventDefault()
    ajouter(images)
  }, [ajouter])

  const zoneDepot = {
    onDragOver: (e: React.DragEvent) => {
      if (!Array.from(e.dataTransfer.types).includes('Files')) return
      e.preventDefault()
      setSurvol(true)
    },
    onDragLeave: (e: React.DragEvent) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setSurvol(false)
    },
    onDrop: (e: React.DragEvent) => {
      if (e.dataTransfer.files.length === 0) return
      e.preventDefault()
      setSurvol(false)
      ajouter(Array.from(e.dataTransfer.files))
    },
  }

  return {
    items,
    erreur,
    survol,
    prets: items.flatMap(i => (i.fichier ? [i.fichier] : [])),
    enPreparation: items.some(i => !i.fichier),
    ajouter, retirer, vider, restituer, surColle, zoneDepot,
  }
}

/** Bouton « Joindre une photo » : sur téléphone, le choix s'ouvre sur la galerie ou l'appareil photo. */
export function BoutonJoindrePhotoV2({ photos, avecLibelle = false, equipe = false }: { photos: PhotosJointes; avecLibelle?: boolean; equipe?: boolean }) {
  const tr = useT()
  const entree = useRef<HTMLInputElement>(null)
  const libelle = tr('Joindre une photo')
  return (
    <>
      <input
        ref={entree}
        type="file"
        accept="image/*"
        multiple
        hidden
        tabIndex={-1}
        aria-hidden
        onChange={e => {
          const fichiers = Array.from(e.target.files ?? [])
          e.target.value = '' // permet de rechoisir le même fichier
          photos.ajouter(fichiers)
        }}
      />
      <button
        type="button"
        onClick={() => entree.current?.click()}
        aria-label={libelle}
        title={libelle}
        className={equipe
          ? 'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1651E8] dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
          : avecLibelle
          ? `inline-flex h-11 items-center gap-2 rounded-[var(--v2-radius-bouton)] border border-[color:var(--v2-filet-fort)] px-3.5 text-[14px] ${corpsFort} text-[color:var(--v2-color-encre)] transition-transform active:scale-[.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--v2-color-accent)]/50`
          : 'flex h-12 w-12 shrink-0 items-center justify-center rounded-[var(--v2-radius-bouton)] border border-[color:var(--v2-filet-fort)] bg-[color:var(--v2-color-surface)] text-[color:var(--v2-color-gris)] transition-colors hover:bg-[color:var(--v2-filet)] hover:text-[color:var(--v2-color-encre)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--v2-color-accent)]/50'}
      >
        <ImagePlus size={20} strokeWidth={2} aria-hidden />
        {avecLibelle && libelle}
      </button>
    </>
  )
}

/** Vignettes des photos prêtes à partir, chacune avec sa croix (zone de toucher de 44 px). */
export function VignettesAvantEnvoiV2({ photos }: { photos: PhotosJointes }) {
  const tr = useT()
  if (photos.items.length === 0) return null
  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-3 pr-3 pt-3">
      {photos.items.map((it, i) => (
        <li key={it.id} className="relative h-16 w-16 shrink-0">
          {it.url ? (
            // eslint-disable-next-line @next/next/no-img-element -- aperçu local (blob:), next/image n'en sait rien faire
            <img src={it.url} alt="" className="h-16 w-16 rounded-[10px] border border-[color:var(--v2-filet-fort)] object-cover [object-position:50%_0%]" />
          ) : (
            <span
              role="status"
              aria-label={tr('Préparation…')}
              className="flex h-16 w-16 items-center justify-center rounded-[10px] border border-[color:var(--v2-filet-fort)] bg-[color:var(--v2-color-fond)]"
            >
              <span className="h-5 w-5 animate-spin rounded-full border-2 border-[color:var(--v2-filet-fort)] border-t-[color:var(--v2-color-accent)] motion-reduce:animate-none" />
            </span>
          )}
          <button
            type="button"
            onClick={() => photos.retirer(it.id)}
            aria-label={tr('Retirer la photo {n}', { n: i + 1 })}
            className="group absolute -right-3 -top-3 flex h-11 w-11 items-center justify-center rounded-full focus-visible:outline-none"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[color:var(--v2-color-encre)] text-[color:var(--v2-color-surface)] shadow-sm ring-2 ring-[color:var(--v2-color-surface)] group-focus-visible:ring-[color:var(--v2-color-accent)]">
              <X size={13} strokeWidth={2.6} aria-hidden />
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}

/** Sous le champ : l'erreur éventuelle (annoncée), puis la consigne de discrétion. `sansConsigne` : côté équipe, seule
 *  l'erreur s'affiche. */
export function NotePhotosV2({ photos, sansConsigne = false }: { photos: PhotosJointes; sansConsigne?: boolean }) {
  const tr = useT()
  return (
    <div className="mt-2">
      <div aria-live="polite">
        {photos.erreur && <div className="mb-1.5"><Constat ton="ambre">{photos.erreur}</Constat></div>}
      </div>
      {!sansConsigne && (
        <p className={`text-[12px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>
          {tr('Masquez les informations de vos clients si besoin.')}
        </p>
      )}
    </div>
  )
}
