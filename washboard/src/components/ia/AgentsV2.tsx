'use client'

import { useState } from 'react'
import Link from 'next/link'
import { CalendarDays, CalendarPlus, ChartColumn, Check, Copy, Megaphone, MessageCircle, Store, Tag, type LucideIcon } from 'lucide-react'
import { BOUTON, Feuille, PRESSION, corps, corpsFort } from '@/components/dashboard/FeuilleV2'
import { CarteListe, Chevron } from '@/components/dashboard/ListeV2'
import type { ReglagesListeProps } from '@/components/dashboard/ListeReglagesV2'
import { useT } from '@/components/i18n/I18nProvider'
import { AGENTS_IA, texteAgent, type AgentIA } from '@/lib/ia/agents'
import { FOND_SERVICE, NOM_SERVICE, SERVICES_IA, type ServiceIA } from '@/lib/ia/services'
import CadreAssistants from './CadreAssistants'

// « Agents IA » : un rôle tout prêt par ligne. Un toucher copie le texte de l'agent et ouvre l'assistant relié, où il reste à le coller.

const ICONE: Record<string, LucideIcon> = { secretaire: CalendarDays, planning: CalendarPlus, page: Store, chiffres: ChartColumn, prix: Tag, reponses: MessageCircle, publications: Megaphone }
const NOUVELLE_CONVERSATION: Partial<Record<ServiceIA, string>> = { claude: 'https://claude.ai/new', chatgpt: 'https://chatgpt.com/' }
const ASSISTANTS = '/dashboard/parametres/assistants'

export default function AgentsV2({ relies, liste }: { relies: ServiceIA[]; liste: ReglagesListeProps }) {
  const t = useT()
  const [agent, setAgent] = useState<AgentIA | null>(null)
  const [copie, setCopie] = useState<'ok' | 'echec' | null>(null)
  const services = SERVICES_IA.filter(s => relies.includes(s))

  function choisir(a: AgentIA) { setAgent(a); setCopie(null) }
  // Sans `await` avant l'ouverture : l'iPhone bloquerait la nouvelle page.
  function copier(a: AgentIA) {
    if (!navigator.clipboard) { setCopie('echec'); return }
    navigator.clipboard.writeText(texteAgent(a, t)).then(() => setCopie('ok'), () => setCopie('echec'))
  }

  return (
    <CadreAssistants titre={t('Agents IA')} sousTitre={t('Choisissez un agent, il se met au travail sur votre compte')} parent={{ href: ASSISTANTS, label: t('Mes assistants') }} liste={liste}>
      <CarteListe>
        {AGENTS_IA.map(a => {
          const Icone = ICONE[a.id]
          return (
            <button key={a.id} type="button" onClick={() => choisir(a)} className="flex min-h-[68px] w-full items-center gap-3.5 py-3 text-left">
              <Icone size={21} strokeWidth={1.8} aria-hidden className="shrink-0" style={{ color: 'var(--v2-color-accent)' }} />
              <span className="min-w-0 flex-1">
                <span className={`block text-[16px] ${corpsFort}`}>{t(a.nom)}</span>
                <span className={`mt-0.5 block text-[13.5px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>{t(a.quoi)}</span>
              </span>
              <Chevron />
            </button>
          )
        })}
      </CarteListe>

      {agent && (
        <Feuille
          titre={t(agent.nom)}
          sousTitre={t(agent.quoi)}
          onClose={() => setAgent(null)}
          pied={services.length > 0 ? (
            <div className="flex w-full flex-col gap-2">
              {services.map((s, i) => (
                <a key={s} href={NOUVELLE_CONVERSATION[s]} target="_blank" rel="noopener noreferrer" onClick={() => copier(agent)}
                  className={`${BOUTON} w-full ${i ? 'border border-[color:var(--v2-filet-fort)]' : FOND_SERVICE[s] ? 'text-white' : 'text-[color:var(--v2-color-sur-accent)]'}`} style={i ? PRESSION : { ...PRESSION, background: FOND_SERVICE[s] ?? 'var(--v2-color-accent)' }}>
                  {t('Copier et ouvrir {nom}', { nom: NOM_SERVICE[s] })}
                </a>
              ))}
            </div>
          ) : (
            <Link href={ASSISTANTS} className={`${BOUTON} w-full text-[color:var(--v2-color-sur-accent)]`} style={{ ...PRESSION, background: 'var(--v2-color-accent)' }}>{t('Connecter un assistant')}</Link>
          )}
        >
          <div className="space-y-3.5">
            <p className={`text-[15px] leading-snug ${corps}`}>
              {services.length > 0
                ? t('Touchez le bouton, puis collez le texte dans la conversation et envoyez-le. L’agent commence tout de suite.')
                : t('Pour travailler sur votre compte, l’agent a besoin de Claude ou de ChatGPT. Connectez-en un, puis revenez ici.')}
            </p>
            <div className="rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] p-3.5">
              <p className={`whitespace-pre-line text-[13.5px] leading-relaxed ${corps} text-[color:var(--v2-color-gris)]`}>{texteAgent(agent, t)}</p>
            </div>
            <button type="button" onClick={() => copier(agent)} className={`flex min-h-11 items-center gap-1.5 text-[14px] ${corpsFort}`} style={{ color: 'var(--v2-color-accent)' }}>
              {copie === 'ok' ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}<span role="status">{copie === 'ok' ? t('Copié') : t('Copier le texte')}</span>
            </button>
            {copie === 'echec' && <p role="alert" className="text-[13px]" style={{ color: 'var(--v2-color-rouge)' }}>{t('Copie impossible : maintenez le doigt sur le texte pour le copier.')}</p>}
          </div>
        </Feuille>
      )}
    </CadreAssistants>
  )
}
