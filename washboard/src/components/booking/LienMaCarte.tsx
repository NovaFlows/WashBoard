'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { cleRepereCarte, jetonRetenuValide } from '@/lib/carteFideliteAcces'
import { useT } from '@/components/i18n/I18nProvider'

/** « Ma carte de fidélité » en haut du formulaire de réservation, pour un client qui a déjà une carte chez ce laveur
 *  sur ce téléphone (le repère vient de components/fidelite/RetenirCarte.tsx). Sinon : rien, la page reste telle quelle. */
export default function LienMaCarte({ slug }: { slug: string }) {
  const t = useT()
  const [jeton, setJeton] = useState<string | null>(null)
  useEffect(() => {
    try {
      const v = window.localStorage.getItem(cleRepereCarte(slug))
      if (jetonRetenuValide(v)) setJeton(v)
    } catch { /* stockage indisponible */ }
  }, [slug])
  if (!jeton) return null
  return (
    <div className="mb-3 flex justify-end">
      <Link
        href={`/fidelite/${jeton}`}
        className="inline-flex min-h-11 items-center rounded-full border border-slate-300 bg-white/90 px-4 text-[14px] font-semibold text-slate-800 shadow-sm dark:border-zinc-700 dark:bg-zinc-900/90 dark:text-zinc-100"
      >
        {t('Ma carte de fidélité')}
      </Link>
    </div>
  )
}
