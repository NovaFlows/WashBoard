'use client'

import LogoOutil from '@/components/dashboard/outils/LogoOutil'
import { corps, corpsFort } from '@/components/dashboard/FeuilleV2'
import { useT } from '@/components/i18n/I18nProvider'
import './vedetteMuse.css'

const SATELLITES = [['whatsapp', 'right-0 top-0'], ['instagram', 'bottom-0 right-1.5'], ['facebook', 'bottom-2 left-0']] as const

/** Muse au centre, ses applications Meta autour (Alexandre, 2026-12-31). Décor : ce qui marche est écrit à côté. */
function MuseEtMeta() {
  return <span aria-hidden className="relative block h-[82px] w-[92px] shrink-0">
    <span className="absolute left-[15px] top-[9px]"><LogoOutil id="muse" taille={60} /></span>
    {SATELLITES.map(([id, place]) => <span key={id} className={`absolute ${place} rounded-[9px] border-2 border-[color:var(--v2-color-surface)]`}><LogoOutil id={id} taille={26} /></span>)}
  </span>
}

/** Muse mis en avant tant qu'il n'est pas relié, dans « Mes outils » et « Mon équipe ». « Coup de cœur » : c'est notre avis, pas un classement de ventes. */
export default function VedetteMuse({ action, onClick }: { action: string; onClick: () => void }) {
  const t = useT()
  return (
    <div className="wb-vm @container">
      <span className="wb-vm-tour" aria-hidden />
      <button type="button" onClick={onClick} className="wb-vm-carte block w-full px-3.5 py-3.5 text-left">
        <span className={`wb-vm-badge inline-flex rounded-full px-2.5 py-1 text-[12.5px] leading-none ${corpsFort}`}>{t('Notre coup de cœur')}</span>
        <span className="mt-2.5 flex flex-wrap items-center gap-3 @md:flex-nowrap">
          <MuseEtMeta />
          <span className="min-w-0 flex-1">
            <span className={`block text-[16.5px] leading-tight ${corpsFort}`}>{t('Muse, l’IA de Meta')}</span>
            <span className={`mt-1 block text-[13.5px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>{t('Demandez « J’ai quoi demain ? » en vocal, la réponse arrive dans WhatsApp.').replace(/« /g, '«\u00a0').replace(/ ([»?])/g, '\u00a0$1')}</span>
          </span>
          <span className={`flex h-11 w-full shrink-0 items-center justify-center rounded-[var(--v2-radius-bouton)] px-3.5 text-[14.5px] @md:h-9 @md:w-auto ${corpsFort} text-[color:var(--v2-color-sur-accent)]`} style={{ background: 'var(--v2-color-accent)' }}>{action}</span>
        </span>
      </button>
    </div>
  )
}
