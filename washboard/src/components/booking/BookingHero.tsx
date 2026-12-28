'use client'

import Image from 'next/image'
import { ThemeToggle } from '@/components/ui/ThemeToggle'
import { useT } from '@/components/i18n/I18nProvider'

export default function BookingHero({ name, message, accent, logoUrl, personalized, background, texteSombre = false, whatsappHref, reviews }: {
  name: string
  message?: string | null
  accent: string
  logoUrl?: string | null
  personalized: boolean
  background?: React.CSSProperties | null
  /** Fond clair (couleurs du site du laveur, un jaune par exemple) : textes et pastilles en sombre plutôt qu'en blanc. */
  texteSombre?: boolean
  whatsappHref?: string | null
  reviews?: React.ReactNode
}) {
  const t = useT()
  const c = texteSombre
    ? { texte: 'text-[#111111]', doux: 'text-[#111111]/80', pastille: 'bg-black/10', initiales: 'bg-black/10', bouton: '[&_button]:bg-black/10 [&_button]:text-[#111111]', point: 'bg-[#111111]' }
    : { texte: 'text-white', doux: 'text-white/90', pastille: 'bg-white/15', initiales: 'bg-white/20', bouton: '[&_button]:bg-white/15 [&_button]:text-white', point: 'bg-white' }
  return <header className={`wb-booking-hero ${c.texte}`} style={{ backgroundColor: accent, ...background }}>
    <div className="max-w-lg mx-auto px-6 pt-4 pb-12">
      <div className="flex items-center justify-between mb-4">
        {/* Logo du laveur : 60px de haut (demande d'Alexandre, 2026-10-04), ENTIER — sa largeur
            suit sa forme, jusqu'à 180px. Il était rogné dans un rond : un logo large perdait
            ses côtés (2026-11-04). `width`/`height` ne fixent que la résolution demandée à
            l'optimiseur : 256px, 384px sur écran dense, qualité 90 (voir next.config.ts). Le
            logo WashBoard (offre gratuite) n'est pas concerné : ce n'est pas le logo d'un laveur.
            `loading="eager"` : il est en haut de l'écran dès l'arrivée, le chargement différé par
            défaut de `next/image` le faisait apparaître en retard. */}
        {personalized ? logoUrl ? <Image src={logoUrl} alt={name} width={180} height={60} quality={90} loading="eager" className="h-[60px] w-auto max-w-[180px] object-contain" />
          : <span className={`w-[60px] h-[60px] rounded-full ${c.initiales} flex items-center justify-center text-sm font-bold`}>{name.split(/\s+/).slice(0, 2).map(n => n[0]).join('').toUpperCase()}</span>
          : <span className="text-sm font-bold flex items-center gap-2"><Image src="/LogoWashBoard.png" alt="" width={36} height={36} />{t('WashBoard')}</span>}
        <div className="flex items-center gap-2">
          {whatsappHref && <a href={whatsappHref} aria-label={t('Contacter le laveur sur WhatsApp')} target="_blank" rel="noopener noreferrer" className={`w-11 h-11 rounded-full ${c.pastille} flex items-center justify-center`}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z" /></svg>
          </a>}
          <div className={`[&_button]:rounded-full [&_button]:w-11 [&_button]:h-11 [&_button]:border-0 ${c.bouton}`}><ThemeToggle /></div>
        </div>
      </div>
      <h1 className="text-[26px] leading-tight font-bold tracking-[-.04em]">{name}</h1>
      <p className={`mt-1.5 text-sm leading-snug ${c.doux} max-w-sm`}>{message || t('Lavage à domicile. Trois questions et c’est réservé.')}</p>
      <div className="mt-6 mb-6">
        <p className={`text-xs font-semibold ${c.doux} mb-1`}>{t('Votre prochain lavage')}</p>
        <p className="text-[clamp(2rem,9vw,3rem)] leading-none font-bold tracking-[-.045em]">{t('À votre domicile.')}</p>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-semibold">
        {reviews}
        <span className="flex items-center gap-2"><span aria-hidden="true" className={`w-1.5 h-1.5 rounded-full ${c.point}`} />{t('Paiement sur place')}</span>
      </div>
    </div>
  </header>
}
