'use client'

import { useEffect, useSyncExternalStore } from 'react'
import { X } from 'lucide-react'
import { abonnerGesteRefuse, fermerGesteRefuse, lireGesteRefuse } from '@/lib/gestesImmediats'
import { corps, corpsFort, police } from '@/components/dashboard/typographieV2'
import { useT } from '@/components/i18n/I18nProvider'

const DUREE_MS = 10_000

/** Un geste affiché tout de suite que le serveur a refusé : l'écran est déjà revenu en arrière, ceci dit pourquoi. */
export default function GesteRefuseV2() {
  const t = useT()
  const g = useSyncExternalStore(abonnerGesteRefuse, lireGesteRefuse, () => null)

  useEffect(() => {
    if (!g) return
    const id = setTimeout(fermerGesteRefuse, DUREE_MS)
    return () => clearTimeout(id)
  }, [g])

  if (!g) return null
  return (
    <div
      key={g.id}
      role="alert"
      className={`fixed inset-x-3 z-[80] mx-auto flex max-w-[440px] items-start gap-3 rounded-[var(--v2-radius-surface)] border bg-[color:var(--v2-color-surface)] py-3 pl-4 pr-2 text-[color:var(--v2-color-encre)] shadow-[0_12px_34px_rgba(22,22,26,.2)] ${police}`}
      style={{ top: 'calc(12px + env(safe-area-inset-top, 0px))', borderColor: 'var(--v2-color-rouge)' }}
    >
      <span className="mt-[7px] h-2 w-2 shrink-0 rounded-full" style={{ background: 'var(--v2-color-rouge)' }} aria-hidden />
      <span className="min-w-0 flex-1">
        <span className={`block text-[15px] ${corpsFort}`}>{g.titre}</span>
        <span className={`mt-0.5 block text-[13.5px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>{g.detail}</span>
      </span>
      <button type="button" onClick={fermerGesteRefuse} aria-label={t('Fermer')} className="flex h-11 w-11 shrink-0 items-center justify-center text-[color:var(--v2-color-gris)]">
        <X size={18} strokeWidth={2} aria-hidden />
      </button>
    </div>
  )
}
