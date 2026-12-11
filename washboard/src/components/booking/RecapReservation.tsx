'use client'

import type { LigneRecap } from '@/lib/recapReservation'
import { useT } from '@/components/i18n/I18nProvider'

/** Ce que le client s'apprête à réserver, relu avant de confirmer (lib/recapReservation.ts). */
export default function RecapReservation({ lignes, onModifier }: { lignes: LigneRecap[]; onModifier: () => void }) {
  const t = useT()
  return <div>
    <h2 className="text-base font-semibold mb-1">{t('Récapitulatif')}</h2>
    <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">{t('Vérifiez avant de confirmer.')}</p>
    <dl className="rounded-xl border border-slate-200 dark:border-slate-700 divide-y divide-slate-200 dark:divide-slate-700 text-sm">
      {lignes.filter(l => l.valeur).map(l => <div key={l.titre} className="px-4 py-3">
        <dt className="text-xs text-slate-500 dark:text-slate-400">{l.titre}</dt>
        <dd className="mt-0.5 font-medium break-words whitespace-pre-line">{l.valeur}</dd>
      </div>)}
    </dl>
    <button type="button" onClick={onModifier} className="text-sm underline underline-offset-2 min-h-11">{t('Modifier mes coordonnées')}</button>
  </div>
}
