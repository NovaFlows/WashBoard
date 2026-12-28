'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Bot } from 'lucide-react'
import { corps, corpsFort } from '@/components/dashboard/FeuilleV2'
import { CarteListe, Chevron, TitreSection } from '@/components/dashboard/ListeV2'
import type { ReglagesListeProps } from '@/components/dashboard/ListeReglagesV2'
import { useT } from '@/components/i18n/I18nProvider'
import { useEcranRail } from '@/hooks/useEcranRail'
import type { ConnexionIA, ServiceIA } from '@/lib/ia/services'
import CadreAssistants from './CadreAssistants'
import ConnexionsAssistants from './ConnexionsAssistants'
import Personnage from './Personnage'

// « Mes assistants » : relier Claude ou ChatGPT. Avec « Mon équipe » sur ordinateur, tout est dans l'onglet du menu de gauche : cet écran n'y
// est plus proposé, mais son adresse reste valable (aide, Wash-E).
const EXEMPLES = ['J’ai quoi demain ?', 'Décale le rendez-vous de Thomas à 15 h.', 'Bloque samedi après-midi.', 'Comment améliorer ma page de réservation ?']


export default function AssistantsV2({ adresse, equipe = false, connexions, liste }: { adresse: string; equipe?: boolean; connexions: ConnexionIA[]; liste: ReglagesListeProps }) {
  const t = useT()
  const ongletEquipe = useEcranRail() && equipe
  const [ouvert, setOuvert] = useState<ServiceIA | null>(null)

  return (
    <CadreAssistants titre={t('Mes assistants')} sousTitre={t('Gérez WashBoard en parlant à votre assistant')} liste={liste} seul={equipe} parent={ongletEquipe ? { href: '/dashboard/parametres/assistants/agents', label: t('Mon équipe') } : undefined}>
      <div><ConnexionsAssistants adresse={adresse} connexions={connexions} ouvert={ouvert} onOuvrir={setOuvert} /></div>

      <div>
        <TitreSection>{t('Ce que vous pourrez lui dire')}</TitreSection>
        <CarteListe>
          {EXEMPLES.map(e => <p key={e} className={`py-3 text-[15px] ${corps}`}>« {t(e)} »</p>)}
        </CarteListe>
      </div>

      <Link href="/dashboard/parametres/assistants/agents" className="flex min-h-[68px] items-center gap-3.5 rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)] px-4 py-3 transition-colors duration-100 active:bg-[color:var(--v2-filet)]">
        {equipe
          ? <span aria-hidden className="flex shrink-0 -space-x-3">{['secretaire', 'planning', 'page'].map(id => <Personnage key={id} id={id} cadrage="tete" className="h-11 w-11 rounded-full ring-2 ring-[color:var(--v2-color-surface)]" />)}</span>
          : <Bot size={24} strokeWidth={1.8} aria-hidden className="shrink-0" style={{ color: 'var(--v2-color-accent)' }} />}
        <span className="min-w-0 flex-1">
          <span className={`block text-[16px] ${corpsFort}`}>{equipe ? t('Mon équipe') : t('Agents IA')}</span>
          <span className={`mt-0.5 block text-[13.5px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>{equipe ? t('Huit collègues prêts à vous aider') : t('Un secrétaire, un conseiller prix… prêts à l’emploi')}</span>
        </span>
        <Chevron />
      </Link>
    </CadreAssistants>
  )
}
