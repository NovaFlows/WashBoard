'use client'

import { useT } from '@/components/i18n/I18nProvider'

/** Chrome commun aux cartes de l'accordéon : ouverte (son contenu),
 *  validée (une ligne résumé + « Modifier »), ou verrouillée (un repère
 *  numéroté, en pointillés — on ne montre pas un contenu qu'il n'est pas
 *  encore temps de remplir). */
export default function SectionCard({
  id, numero, titre, etat, resume, onModifier, children,
}: {
  id: string
  numero: number
  titre: string
  etat: 'open' | 'done' | 'locked'
  resume: string
  onModifier: () => void
  children: React.ReactNode
}) {
  const t = useT()
  return <section id={id} tabIndex={-1} aria-label={titre} className={
    'scroll-mt-4 outline-none rounded-2xl ' + (etat === 'locked'
      ? 'border border-dashed border-zinc-300 dark:border-zinc-700'
      : 'border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900')
  }>
    {etat !== 'open' && <div className="min-h-[58px] px-4 py-2 flex items-center gap-3">
      <span aria-hidden="true" className={'shrink-0 w-[22px] h-[22px] rounded-full flex items-center justify-center text-xs ' + (etat === 'done' ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900' : 'border border-zinc-300 text-zinc-600 dark:text-zinc-400')}>
        {etat === 'done' ? '✓' : numero}
      </span>
      <div className="min-w-0 flex-1"><p className={etat === 'done' ? 'text-xs text-zinc-600 dark:text-zinc-400' : 'text-sm text-zinc-600 dark:text-zinc-400 font-medium'}>{titre}</p>
        {etat === 'done' && <p className="text-sm truncate">{resume}</p>}</div>
      {etat === 'done' && <button type="button" aria-label={`Modifier : ${titre}`} aria-expanded={false} aria-controls={id + '-content'} onClick={onModifier} className="text-sm underline underline-offset-2 min-h-11">{t('Modifier')}</button>}
    </div>}
    <div id={id + '-content'} hidden={etat !== 'open'} className="p-4 sm:p-5">{children}</div>
  </section>
}

/** Rouvre une carte et ramène la vue dessus : sinon le visiteur reste devant celle qu'il vient de refermer. */
export function allerALaCarte(id: string) {
  requestAnimationFrame(() => {
    const card = document.getElementById(id)
    card?.focus({ preventScroll: true })
    card?.scrollIntoView({ behavior: 'auto', block: 'start' })
  })
}
