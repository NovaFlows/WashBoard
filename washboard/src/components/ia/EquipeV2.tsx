'use client'

import { useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { motion, useReducedMotion } from 'framer-motion'
import { Rocket } from 'lucide-react'
import { PRESSION, corps, corpsFort, titre } from '@/components/dashboard/FeuilleV2'
import { Chevron, TitreSection } from '@/components/dashboard/ListeV2'
import { useT } from '@/components/i18n/I18nProvider'
import { useDiscussions } from '@/hooks/useDiscussions'
import { useEcranRail } from '@/hooks/useEcranRail'
import { FICHES, GROUPE, type Membre } from '@/lib/ia/equipe'
import type { Fils } from '@/lib/ia/fil'
import { SERVICES_IA, museOuvert, servicesProposes, terrainOuvert, type ConnexionIA, type ServiceIA } from '@/lib/ia/services'
import type { UsageEquipe } from '@/lib/ia/usage'
import CadreAssistants from './CadreAssistants'
import ConnexionsAssistants from './ConnexionsAssistants'
import DiscussionEquipe from './DiscussionEquipe'
import JaugeEquipe from './JaugeEquipe'
import Personnage from './Personnage'
import TetesGroupe from './TetesGroupe'

// « Mon équipe » : les collègues IA en personnages. Le laveur en touche un et lui parle ici même (DiscussionEquipe.tsx), sans rien connecter.
// Claude et ChatGPT se relient ici aussi : à droite de l'équipe sur ordinateur, tout en bas sur téléphone.
// On y vient par le menu de gauche (ordinateur) ou par la carte de l'accueil (téléphone), jamais par « Plus » (Alexandre, 2026-12-28).

/** `?qui=` : la conversation ouverte (visage touché sur l'accueil, ou ici). Dans l'adresse, pour que « Précédent » ramène à l'équipe. */
export default function EquipeV2({ equipe, adresse, connexions, slug, usage, lancement = false, discussions: initiales, micro }: { equipe: Membre[]; adresse: string; connexions: ConnexionIA[]; slug: string; usage: UsageEquipe; /** Limites doublées en ce moment (lib/ia/usage.ts). */ lancement?: boolean; discussions: Fils | null; /** La transcription est en service. */ micro: boolean }) {
  const t = useT()
  const router = useRouter()
  const immobile = useReducedMotion()
  const onglet = useEcranRail()
  const qui = useSearchParams().get('qui')
  const discussions = useDiscussions(slug, usage, initiales)
  const [aRelier, setARelier] = useState<ServiceIA | null>(null)
  const [renommes, setRenommes] = useState<Record<string, string>>({})
  const services = SERVICES_IA.filter(s => connexions.some(c => c.service === s))
  const membres = equipe.map(m => ({ ...m, prenom: renommes[m.id] ?? m.prenom }))
  const membre = qui === GROUPE ? { id: GROUPE, prenom: t('Toute l’équipe'), ilYaMin: null } : membres.find(m => m.id === qui)

  function etatDe(m: Membre): string {
    if (discussions.ecrit[m.id]) return t('écrit…')
    const min = m.ilYaMin
    if (min === null) return t('Disponible')
    if (min < 60) return t('A travaillé il y a {n} min', { n: min })
    const h = Math.round(min / 60)
    return h < 48 ? t('A travaillé il y a {n} h', { n: h }) : t('A travaillé il y a {n} j', { n: Math.round(h / 24) })
  }
  // `history` plutôt que `router` : la page du serveur n'a rien à relire, la conversation s'ouvre tout de suite.
  function ouvrir(id: string) { window.history[membre ? 'replaceState' : 'pushState'](null, '', `?qui=${id}`) }
  function fermer() { window.history.replaceState(null, '', window.location.pathname) }
  async function renommer(id: string, prenom: string): Promise<string | null> {
    try {
      const r = await fetch('/api/ia/equipe', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ agent: id, prenom }) })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) return j.error ?? 'Une erreur est survenue. Réessayez.'
      setRenommes(x => ({ ...x, [id]: j.prenom }))
      router.refresh()
      return null
    } catch { return 'Pas de connexion. Réessayez.' }
  }

  if (membre) {
    return <DiscussionEquipe key={membre.id} membres={membres} membre={membre} bureau={onglet} services={services} discussions={discussions} micro={micro} onChoisir={ouvrir} onFermer={fermer} onRenommer={renommer} />
  }

  return (
    <CadreAssistants titre={t('Mon équipe')} sousTitre={t('Touchez un collègue pour lui parler')} parent={onglet ? undefined : { href: '/dashboard', label: t('Aujourd’hui') }}>
      <div className="space-y-3.5">
        {lancement && (
          <div className="flex max-w-[560px] items-center gap-3 rounded-[var(--v2-radius-surface)] px-4 py-3 text-[color:var(--v2-color-sur-accent)]" style={{ background: 'var(--v2-color-accent)' }}>
            <Rocket size={22} strokeWidth={1.9} aria-hidden className="shrink-0" />
            <p className="min-w-0">
              <span className={`block text-[16px] leading-tight ${titre}`}>{t('Lancement des IA')}</span>
              <span className={`mt-1 block text-[14px] leading-snug ${corps}`}>{t('Vos limites sont doublées jusqu’au dimanche 3 janvier.')}</span>
            </p>
          </div>
        )}
        <JaugeEquipe usage={discussions.usage} />
      </div>
      <div className="flex flex-col gap-6 min-[1180px]:flex-row min-[1180px]:items-start">
        <div className="min-w-0 flex-1">
        <button type="button" onClick={() => ouvrir(GROUPE)} style={PRESSION}
          className="mb-3 flex w-full items-center gap-4 rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)] p-3.5 text-left transition-transform active:scale-[.98]">
          <TetesGroupe className="h-[68px] w-[68px] shrink-0" />
          <span className="min-w-0 flex-1">
            <span className={`block text-[18px] leading-tight ${titre}`}>{t('Toute l’équipe')}</span>
            <span className={`mt-1 block text-[14px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>{discussions.ecrit[GROUPE] ? t('écrit…') : t('Écrivez ici, la bonne personne vous répond.')}</span>
          </span>
          <Chevron />
        </button>
        <ul className={`grid gap-3 ${onglet ? 'grid-cols-4' : 'grid-cols-2'}`}>
          {membres.map((m, i) => (
            <motion.li key={m.id} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={immobile ? { duration: 0 } : { duration: 0.32, delay: i * 0.05, ease: [0.22, 1, 0.36, 1] }}>
              <button type="button" onClick={() => ouvrir(m.id)} style={PRESSION}
                className="flex h-full w-full flex-col overflow-hidden rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)] text-left transition-transform active:scale-[.98]">
                <Personnage id={m.id} className="aspect-[1.08] w-full" />
                <span className="flex min-w-0 flex-1 flex-col p-3">
                  <span className={`block truncate text-[18px] leading-tight ${titre}`}>{m.prenom}</span>
                  <span className={`mt-0.5 block text-[13.5px] leading-snug ${corpsFort}`}>{t(FICHES[m.id].metier)}</span>
                  <span className={`mt-auto flex items-center gap-1.5 pt-2 text-[12.5px] leading-tight ${corps} text-[color:var(--v2-color-gris)]`}>
                    <span aria-hidden className="h-[7px] w-[7px] shrink-0 rounded-full bg-[color:var(--v2-color-vert)]" />{etatDe(m)}
                  </span>
                </span>
              </button>
            </motion.li>
          ))}
        </ul>
        </div>
        <aside className="w-full shrink-0 min-[1180px]:w-[300px]">
          <TitreSection>{t(museOuvert(slug) ? 'WhatsApp, Claude et ChatGPT' : 'Claude et ChatGPT')}</TitreSection>
          <p className={`mb-2.5 px-0.5 text-[14px] leading-snug ${corps}`}>{t(museOuvert(slug) ? 'Gérez aussi WashBoard depuis WhatsApp, Claude ou ChatGPT.' : 'Vous pouvez aussi parler à votre équipe depuis Claude ou ChatGPT.')}</p>
          <ConnexionsAssistants proposes={servicesProposes(slug)} voitAdresses={terrainOuvert(slug)} adresse={adresse} connexions={connexions} ouvert={aRelier} onOuvrir={setARelier} />
        </aside>
      </div>
    </CadreAssistants>
  )
}
