'use client'

import Link from 'next/link'
import { corpsFort } from '@/components/dashboard/FeuilleV2'
import { useT } from '@/components/i18n/I18nProvider'

/** « Devis et factures » et « Contrats » sont deux volets du même écran « Documents » (Alexandre, 2026-12-25 : la ligne
 *  « Contrats » isolée dans « Plus » ne lui plaisait pas). `replace` : la flèche de retour ramène à « Plus », pas à l'autre volet. */
export default function OngletsDocuments({ actif }: { actif: 'documents' | 'contrats' }) {
  const t = useT()
  return <nav aria-label={t('Documents')} className="mb-1 grid max-w-md grid-cols-2 gap-1 rounded-[14px] bg-[color:var(--v2-filet)] p-1">
    {([['documents', t('Devis et factures')], ['contrats', t('Abonnements et contrats')]] as const).map(([cle, nom]) =>
      <Link key={cle} href={`/dashboard/chiffres/${cle}`} replace aria-current={actif === cle ? 'page' : undefined}
        className={`flex min-h-11 items-center justify-center rounded-[11px] px-2 text-center text-[14px] leading-tight ${corpsFort} ${actif === cle ? 'bg-[color:var(--v2-color-surface)] shadow-[0_1px_3px_rgba(0,0,0,0.12)]' : 'text-[color:var(--v2-color-gris)]'}`}>{nom}</Link>)}
  </nav>
}
