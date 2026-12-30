'use client'

import LogoOutil from '@/components/dashboard/outils/LogoOutil'
import { corps, corpsFort } from '@/components/dashboard/FeuilleV2'
import { useT } from '@/components/i18n/I18nProvider'
import './vedetteWhatsApp.css'

/** « WhatsApp, avec Muse » mis en avant tant qu'il n'est pas relié, dans « Mes outils » et « Mon équipe ». « Coup de cœur » : c'est notre avis, pas un classement de ventes. */
export default function VedetteWhatsApp({ action, onClick }: { action: string; onClick: () => void }) {
  const t = useT()
  return (
    <div className="wb-vw">
      <span className="wb-vw-tour" aria-hidden />
      <button type="button" onClick={onClick} className="wb-vw-carte block w-full px-3.5 py-3.5 text-left">
        <span className={`wb-vw-badge inline-flex rounded-full px-2.5 py-1 text-[12.5px] leading-none ${corpsFort}`}>{t('Notre coup de cœur')}</span>
        <span className="mt-3 flex flex-wrap items-center gap-3 sm:flex-nowrap">
          <LogoOutil id="muse" />
          <span className="min-w-0 flex-1">
            <span className={`block text-[16.5px] leading-tight ${corpsFort}`}>{t('WhatsApp, avec Muse')}</span>
            <span className={`mt-1 block text-[13.5px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>{t('Demandez « J’ai quoi demain ? » en vocal, la réponse arrive dans WhatsApp.').replace(/« /g, '«\u00a0').replace(/ ([»?])/g, '\u00a0$1')}</span>
          </span>
          <span className={`flex h-11 w-full shrink-0 items-center justify-center rounded-[var(--v2-radius-bouton)] px-3.5 text-[14.5px] sm:h-9 sm:w-auto ${corpsFort} text-[color:var(--v2-color-sur-accent)]`} style={{ background: 'var(--v2-color-accent)' }}>{action}</span>
        </span>
      </button>
    </div>
  )
}
