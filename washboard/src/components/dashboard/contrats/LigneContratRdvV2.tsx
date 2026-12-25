'use client'

import Link from 'next/link'
import { ChevronRight, Repeat } from 'lucide-react'
import { corps, corpsFort } from '@/components/dashboard/FeuilleV2'
import { useT } from '@/components/i18n/I18nProvider'
import { GRIS } from './communs'

/** Dans la fiche d'un rendez-vous : ce lavage vient d'un contrat. Rien pour les autres. */
export default function LigneContratRdvV2({ contratId }: { contratId?: string | null }) {
  const t = useT()
  if (!contratId) return null
  return <Link href={`/dashboard/chiffres/contrats?contrat=${contratId}`} className="mt-3 flex min-h-[52px] items-center gap-3 rounded-[var(--v2-radius-carte)] border border-[color:var(--v2-filet)] px-3.5 py-2.5">
    <Repeat size={18} aria-hidden className="shrink-0 text-[color:var(--v2-color-accent)]" />
    <span className="min-w-0 flex-1">
      <span className={`block text-[14.5px] ${corpsFort}`}>{t('Client sous contrat')}</span>
      <span className={`block text-[12.5px] ${corps} ${GRIS}`}>{t('Ce lavage revient régulièrement')}</span>
    </span>
    <ChevronRight size={18} aria-hidden className={GRIS} />
  </Link>
}
