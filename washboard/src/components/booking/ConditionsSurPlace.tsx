'use client'

import { useT } from '@/components/i18n/I18nProvider'

// « À prévoir sur place » : ce que le laveur demande à son client avant de réserver (accès à une prise électrique,
// à un point d'eau) quand son camion n'a ni générateur ni cuve. Cochés par le laveur dans ses réglages
// (`washers.besoin_prise`, `washers.besoin_eau`). Un simple rappel visible : il ne bloque pas la réservation.
// N'affiche rien si le laveur n'a rien demandé.

export default function ConditionsSurPlace({ prise, eau }: { prise?: boolean | null; eau?: boolean | null }) {
  const t = useT()
  if (!prise && !eau) return null
  return (
    <div
      role="note"
      className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-sm text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-100"
    >
      <p className="font-semibold">{t('À prévoir sur place')}</p>
      <ul className="mt-1 list-disc space-y-0.5 pl-5">
        {prise && <li>{t('Un accès à une prise électrique près du véhicule.')}</li>}
        {eau && <li>{t('Un accès à un point d’eau près du véhicule.')}</li>}
      </ul>
    </div>
  )
}
