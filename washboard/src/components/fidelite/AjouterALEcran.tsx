'use client'

import { useEffect, useState } from 'react'
import { useT } from '@/components/i18n/I18nProvider'

type EvenementInstallation = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }

/** « Ajouter ma carte à l'écran d'accueil » : une icône qui ouvre directement la carte, sans iPhone obligatoire.
 *  - Android (Chrome) : un vrai bouton, le navigateur pose l'icône ;
 *  - iPhone (Safari) : pas de bouton possible, on explique le geste ;
 *  - déjà installée, ou navigateur qui ne sait pas faire : rien ne s'affiche. */
export default function AjouterALEcran() {
  const t = useT()
  const [evt, setEvt] = useState<EvenementInstallation | null>(null)
  const [mode, setMode] = useState<'rien' | 'ios' | 'android'>('rien')
  const [fait, setFait] = useState(false)

  useEffect(() => {
    const installee = window.matchMedia('(display-mode: standalone)').matches
      || (navigator as Navigator & { standalone?: boolean }).standalone === true
    if (installee) return
    const ua = navigator.userAgent
    const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)
    if (ios) { setMode('ios'); return }
    if (/Android/.test(ua)) setMode('android')
    const surEvenement = (e: Event) => { e.preventDefault(); setEvt(e as EvenementInstallation) }
    const surInstallee = () => { setFait(true); setEvt(null) }
    window.addEventListener('beforeinstallprompt', surEvenement)
    window.addEventListener('appinstalled', surInstallee)
    return () => {
      window.removeEventListener('beforeinstallprompt', surEvenement)
      window.removeEventListener('appinstalled', surInstallee)
    }
  }, [])

  if (fait) {
    return <p className="mt-5 text-[14px] font-semibold text-emerald-700 dark:text-emerald-400">{t('Carte ajoutée à votre écran d’accueil.')}</p>
  }
  if (mode === 'rien') return null

  const carte = 'mt-5 rounded-2xl border border-[#E4E2DD] bg-white p-4 dark:border-[#2A2A30] dark:bg-[#17171B]'
  if (mode === 'ios') {
    return (
      <div className={carte}>
        <p className="text-[15px] font-semibold">{t('Gardez votre carte sous la main')}</p>
        <p className="mt-1 text-[13.5px] leading-snug text-[#6B6B76] dark:text-[#9A9AA4]">
          {t('Dans Safari, touchez le bouton Partager, puis « Sur l’écran d’accueil ». Une icône ouvrira directement votre carte.')}
        </p>
      </div>
    )
  }
  return (
    <div className={carte}>
      <p className="text-[15px] font-semibold">{t('Gardez votre carte sous la main')}</p>
      {evt ? (
        <>
          <p className="mt-1 text-[13.5px] leading-snug text-[#6B6B76] dark:text-[#9A9AA4]">{t('Une icône sur votre écran d’accueil ouvrira directement votre carte.')}</p>
          <button
            type="button"
            onClick={async () => { await evt.prompt(); const r = await evt.userChoice; if (r.outcome === 'accepted') setFait(true); setEvt(null) }}
            className="mt-3 flex min-h-12 w-full items-center justify-center rounded-2xl bg-[#16161A] px-4 text-[15px] font-semibold text-white active:scale-[.98] dark:bg-white dark:text-[#16161A]"
          >
            {t('Ajouter à mon écran d’accueil')}
          </button>
        </>
      ) : (
        <p className="mt-1 text-[13.5px] leading-snug text-[#6B6B76] dark:text-[#9A9AA4]">
          {t('Ouvrez le menu de votre navigateur (⋮), puis « Ajouter à l’écran d’accueil ». Une icône ouvrira directement votre carte.')}
        </p>
      )}
    </div>
  )
}
