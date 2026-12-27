'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Bot, Check, Copy } from 'lucide-react'
import { BOUTON, Feuille, PRESSION, corps, corpsFort } from '@/components/dashboard/FeuilleV2'
import { CarteListe, Chevron, TitreSection } from '@/components/dashboard/ListeV2'
import type { ReglagesListeProps } from '@/components/dashboard/ListeReglagesV2'
import { useT } from '@/components/i18n/I18nProvider'
import { FOND_SERVICE, NOM_SERVICE, SERVICES_IA, type ConnexionIA, type ServiceIA } from '@/lib/ia/services'
import CadreAssistants from './CadreAssistants'
import Personnage from './Personnage'

// « Mes assistants » : trois boutons, un par assistant. Aucun des trois ne permet d'ouvrir son écran d'ajout déjà rempli : on copie donc
// l'adresse de WashBoard, on ouvre le service, et l'autorisation se fait ensuite chez nous (/connecter-ia).
// Étapes de Claude et de ChatGPT relevées sur le vrai parcours d'Alexandre, depuis son iPhone (2026-12-26). Celles de Gemini restent à vérifier.

const OUVRIR: Record<ServiceIA, string> = {
  claude: 'https://claude.ai/customize/connectors',
  chatgpt: 'https://chatgpt.com/plugins',
  gemini: 'https://gemini.google.com/app',
}
const ETAPES: Record<ServiceIA, string[]> = {
  claude: [
    'Touchez « Ouvrir Claude », puis « + Ajouter » et « Ajouter un connecteur personnalisé ».',
    'Collez l’adresse, puis touchez « Continuer ».',
    'Un écran un peu technique s’affiche. Tout est déjà rempli : ne changez rien, touchez seulement « Ajouter ».',
    'Touchez « Connecter ». Si votre téléphone dit que Claude veut utiliser washboard.fr, touchez « Continuer » : c’est normal.',
    'Connectez-vous à WashBoard avec votre e-mail et votre mot de passe habituels.',
    'Touchez « Autoriser ». Vous revenez dans Claude : c’est fini.',
  ],
  chatgpt: [
    'Restez dans votre navigateur (Safari, Chrome…) : la connexion ne se fait pas dans l’application ChatGPT. Si elle s’ouvre toute seule, tapez chatgpt.com/plugins dans le navigateur.',
    'Touchez « Ouvrir ChatGPT » : la page « Plugins » s’affiche. En haut, touchez « Ajouter », puis « Ajouter un serveur MCP personnalisé ».',
    'Dans « Nom », écrivez WashBoard. Dans « URL du serveur », collez l’adresse. Ne touchez pas au reste.',
    'Descendez, cochez « Je comprends et souhaite continuer », puis touchez « Créer en tant que plugin ». ChatGPT affiche cet avertissement pour tout ajout de ce type.',
    'Touchez « Connecter WashBoard ».',
    'Connectez-vous à WashBoard avec votre e-mail et votre mot de passe habituels.',
    'Touchez « Autoriser » : c’est fini. Ensuite, parlez à WashBoard directement dans l’application ChatGPT.',
  ],
  gemini: [
    'Dans Gemini, ouvrez les réglages, puis « Applications connectées ».',
    'Touchez « Ajouter une application personnalisée », puis collez l’adresse.',
    'WashBoard s’ouvre : touchez « Autoriser ».',
  ],
}
/** L'étape où l'assistant affiche son formulaire technique : on le montre, pour que le laveur le reconnaisse. */
const ETAPE_FORMULAIRE: Partial<Record<ServiceIA, number>> = { claude: 2, chatgpt: 3 }
const CONDITION: Record<ServiceIA, string> = {
  claude: 'Marche aussi avec un compte Claude gratuit.',
  chatgpt: 'Demande un abonnement ChatGPT payant. Selon l’abonnement, il peut seulement lire.',
  gemini: 'Pour l’instant, Google réserve cet ajout aux comptes des États-Unis, en anglais.',
}
const EXEMPLES = ['J’ai quoi demain ?', 'Décale le rendez-vous de Thomas à 15 h.', 'Bloque samedi après-midi.', 'Comment améliorer ma page de réservation ?']

const CADRE = 'mt-2.5 rounded-[14px] bg-[#1b1b1a] p-3.5 text-[12.5px] text-white'
const CHAMP = 'rounded-[8px] bg-white/15 px-2.5 py-1.5'
const A_TOUCHER = 'ring-2 ring-[#4ade80] ring-offset-2 ring-offset-[#1b1b1a]'

/** Dessin simplifié du formulaire de l'assistant, ce qu'il faut toucher entouré de vert. Décoratif : les étapes disent déjà tout. */
function ApercuFormulaire({ service, adresse }: { service: ServiceIA; adresse: string }) {
  const t = useT()
  if (service === 'chatgpt') return (
    <div aria-hidden className={CADRE}>
      <p className={corpsFort}>{t('Ajouter un serveur MCP personnalisé')}</p>
      <p className="mt-2.5 mb-1.5 text-white/70">{t('Nom')}</p>
      <div className={`${CHAMP} ${A_TOUCHER}`}>WashBoard</div>
      <p className="mt-3 mb-1.5 text-white/70">{t('URL du serveur')}</p>
      <div className={`${CHAMP} ${A_TOUCHER} break-all`}>{adresse}</div>
      <div className="mt-3 opacity-45">
        <p className="mb-1.5">{t('Authentification')}</p>
        <div className={CHAMP}>OAuth</div>
      </div>
      <div className="mt-3.5 flex items-center gap-2.5">
        <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] bg-white/25 ${A_TOUCHER}`}><Check size={12} strokeWidth={3} /></span>
        {t('Je comprends et souhaite continuer')}
      </div>
      <div className={`mt-3.5 rounded-full bg-white py-2 text-center text-black ${A_TOUCHER} ${corpsFort}`}>{t('Créer en tant que plugin')}</div>
    </div>
  )
  return (
    <div aria-hidden className={CADRE}>
      <p className={corpsFort}>{t('Ajouter un connecteur personnalisé')}</p>
      <div className="mt-2.5 space-y-1.5 opacity-45">
        {['WashBoard', 'OAuth', 'DCR'].map(v => <div key={v} className={CHAMP}>{v}</div>)}
      </div>
      <p className="mt-2 text-white/70">{t('Déjà rempli, ne changez rien')}</p>
      <div className={`mt-2.5 rounded-[8px] bg-white py-2 text-center text-black ${A_TOUCHER} ${corpsFort}`}>{t('Ajouter')}</div>
    </div>
  )
}

export default function AssistantsV2({ adresse, equipe = false, connexions, liste }: { adresse: string; equipe?: boolean; connexions: ConnexionIA[]; liste: ReglagesListeProps }) {
  const t = useT()
  const router = useRouter()
  const [ouvert, setOuvert] = useState<ServiceIA | null>(null)
  const [copie, setCopie] = useState<'ok' | 'echec' | null>(null)
  const [coupe, setCoupe] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const active = connexions.find(c => c.service === ouvert)

  function ouvrir(s: ServiceIA) { setOuvert(s); setCopie(null); setErreur(null) }
  async function copier() {
    try { await navigator.clipboard.writeText(adresse); setCopie('ok') } catch { setCopie('echec') }
  }
  async function deconnecter(id: string) {
    setCoupe(true)
    setErreur(null)
    const ok = await fetch(`/api/ia/connexions/${id}`, { method: 'DELETE' }).then(r => r.ok, () => false)
    setCoupe(false)
    if (!ok) { setErreur('La déconnexion a échoué. Réessayez.'); return }
    setOuvert(null)
    router.refresh()
  }

  return (
    <CadreAssistants titre={t('Mes assistants')} sousTitre={t('Gérez WashBoard en parlant à votre assistant')} liste={liste}>
      <CarteListe>
        {SERVICES_IA.map(s => {
          const reliee = connexions.some(c => c.service === s)
          return (
            <button key={s} type="button" onClick={() => ouvrir(s)} className="flex min-h-[60px] w-full items-center gap-3 py-2 text-left">
              <span className={`flex-1 text-[16px] ${corpsFort}`}>{NOM_SERVICE[s]}</span>
              {reliee
                ? <span className={`flex items-center gap-1.5 text-[13.5px] ${corpsFort} text-[color:var(--v2-color-vert)] dark:text-emerald-400`}><Check size={16} strokeWidth={2.4} aria-hidden />{t('Connecté')}</span>
                : <span className={`flex h-9 items-center rounded-[var(--v2-radius-bouton)] px-3.5 text-[14px] ${corpsFort} text-[color:var(--v2-color-sur-accent)]`} style={{ background: 'var(--v2-color-accent)' }}>{t('Connecter')}</span>}
            </button>
          )
        })}
      </CarteListe>

      <div>
        <TitreSection>{t('Ce que vous pourrez lui dire')}</TitreSection>
        <CarteListe>
          {EXEMPLES.map(e => <p key={e} className={`py-3 text-[15px] ${corps}`}>« {t(e)} »</p>)}
        </CarteListe>
        <p className={`mt-2.5 px-0.5 text-[13px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>
          {t('À l’écrit ou à la voix. Votre assistant ne voit que le prénom de vos clients. Quand il déplace ou annule un rendez-vous, le client n’est pas prévenu : pensez à l’appeler.')}
        </p>
      </div>

      <Link href="/dashboard/parametres/assistants/agents" className="flex min-h-[68px] items-center gap-3.5 rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)] px-4 py-3 transition-colors duration-100 active:bg-[color:var(--v2-filet)]">
        {equipe
          ? <span aria-hidden className="flex shrink-0 -space-x-3">{['secretaire', 'planning', 'page'].map(id => <Personnage key={id} id={id} cadrage="tete" className="h-11 w-11 rounded-full ring-2 ring-[color:var(--v2-color-surface)]" />)}</span>
          : <Bot size={24} strokeWidth={1.8} aria-hidden className="shrink-0" style={{ color: 'var(--v2-color-accent)' }} />}
        <span className="min-w-0 flex-1">
          <span className={`block text-[16px] ${corpsFort}`}>{equipe ? t('Mon équipe') : t('Agents IA')}</span>
          <span className={`mt-0.5 block text-[13.5px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>{equipe ? t('Sept collègues prêts à vous aider') : t('Un secrétaire, un conseiller prix… prêts à l’emploi')}</span>
        </span>
        <Chevron />
      </Link>

      {ouvert && (
        <Feuille
          titre={active ? t('{nom} est connecté', { nom: NOM_SERVICE[ouvert] }) : t('Connecter {nom}', { nom: NOM_SERVICE[ouvert] })}
          onClose={() => setOuvert(null)}
          pied={active
            ? <button type="button" disabled={coupe} onClick={() => deconnecter(active.id)} className={`${BOUTON} w-full border border-[color:var(--v2-filet-fort)]`} style={{ ...PRESSION, color: 'var(--v2-color-rouge)' }}>{coupe ? t('Déconnexion…') : t('Déconnecter')}</button>
            : <a href={OUVRIR[ouvert]} target="_blank" rel="noopener noreferrer" className={`${BOUTON} w-full ${FOND_SERVICE[ouvert] ? 'text-white' : 'text-[color:var(--v2-color-sur-accent)]'}`} style={{ ...PRESSION, background: FOND_SERVICE[ouvert] ?? 'var(--v2-color-accent)' }}>{t('Ouvrir {nom}', { nom: NOM_SERVICE[ouvert] })}</a>}
        >
          {active ? (
            <p className={`text-[15px] leading-snug ${corps}`}>
              {active.peutModifier ? t('Il peut lire et modifier votre compte.') : t('Il peut lire votre compte, sans rien modifier.')}
            </p>
          ) : (
            <div className="space-y-4">
              <p className={`text-[13.5px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>{t(CONDITION[ouvert])}</p>
              <div>
                <p className={`mb-1.5 text-[15px] ${corpsFort}`}>{t('D’abord, copiez cette adresse')}</p>
                <button type="button" onClick={copier} className="flex min-h-11 w-full items-center gap-2 rounded-[var(--v2-radius-bouton)] border border-[color:var(--v2-filet-fort)] px-3 text-left">
                  <span className={`min-w-0 flex-1 break-all text-[14px] ${corps}`}>{adresse}</span>
                  <span className={`flex shrink-0 items-center gap-1.5 text-[14px] ${corpsFort}`} style={{ color: 'var(--v2-color-accent)' }}>
                    {copie === 'ok' ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}{copie === 'ok' ? t('Copié') : t('Copier')}
                  </span>
                </button>
                {copie === 'echec' && <p role="alert" className="mt-1.5 text-[13px]" style={{ color: 'var(--v2-color-rouge)' }}>{t('Copie impossible : maintenez le doigt sur l’adresse pour la copier.')}</p>}
              </div>
              <ol className="space-y-2.5">
                {ETAPES[ouvert].map((e, i) => (
                  <li key={e} className={`flex gap-2.5 text-[15px] leading-snug ${corps}`}><span className={corpsFort} style={{ color: 'var(--v2-color-accent)' }}>{i + 1}.</span><div className="min-w-0 flex-1">{t(e).replace(/« /g, '«\u00a0').replace(/ ([»:])/g, '\u00a0$1')}{i === ETAPE_FORMULAIRE[ouvert] && <ApercuFormulaire service={ouvert} adresse={adresse} />}</div></li>
                ))}
              </ol>
            </div>
          )}
          {erreur && <p role="alert" className="mt-3 text-[13px]" style={{ color: 'var(--v2-color-rouge)' }}>{t(erreur)}</p>}
        </Feuille>
      )}
    </CadreAssistants>
  )
}
