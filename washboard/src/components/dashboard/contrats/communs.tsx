'use client'

import type { ReactNode } from 'react'
import Link from 'next/link'
import { ChevronLeft } from 'lucide-react'
import { BOUTON, corps, titre } from '@/components/dashboard/FeuilleV2'
import { useT } from '@/components/i18n/I18nProvider'

export const GRIS = 'text-[color:var(--v2-color-gris)]'
export const SURFACE = 'overflow-hidden rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)]'
export const NOIR = `${BOUTON} gap-2 bg-[color:var(--v2-color-encre)] text-[color:var(--v2-color-surface)]`
export const CLAIR = `${BOUTON} gap-2 border border-[color:var(--v2-filet-fort)] bg-[color:var(--v2-color-surface)] text-[color:var(--v2-color-encre)]`

export function EnTete({ titre: intitule, sousTitre, retour, droite }: { titre: string; sousTitre?: string; retour: string | (() => void); droite?: ReactNode }) {
  const t = useT()
  const fleche = <ChevronLeft size={22} strokeWidth={2} aria-hidden />
  const classe = '-ml-2 flex h-11 w-11 shrink-0 items-center justify-center'
  return <div className="flex items-center gap-1 pb-2">
    {typeof retour === 'string'
      ? <Link href={retour} aria-label={t('Retour')} className={classe}>{fleche}</Link>
      : <button type="button" onClick={retour} aria-label={t('Retour')} className={classe}>{fleche}</button>}
    <div className="min-w-0 flex-1">
      <h1 className={`text-[24px] leading-none ${titre}`}>{intitule}</h1>
      {sousTitre && <p className={`mt-1.5 text-[13px] ${corps} ${GRIS}`}>{sousTitre}</p>}
    </div>
    {droite}
  </div>
}

export function Section({ titre: intitule, children }: { titre: string; children: ReactNode }) {
  return <section className="mt-[22px]">
    <h2 className={`px-0.5 pb-1.5 text-[19px] leading-tight ${titre}`}>{intitule}</h2>
    <div className={SURFACE}><ul className="divide-y divide-[color:var(--v2-filet)]">{children}</ul></div>
  </section>
}

export const messageContrat = (nom: string, laveur: string, lien: string) =>
  `Bonjour ${nom}, voici votre contrat avec ${laveur}, à lire et à signer en ligne : ${lien}`
