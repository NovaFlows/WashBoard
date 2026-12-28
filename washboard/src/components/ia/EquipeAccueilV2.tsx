'use client'

import Link from 'next/link'
import { Chevron } from '@/components/dashboard/ListeV2'
import { corps, corpsFort } from '@/components/dashboard/typographieV2'
import { useT } from '@/components/i18n/I18nProvider'
import type { Membre } from '@/lib/ia/equipe'
import Personnage from './Personnage'

const EQUIPE = '/dashboard/parametres/assistants/agents'

/** « Mon équipe » en haut de l'accueil (Alexandre, 2026-12-27) : un visage par collègue, qui ouvre sa fiche. */
export default function EquipeAccueilV2({ equipe }: { equipe: readonly Membre[] }) {
  const t = useT()
  return (
    <section aria-label={t('Mon équipe')} className="mt-4 rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)] pb-3">
      <Link href={EQUIPE} className="flex min-h-11 items-center justify-between gap-3 px-4 pt-1">
        <span className={`text-[15px] ${corpsFort}`}>{t('Mon équipe')}</span>
        <Chevron />
      </Link>
      <ul className="grid grid-cols-8 gap-1 px-2.5">
        {equipe.map(m => (
          <li key={m.id} className="min-w-0">
            <Link href={`${EQUIPE}?qui=${m.id}`} className="flex flex-col items-center gap-1 rounded-[10px] py-1 transition-transform active:scale-95">
              <Personnage id={m.id} cadrage="tete" className="aspect-square w-full max-w-[52px] rounded-full" />
              <span className={`w-full truncate text-center text-[12px] leading-tight ${corps}`}>{m.prenom}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
