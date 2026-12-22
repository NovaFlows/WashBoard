'use client'

import { useEffect, useState } from 'react'
import { useT } from '@/components/i18n/I18nProvider'
import { corps, corpsFort } from '@/components/dashboard/FeuilleV2'
import { RobotWashE, WashEStyles } from './RobotWashE'

// La présentation de Wash-E, montrée UNE fois à chaque personne (maquette validée par Alexandre, 2026-12-22) : Wash-E arrive du bord droit de l'écran, salue, et dit
// trois choses, une bulle à la fois. « Passer » coupe court. Rien ne s'enregistre ici : c'est `WashE` qui retient qu'elle a été vue.

const ETAPES = [
  ['Salut ! Moi c’est Wash-E.', 'Je suis là pour répondre à tes questions sur l’appli.'],
  ['Où est un réglage ? Comment marche une offre ?', 'Demande-moi, je te réponds tout de suite.'],
  ['Si je ne sais pas, je passe ta question à l’équipe.', 'N’hésite pas, je suis là pour toi.'],
] as const

function Mots({ texte, debut }: { texte: string; debut: number }) {
  const mots = texte.split(' ')
  return (
    <>
      {mots.map((mot, i) => (
        <span key={i} className="we-mot" style={{ animationDelay: `${(debut + i * 0.07).toFixed(2)}s` }}>
          {mot}{i < mots.length - 1 ? ' ' : ''}
        </span>
      ))}
    </>
  )
}

export default function WashEIntro({ bureau, onFin }: { bureau: boolean; onFin: () => void }) {
  const t = useT()
  const [etape, setEtape] = useState(0)

  useEffect(() => {
    const surTouche = (e: KeyboardEvent) => { if (e.key === 'Escape') onFin() }
    window.addEventListener('keydown', surTouche)
    return () => window.removeEventListener('keydown', surTouche)
  }, [onFin])

  const [titre, suite] = ETAPES[etape]
  const dernier = etape === ETAPES.length - 1
  const premier = etape === 0
  const delai = premier ? 1.35 : 0.2

  return (
    <div className="fixed inset-0 z-[65]" role="dialog" aria-modal="true" aria-label={t('Je te présente Wash-E')}>
      <WashEStyles />
      <div className="absolute inset-0" style={{ background: 'rgba(22,22,26,0.45)' }} onClick={onFin} />

      <div
        className={`${bureau ? 'we-entree' : 'we-entree-mobile'} absolute`}
        style={bureau ? { right: 56, bottom: 20 } : { right: 16, bottom: 'calc(34px + env(safe-area-inset-bottom, 0px))' }}
      >
        <div className="we-flotte"><RobotWashE size={bureau ? 250 : 150} label={t('Wash-E, le robot de WashBoard')} anime /></div>
      </div>

      <div
        key={etape}
        className={`${premier ? 'we-pop-1' : 'we-pop'} absolute box-border rounded-[22px] bg-[color:var(--v2-color-surface)] px-[22px] pb-4 pt-5 shadow-[0_14px_40px_rgba(22,22,26,0.3)]`}
        style={bureau
          ? { right: 330, bottom: 208, width: 390 }
          : { left: 14, right: 14, bottom: 'calc(208px + env(safe-area-inset-bottom, 0px))' }}
      >
        <span
          aria-hidden
          className="absolute h-[18px] w-[18px] rotate-45 rounded-[3px] bg-[color:var(--v2-color-surface)]"
          style={bureau ? { right: -9, bottom: 44 } : { right: 62, bottom: -9 }}
        />
        <p className={`relative text-[16px] leading-[1.4] text-[color:var(--v2-color-encre)] ${corpsFort} ${bureau ? 'sm:text-[18px]' : ''}`}>
          <Mots texte={t(titre)} debut={delai} />
        </p>
        <p className={`relative mt-1.5 text-[14px] leading-[1.45] text-[color:var(--v2-color-gris)] ${corps}`}>
          <Mots texte={t(suite)} debut={delai + 0.6} />
        </p>
        <div className="relative mt-3.5 flex items-center gap-3">
          <div className="flex flex-1 gap-1.5" aria-hidden>
            {ETAPES.map((_, i) => (
              <span key={i} className="h-2 w-2 rounded-full" style={{ background: i === etape ? 'var(--v2-color-accent)' : 'var(--v2-filet-fort)' }} />
            ))}
          </div>
          <button type="button" onClick={onFin} className={`min-h-11 px-2 text-[13px] text-[color:var(--v2-color-gris)] ${corps}`}>
            {t('Passer')}
          </button>
          <button
            type="button"
            onClick={() => (dernier ? onFin() : setEtape(etape + 1))}
            className={`min-h-11 rounded-full px-[22px] text-[15px] text-[color:var(--v2-color-sur-accent)] ${corpsFort}`}
            style={{ background: 'var(--v2-color-accent)' }}
          >
            {dernier ? t('C’est parti') : t('Suivant')}
          </button>
        </div>
      </div>
    </div>
  )
}
