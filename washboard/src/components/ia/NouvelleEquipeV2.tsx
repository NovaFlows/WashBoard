'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { X } from 'lucide-react'
import { PRESSION, corps, corpsFort, titre } from '@/components/dashboard/FeuilleV2'
import { useT } from '@/components/i18n/I18nProvider'
import { useBloquerDefilement } from '@/hooks/useFeuilleTactile'
import { useFicheNouveaute } from '@/hooks/useFicheNouveaute'
import { CLE_ANNONCE_EQUIPE, PRESENTATION, URL_EQUIPE } from '@/lib/ia/annonce'
import Personnage from './Personnage'

// La présentation de « Mon équipe », plein écran, UNE fois par appareil (Alexandre, 2026-12-28 : « un truc qui a de la gueule »). Les 8 collègues arrivent
// un par un sur une scène sombre, puis chacun à son tour montre une question qu'on peut lui poser. Aucun chiffre inventé : le laveur le prendrait pour le sien.

const TOUR_MS = 2600

function Scene({ onFermer, onVoir }: { onFermer: () => void; onVoir: () => void }) {
  const t = useT()
  const immobile = useReducedMotion()
  const [tour, setTour] = useState(-1)
  const cadre = useRef<HTMLDivElement>(null)
  useBloquerDefilement()
  useEffect(() => {
    const avant = document.activeElement as HTMLElement | null
    cadre.current?.focus()
    const touche = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { onFermer(); return }
      if (e.key !== 'Tab' || !cadre.current) return
      const b = [...cadre.current.querySelectorAll('button')], fin = e.shiftKey ? b[0] : b[b.length - 1]
      if (document.activeElement === fin || document.activeElement === cadre.current) { e.preventDefault(); (e.shiftKey ? b[b.length - 1] : b[0])?.focus() }
    }
    window.addEventListener('keydown', touche)
    return () => { window.removeEventListener('keydown', touche); avant?.focus?.() }
  }, [onFermer])
  useEffect(() => {
    if (immobile) return
    const id = setTimeout(() => setTour(x => (x + 1) % PRESENTATION.length), tour < 0 ? 1500 : TOUR_MS)
    return () => clearTimeout(id)
  }, [tour, immobile])
  const actif = PRESENTATION[immobile ? 0 : tour]
  const entree = (delay: number) => ({ initial: immobile ? false as const : { opacity: 0, y: 18 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.5, delay, ease: [0.22, 1, 0.36, 1] as const } })

  return (
    <motion.div ref={cadre} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="annonce-equipe" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: immobile ? 0 : 0.3 }}
      className="fixed inset-0 z-[70] overflow-y-auto overscroll-contain bg-[#0E1016] text-white outline-none [font-family:var(--font-archivo)]">
      <div className="mx-auto flex min-h-full w-full max-w-[900px] flex-col justify-center gap-6 px-4 sm:gap-8 sm:px-8" style={{ paddingTop: 'calc(44px + env(safe-area-inset-top, 0px))', paddingBottom: 'calc(20px + env(safe-area-inset-bottom, 0px))' }}>
        <ul aria-hidden className="mx-auto grid w-full max-w-[max(232px,calc((100dvh-500px)*1.7))] grid-cols-4 gap-2 sm:max-w-[max(400px,calc((100dvh-490px)*2.1))] sm:gap-3">
          {PRESENTATION.map((m, i) => {
            const enScene = actif?.id === m.id
            return (
              <motion.li key={m.id} className="relative" style={{ zIndex: enScene ? 2 : 1 }} initial={immobile ? false : { opacity: 0, y: 70, scale: 0.6, rotate: i % 2 ? 9 : -9 }} animate={{ opacity: 1, y: 0, scale: 1, rotate: 0 }}
                transition={{ type: 'spring', stiffness: 260, damping: 17, delay: 0.15 + i * 0.1 }}>
                <motion.div animate={{ scale: enScene ? 1.12 : 1, opacity: actif && !enScene ? 0.5 : 1 }} transition={{ type: 'spring', stiffness: 300, damping: 24 }}
                  className="overflow-hidden rounded-[16px] sm:rounded-[22px]" style={{ boxShadow: enScene ? '0 0 0 3px #fff, 0 18px 50px rgba(0,0,0,.55)' : 'none' }}>
                  <Personnage key={enScene ? 'parle' : 'calme'} id={m.id} parle={enScene} className="block aspect-[.86] w-full sm:aspect-[1.1]" />
                </motion.div>
              </motion.li>
            )
          })}
        </ul>
        <div aria-hidden className="relative h-[84px]">
          <AnimatePresence>
            {actif && (
              <motion.div key={actif.id} initial={immobile ? false : { opacity: 0, y: 14, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.28 }} className="absolute inset-x-0 top-0 flex flex-col items-center gap-2">
                <span className={`max-w-full rounded-[18px] bg-white px-4 py-2.5 text-center text-[16px] leading-snug text-[#0E1016] ${corpsFort}`}>{t(actif.question)}</span>
                <span className={`text-[14.5px] text-white/75 ${corps}`}><span className={`text-white ${corpsFort}`}>{actif.prenom}</span> · {t(actif.metier)}</span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <motion.div {...entree(0.95)} className="text-center">
          <h2 id="annonce-equipe" className={`text-balance text-[38px] leading-[1.02] sm:text-[60px] ${titre}`}>{t('Votre équipe est arrivée')}</h2>
          <p className={`mx-auto mt-3 max-w-[540px] text-pretty text-[16px] leading-[1.45] text-white/80 sm:text-[18px] ${corps}`}>{t('8 collègues IA, directement dans WashBoard. Écrivez-leur ou parlez au micro : ils répondent avec votre agenda et vos chiffres. C’est compris dans votre offre.')}</p>
        </motion.div>
        <motion.div {...entree(1.15)} className="mx-auto flex w-full max-w-[380px] flex-col gap-1">
          <button type="button" onClick={onVoir} style={PRESSION} className={`min-h-[54px] w-full rounded-[27px] bg-white px-6 text-[17px] text-[#0E1016] transition-transform active:scale-[.97] ${corpsFort}`}>{t('Rencontrer mon équipe')}</button>
          <button type="button" onClick={onFermer} className={`min-h-11 w-full text-[15px] text-white/75 ${corps}`}>{t('Plus tard')}</button>
        </motion.div>
      </div>
      <button type="button" onClick={onFermer} aria-label={t('Fermer')} className="fixed right-3 flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white" style={{ top: 'calc(10px + env(safe-area-inset-top, 0px))' }}><X size={20} aria-hidden /></button>
    </motion.div>
  )
}

export default function NouvelleEquipeV2({ slug, masquer = false }: { slug: string; masquer?: boolean }) {
  const router = useRouter()
  const [ouverte, fermer] = useFicheNouveaute(CLE_ANNONCE_EQUIPE, !masquer, slug)
  return <AnimatePresence>{ouverte && <Scene onFermer={fermer} onVoir={() => { fermer(); router.push(URL_EQUIPE) }} />}</AnimatePresence>
}
