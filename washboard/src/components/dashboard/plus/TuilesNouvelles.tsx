'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Blocks, Globe } from 'lucide-react'
import { ContenuServicesSite } from '@/components/dashboard/ServicesSite'
import { Feuille, corps, corpsFort } from '@/components/dashboard/FeuilleV2'
import { useT } from '@/components/i18n/I18nProvider'
import './eclairee.css'

// « Mes outils » et « Votre site internet », côte à côte et éclairées, sous les huit tuiles de Plus sur téléphone (Alexandre, 2026-12-30).
// Sur ordinateur, les mêmes en cartes dans « Ma page » (`PlusMaPageBureau`).

export function BadgeNouveau() {
  const t = useT()
  return <span className={`inline-flex shrink-0 rounded-full px-2 py-1 text-[11.5px] leading-none ${corpsFort} text-[color:var(--v2-color-sur-accent)]`} style={{ background: 'var(--v2-color-accent)' }}>{t('Nouveau')}</span>
}

const TUILE = 'wb-ecl flex min-h-[104px] min-w-0 flex-col justify-between gap-2.5 rounded-[var(--v2-radius-surface)] border bg-[color:var(--v2-color-surface)] p-3.5 text-left transition-colors duration-100 active:bg-[color:var(--v2-filet)]'

function Dedans({ Icone, titre, detail }: { Icone: typeof Globe; titre: string; detail: string }) {
  return <>
    <span className="flex w-full items-start justify-between gap-2">
      <span aria-hidden className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[11px] text-[color:var(--v2-color-accent)]" style={{ background: 'color-mix(in srgb, var(--v2-color-accent) 10%, transparent)' }}><Icone size={21} strokeWidth={1.7} /></span>
      <BadgeNouveau />
    </span>
    <span className="min-w-0">
      <span className={`block text-[15px] leading-tight ${corpsFort}`}>{titre}</span>
      <span className={`mt-0.5 block text-[12.5px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>{detail}</span>
    </span>
  </>
}

export default function TuilesNouvelles({ outils, ouvert, onOuvrir }: { /** « Mes outils » est ouvert à ce laveur ; sinon la tuile du site prend toute la largeur. */ outils: boolean; ouvert: string | null; onOuvrir: (href: string) => void }) {
  const t = useT()
  const [site, setSite] = useState(false)
  const href = '/dashboard/parametres/outils'
  return <>
    <div className={`grid gap-3 ${outils ? 'grid-cols-2' : ''}`}>
      {outils && <Link href={href} onClick={() => onOuvrir(href)} aria-busy={ouvert === href || undefined} className={TUILE}><Dedans Icone={Blocks} titre={t('Mes outils')} detail={t('Agenda, réseaux, IA')} /></Link>}
      <button type="button" id="site" onClick={() => setSite(true)} className={TUILE}><Dedans Icone={Globe} titre={t('Votre site internet')} detail={t('Le relier ou le créer')} /></button>
    </div>
    {site && <Feuille titre={t('Votre site internet')} onClose={() => setSite(false)}><ContenuServicesSite /></Feuille>}
  </>
}
