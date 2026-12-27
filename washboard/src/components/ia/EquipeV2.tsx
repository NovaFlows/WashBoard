'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { motion, useReducedMotion } from 'framer-motion'
import { Check, Copy, Pencil } from 'lucide-react'
import { BOUTON, CHAMP, Feuille, PRESSION, corps, corpsFort, titre } from '@/components/dashboard/FeuilleV2'
import type { ReglagesListeProps } from '@/components/dashboard/ListeReglagesV2'
import { TitreSection } from '@/components/dashboard/ListeV2'
import { useT } from '@/components/i18n/I18nProvider'
import { useEcranRail } from '@/hooks/useEcranRail'
import { AGENTS_IA } from '@/lib/ia/agents'
import { FICHES, type Membre } from '@/lib/ia/equipe'
import { FOND_SERVICE, NOM_SERVICE, SERVICES_IA, type ConnexionIA, type ServiceIA } from '@/lib/ia/services'
import CadreAssistants from './CadreAssistants'
import ConnexionsAssistants from './ConnexionsAssistants'
import Personnage from './Personnage'

// « Mon équipe » : les Agents IA en personnages. Le laveur en touche un, choisit une phrase, et son assistant s'ouvre avec la phrase déjà écrite.
// Sur ordinateur, c'est un onglet du menu de gauche : Claude et ChatGPT s'y relient aussi, à droite de l'équipe (Alexandre, 2026-12-27).

const ASSISTANTS = '/dashboard/parametres/assistants'
/** La phrase arrive écrite grâce à `?q=`. Copiée en plus, car l'application du téléphone peut l'ignorer. */
const PARLER: Partial<Record<ServiceIA, string>> = { claude: 'https://claude.ai/new?q=', chatgpt: 'https://chatgpt.com/?q=' }
const QUOI = Object.fromEntries(AGENTS_IA.map(a => [a.id, a.quoi]))

/** `qui` : la fiche à ouvrir d'emblée (visage touché sur l'accueil). */
export default function EquipeV2({ equipe, qui, adresse, connexions, liste }: { equipe: Membre[]; qui?: string; adresse: string; connexions: ConnexionIA[]; liste: ReglagesListeProps }) {
  const t = useT()
  const router = useRouter()
  const immobile = useReducedMotion()
  const onglet = useEcranRail()
  const [aRelier, setARelier] = useState<ServiceIA | null>(null)
  const [ouvert, setOuvert] = useState<string | null>(qui ?? null)
  const [phrase, setPhrase] = useState(0)
  const [libre, setLibre] = useState('')
  const [copie, setCopie] = useState(false)
  const [saisie, setSaisie] = useState<string | null>(null)
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const [renommes, setRenommes] = useState<Record<string, string>>({})
  const services = SERVICES_IA.filter(s => connexions.some(c => c.service === s))
  const membres = equipe.map(m => ({ ...m, prenom: renommes[m.id] ?? m.prenom }))
  const membre = membres.find(m => m.id === ouvert)
  // « Passe-moi Léa » d'abord : appelée sans rien préciser, elle déroule tout son travail (roleDe, lib/ia/equipe.ts).
  const phrases = membre ? ['Dans WashBoard, passe-moi {prenom}.', ...FICHES[membre.id].exemples].map(e => t(e, { prenom: membre.prenom })) : []
  const message = membre && libre.trim() ? t('Dans WashBoard, demande à {prenom} : {demande}', { prenom: membre.prenom, demande: libre.trim() }) : phrases[phrase]

  function etatDe(m: Membre): string {
    const min = m.ilYaMin
    if (min === null) return t('Disponible')
    if (min < 60) return t('A travaillé il y a {n} min', { n: min })
    const h = Math.round(min / 60)
    return h < 48 ? t('A travaillé il y a {n} h', { n: h }) : t('A travaillé il y a {n} j', { n: Math.round(h / 24) })
  }
  function ouvrir(id: string) { setOuvert(id); setPhrase(0); setLibre(''); setCopie(false); setSaisie(null); setErreur(null) }
  // Sans `await` avant l'ouverture : l'iPhone bloquerait la nouvelle page.
  function copier() { navigator.clipboard?.writeText(message).then(() => setCopie(true), () => {}) }
  async function renommer(e: React.FormEvent) {
    e.preventDefault()
    if (!membre || saisie === null || envoi) return
    if (saisie.trim() === membre.prenom) { setSaisie(null); return }
    setEnvoi(true)
    setErreur(null)
    try {
      const r = await fetch('/api/ia/equipe', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ agent: membre.id, prenom: saisie }) })
      const j = await r.json().catch(() => ({}))
      if (r.ok) { setRenommes(x => ({ ...x, [membre.id]: j.prenom })); setSaisie(null); router.refresh() } else setErreur(j.error ?? 'Une erreur est survenue. Réessayez.')
    } catch { setErreur('Pas de connexion. Réessayez.') }
    setEnvoi(false)
  }

  return (
    <CadreAssistants titre={t('Mon équipe')} sousTitre={services.length ? t('Touchez un collègue pour lui parler') : t('Sept collègues prêts à vous aider')} parent={onglet ? undefined : { href: ASSISTANTS, label: t('Mes assistants') }} seul liste={liste}>
      {!onglet && services.length === 0 && (
        <div className="rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)] p-4">
          <p className={`text-[15px] leading-snug ${corps}`}>{t('Pour parler à votre équipe, connectez d’abord Claude ou ChatGPT. Une seule fois suffit.')}</p>
          <Link href={ASSISTANTS} className={`${BOUTON} mt-3 w-full text-[color:var(--v2-color-sur-accent)]`} style={{ ...PRESSION, background: 'var(--v2-color-accent)' }}>{t('Connecter un assistant')}</Link>
        </div>
      )}
      <div className={onglet ? 'flex flex-col gap-6 min-[1180px]:flex-row min-[1180px]:items-start' : ''}>
        <ul className={`grid min-w-0 flex-1 gap-3 ${onglet ? 'grid-cols-4' : 'grid-cols-2'}`}>
          {membres.map((m, i) => (
            <motion.li key={m.id} className={i === 0 ? 'col-span-2' : ''} initial={immobile ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.32, delay: i * 0.05, ease: [0.22, 1, 0.36, 1] }}>
              <button type="button" onClick={() => ouvrir(m.id)} style={PRESSION}
                className={`flex h-full w-full overflow-hidden rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)] text-left transition-transform active:scale-[.98] ${i === 0 ? 'items-stretch' : 'flex-col'}`}>
                <Personnage id={m.id} className={i === 0 ? 'w-[46%] max-w-[190px] shrink-0 self-stretch' : 'aspect-[1.08] w-full'} />
                <span className={`flex min-w-0 flex-1 flex-col ${i === 0 ? 'justify-center p-4' : 'p-3'}`}>
                  <span className={`block truncate ${i === 0 ? 'text-[24px]' : 'text-[18px]'} leading-tight ${titre}`}>{m.prenom}</span>
                  <span className={`mt-0.5 block text-[13.5px] leading-snug ${corpsFort}`}>{t(FICHES[m.id].metier)}</span>
                  {i === 0 && <span className={`mt-2 block text-[13.5px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>{t(QUOI[m.id])}</span>}
                  {services.length > 0 && (
                    <span className={`flex items-center gap-1.5 text-[12.5px] leading-tight ${corps} text-[color:var(--v2-color-gris)] ${i === 0 ? 'mt-3' : 'mt-auto pt-2'}`}>
                      <span aria-hidden className="h-[7px] w-[7px] shrink-0 rounded-full bg-[color:var(--v2-color-vert)]" />{etatDe(m)}
                    </span>
                  )}
                </span>
              </button>
            </motion.li>
          ))}
        </ul>
        {onglet && (
          // Fenêtre étroite : au-dessus de l'équipe tant que rien n'est relié, en dessous ensuite.
          <aside className={`w-full shrink-0 min-[1180px]:w-[300px] ${services.length ? '' : 'max-[1179px]:order-first'}`}>
            <TitreSection>{t('Mes assistants')}</TitreSection>
            {services.length === 0 && <p className={`mb-2.5 px-0.5 text-[14px] leading-snug ${corps}`}>{t('Pour parler à votre équipe, connectez d’abord Claude ou ChatGPT. Une seule fois suffit.')}</p>}
            <ConnexionsAssistants adresse={adresse} connexions={connexions} ouvert={aRelier} onOuvrir={setARelier} />
          </aside>
        )}
      </div>

      {membre && (
        <Feuille
          titre={membre.prenom}
          sousTitre={t(FICHES[membre.id].metier)}
          onClose={() => setOuvert(null)}
          pied={services.length > 0 ? (
            <div className="flex w-full flex-col gap-2">
              {services.map((s, i) => (
                <a key={s} href={PARLER[s] + encodeURIComponent(message)} target="_blank" rel="noopener noreferrer" onClick={copier}
                  className={`${BOUTON} w-full ${i ? 'border border-[color:var(--v2-filet-fort)]' : FOND_SERVICE[s] ? 'text-white' : 'text-[color:var(--v2-color-sur-accent)]'}`} style={i ? PRESSION : { ...PRESSION, background: FOND_SERVICE[s] ?? 'var(--v2-color-accent)' }}>
                  {t('Parler à {prenom} dans {nom}', { prenom: membre.prenom, nom: NOM_SERVICE[s] })}
                </a>
              ))}
            </div>
          ) : onglet ? (
            <button type="button" onClick={() => { setOuvert(null); setARelier(SERVICES_IA[0]) }} className={`${BOUTON} w-full text-[color:var(--v2-color-sur-accent)]`} style={{ ...PRESSION, background: 'var(--v2-color-accent)' }}>{t('Connecter {nom}', { nom: NOM_SERVICE[SERVICES_IA[0]] })}</button>
          ) : (
            <Link href={ASSISTANTS} className={`${BOUTON} w-full text-[color:var(--v2-color-sur-accent)]`} style={{ ...PRESSION, background: 'var(--v2-color-accent)' }}>{t('Connecter un assistant')}</Link>
          )}
        >
          <div className="space-y-4">
            <div className="relative">
              <Personnage id={membre.id} parle cadrage="droite" className="h-[230px] w-full rounded-[var(--v2-radius-surface)]" />
              <motion.p initial={immobile ? false : { opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.3, type: 'spring', stiffness: 380, damping: 24 }}
                className={`absolute left-3 top-4 w-[116px] origin-bottom-right rounded-[16px] rounded-br-[4px] bg-white px-3 py-2 text-[13px] leading-snug text-[#22202A] ${corpsFort}`}>
                {t(FICHES[membre.id].accueil)}
              </motion.p>
            </div>
            <p className={`text-[15px] leading-snug ${corps}`}>{t(QUOI[membre.id])}</p>
            <div>
              <label htmlFor="demande-libre" className={`mb-2 block text-[15px] ${corpsFort}`}>{t('Que voulez-vous lui demander ?')}</label>
              <textarea id="demande-libre" value={libre} maxLength={500} rows={2} onChange={e => { setLibre(e.target.value); setCopie(false) }} placeholder={t('Écrivez ce que vous voulez')} className={`${CHAMP} h-auto resize-none py-2.5 leading-snug`} />
            </div>
            <fieldset>
              <legend className={`mb-2 text-[13.5px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('Ou choisissez une idée')}</legend>
              <div className="space-y-2">
                {phrases.map((p, i) => (
                  <label key={p} className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-[var(--v2-radius-bouton)] border px-3.5 py-2.5 text-[14.5px] leading-snug ${corps} ${!libre.trim() && i === phrase ? 'border-[color:var(--v2-color-accent)]' : 'border-[color:var(--v2-filet-fort)]'}`}>
                    <input type="radio" name="phrase" checked={!libre.trim() && i === phrase} onChange={() => { setPhrase(i); setLibre(''); setCopie(false) }} className="h-[18px] w-[18px] shrink-0 accent-[color:var(--v2-color-accent)]" />
                    <span>{p}{i === 0 && <span className="mt-0.5 block text-[12.5px] text-[color:var(--v2-color-gris)]">{t('Pour un point complet')}</span>}</span>
                  </label>
                ))}
              </div>
              <button type="button" onClick={copier} className={`mt-1 flex min-h-11 items-center gap-1.5 text-[14px] ${corpsFort}`} style={{ color: 'var(--v2-color-accent)' }}>
                {copie ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}<span role="status">{copie ? t('Copié') : t('Copier la phrase')}</span>
              </button>
              <p className={`text-[13px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>{t('À la voix aussi : dites « WashBoard » et son prénom.')}</p>
            </fieldset>
            <div className="border-t border-[color:var(--v2-filet)] pt-2">
              {saisie === null ? (
                <button type="button" onClick={() => { setSaisie(membre.prenom); setErreur(null) }} className={`flex min-h-11 items-center gap-2 text-[14.5px] ${corpsFort}`}><Pencil size={16} aria-hidden />{t('Changer son prénom')}</button>
              ) : (
                <form onSubmit={renommer} className="flex gap-2 pt-1.5">
                  <input autoFocus aria-label={t('Prénom')} value={saisie} maxLength={20} onChange={e => setSaisie(e.target.value)} className={`${CHAMP} flex-1`} />
                  <button type="submit" disabled={envoi || !saisie.trim()} className={`${BOUTON} shrink-0 text-[color:var(--v2-color-sur-accent)]`} style={{ ...PRESSION, background: 'var(--v2-color-accent)' }}>{t('Enregistrer')}</button>
                </form>
              )}
              {erreur && <p role="alert" className="mt-1.5 text-[13px]" style={{ color: 'var(--v2-color-rouge)' }}>{t(erreur)}</p>}
            </div>
          </div>
        </Feuille>
      )}
    </CadreAssistants>
  )
}
