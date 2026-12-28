'use client'

import Link from 'next/link'
import { corps, corpsFort } from '@/components/dashboard/typographieV2'
import { useT } from '@/components/i18n/I18nProvider'
import type { UsageEquipe } from '@/lib/ia/usage'

/** La part de la limite du jour déjà utilisée, comme dans Claude (lib/ia/usage.ts). */
export default function JaugeEquipe({ usage }: { usage: UsageEquipe }) {
  const t = useT()
  const { pourcent, plusHaut } = usage
  const fini = pourcent >= 100
  const couleur = fini ? 'var(--v2-color-rouge)' : pourcent >= 80 ? 'var(--v2-color-ambre)' : 'var(--v2-color-accent)'
  return (
    <div className="max-w-[560px]">
      <div className="flex items-center gap-3">
        <div role="progressbar" aria-label={t('Utilisation de votre équipe aujourd’hui')} aria-valuenow={pourcent} aria-valuemin={0} aria-valuemax={100} className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-[color:var(--v2-filet-fort)]">
          <div className="h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${pourcent}%`, background: couleur }} />
        </div>
        <span className={`shrink-0 text-[12.5px] tabular-nums ${corps} text-[color:var(--v2-color-gris)]`}>{t('{n} % utilisés aujourd’hui', { n: pourcent })}</span>
      </div>
      {fini && (
        <p role="status" className={`mt-1.5 text-[13.5px] leading-snug ${corps}`}>
          {t('Votre équipe a atteint sa limite du jour. Elle revient demain.')}
          {plusHaut && <> <Link href="/dashboard/abonnement" className={corpsFort} style={{ color: 'var(--v2-color-accent)' }}>{t('Avec le Pro, la limite est trois fois plus haute.')}</Link></>}
        </p>
      )}
    </div>
  )
}
