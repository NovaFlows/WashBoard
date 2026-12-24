'use client'

import { useT } from '@/components/i18n/I18nProvider'

/** Photos d'une demande de devis, en vignettes : un appui ouvre la photo en grand. Liens temporaires (1 h), jamais passés à l'optimiseur d'images. */
export default function PhotosDemande({ photos, arrondi = 'rounded-xl' }: { photos: string[]; arrondi?: string }) {
  const t = useT()
  if (photos.length === 0) return null
  return <div className="grid grid-cols-3 gap-2">
    {photos.map((lien, i) => <a key={lien} href={lien} target="_blank" rel="noopener noreferrer" aria-label={t('Voir la photo {n} en grand', { n: i + 1 })}
      className={`block aspect-square overflow-hidden bg-zinc-100 dark:bg-zinc-800 ${arrondi}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- lien signé et privé, déjà réduit à l'envoi */}
      <img src={lien} alt="" loading="lazy" className="h-full w-full object-cover" />
    </a>)}
  </div>
}
