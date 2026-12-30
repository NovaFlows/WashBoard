'use client'

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { ArrowUp, Check, ChevronLeft, Copy, ExternalLink, Mic, Pencil, Trash2, X } from 'lucide-react'
import { BOUTON, CHAMP, PRESSION, corps, corpsFort, titre } from '@/components/dashboard/FeuilleV2'
import { useT } from '@/components/i18n/I18nProvider'
import { microPossible, useDictee } from '@/hooks/useDictee'
import type { Discussions } from '@/hooks/useDiscussions'
import { FICHES, GROUPE, IDEES_GROUPE, PASSE_MOI, POINT_COMPLET, type Membre } from '@/lib/ia/equipe'
import { estOui, morceaux, type MsgFil } from '@/lib/ia/fil'
import { NOM_SERVICE, type ServiceIA } from '@/lib/ia/services'
import JaugeEquipe from './JaugeEquipe'
import Personnage from './Personnage'
import TetesGroupe from './TetesGroupe'

// La conversation avec un collègue, comme une messagerie d'entreprise (Alexandre, 2026-12-28 : « comme Teams, avec le bitmoji de Léa sur le côté »).
// Ordinateur : l'équipe à gauche, la conversation au milieu, le collègue en grand à droite. Téléphone : la conversation en plein écran.

/** La phrase arrive écrite grâce à `?q=`. */
const PARLER: Partial<Record<ServiceIA, string>> = { claude: 'https://claude.ai/new?q=', chatgpt: 'https://chatgpt.com/?q=' }
const MAX_DEMANDE = 2000
const sansSuite = () => () => {}
const ROND = 'flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[color:var(--v2-color-gris)] transition-colors hover:bg-[color:var(--v2-filet)]'
const ROND_PLEIN = 'flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[color:var(--v2-color-sur-accent)] disabled:opacity-40'

function Texte({ texte }: { texte: string }) {
  return <span className="whitespace-pre-line [overflow-wrap:anywhere]">{morceaux(texte).map((m, i) => (m.gras ? <strong key={i} className={corpsFort}>{m.texte}</strong> : m.texte))}</span>
}

function Points() {
  const immobile = useReducedMotion()
  return (
    <span aria-hidden className="flex h-5 items-center gap-1">
      {[0, 1, 2].map(i => (
        <motion.span key={i} className="h-[7px] w-[7px] rounded-full bg-[color:var(--v2-color-gris)]" animate={immobile ? undefined : { y: [0, -4, 0], opacity: [0.45, 1, 0.45] }} transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.14 }} />
      ))}
    </span>
  )
}

export default function DiscussionEquipe({ membres, membre, bureau, services, discussions, micro, onChoisir, onFermer, onRenommer }: {
  membres: Membre[]; membre: Membre; bureau: boolean; services: ServiceIA[]; discussions: Discussions; micro: boolean
  onChoisir: (id: string) => void; onFermer: () => void
  /** Rend l'erreur à afficher, ou `null` si le prénom est enregistré. */
  onRenommer: (id: string, prenom: string) => Promise<string | null>
}) {
  const t = useT()
  const immobile = useReducedMotion()
  const { id, prenom } = membre
  /** Toute l'équipe : chaque réponse porte le visage de celui qui a répondu. */
  const groupe = id === GROUPE
  const nom = groupe ? t('toute l’équipe') : prenom
  const prenomDe = (x: string) => membres.find(m => m.id === x)?.prenom ?? FICHES[x].prenom
  const visage = (qui: string | undefined, taille: string) => (groupe && !qui ? <TetesGroupe className={taille} /> : <Personnage id={qui ?? id} cadrage="tete" className={`${taille} rounded-full`} />)
  const fil = discussions.fils[id] ?? []
  const visibles = fil.filter(m => m.de !== 'note')
  const ecrivent = discussions.ecrivent[id] ?? [], attentes = fil.filter(m => m.etat === 'attente')
  const ecrit = !!discussions.ecrit[id], erreur = discussions.erreurs[id]
  const [saisie, setSaisie] = useState('')
  const [nouveau, setNouveau] = useState<string | null>(null)
  const [erreurPrenom, setErreurPrenom] = useState<string | null>(null)
  /** « Oui » écrit alors que deux collègues attendent une réponse : on ne devine pas lequel. */
  const [preciser, setPreciser] = useState(false)
  const [copie, setCopie] = useState<number | null>(null)
  const liste = useRef<HTMLDivElement>(null)
  const champ = useRef<HTMLTextAreaElement>(null)

  useEffect(() => { liste.current?.scrollTo({ top: liste.current.scrollHeight }) }, [visibles.length, ecrit, ecrivent.length, id, erreur])
  // Sur téléphone, ouvrir le clavier d'office cacherait la conversation.
  useEffect(() => { if (bureau) champ.current?.focus() }, [bureau, id])
  useEffect(() => {
    const c = champ.current
    if (!c) return
    c.style.height = 'auto'
    c.style.height = `${Math.min(c.scrollHeight + 2, 132)}px`
  }, [saisie])

  function envoyer(texte: string) {
    const propre = texte.trim()
    if (!propre || ecrit) return
    const oui = attentes.length > 0 && estOui(propre), valide = oui && attentes.length === 1 && fil.at(-1) === attentes[0]
    setPreciser(oui && !valide)
    if (oui && !valide) return
    // Limite du jour atteinte : le texte reste dans le champ. Seule une proposition déjà faite peut encore être validée.
    if (discussions.usage.pourcent >= 100 && !valide) return
    setSaisie('')
    // « Oui » tapé au clavier vaut le bouton : c'est la réponse la plus naturelle à une proposition.
    if (valide) discussions.valider(id, attentes[0].id)
    else discussions.envoyer(id, propre)
  }
  // Un message parlé part tout de suite, sauf « oui » à une proposition : un mot mal entendu ne doit rien modifier, le laveur le relit et l'envoie.
  const dictee = useDictee((texte, usage) => {
    const oui = attentes.length > 0 && estOui(texte)
    if (oui || ecrit || texte.length > MAX_DEMANDE || (usage && usage.pourcent >= 100)) setSaisie(texte.slice(0, MAX_DEMANDE))
    else envoyer(texte)
  }, discussions.majUsage)
  const bas = useRef<HTMLParagraphElement>(null)
  useEffect(() => { bas.current?.scrollTo({ top: bas.current.scrollHeight }) }, [dictee.apercu])
  const avecMicro = useSyncExternalStore(sansSuite, microPossible, () => false) && micro
  function copier(texte: string, i: number) { navigator.clipboard?.writeText(texte.replace(/\*\*/g, '')).then(() => { setCopie(i); setTimeout(() => setCopie(null), 1800) }, () => {}) }
  async function renommer(e: React.FormEvent) {
    e.preventDefault()
    if (nouveau === null) return
    if (nouveau.trim() !== prenom) {
      const echec = await onRenommer(id, nouveau)
      if (echec) { setErreurPrenom(echec); return }
    }
    setNouveau(null); setErreurPrenom(null)
  }

  const proposition = (m: MsgFil) => (
    <div className="mt-2 overflow-hidden rounded-[14px] border border-[color:var(--v2-filet-fort)] bg-[color:var(--v2-color-surface)]">
      <ul className="space-y-2.5 p-3.5">
        {m.actions!.map((a, i) => {
          const f = m.faites?.[i]
          return (
            <li key={i} className="flex gap-2.5">
              {m.etat === 'validee' && m.faites && <span className="mt-0.5 shrink-0" style={{ color: f?.ok ? 'var(--v2-color-vert)' : 'var(--v2-color-gris)' }}>{f?.ok ? <Check size={18} aria-label={t('Fait')} /> : <X size={18} aria-label={t('Pas fait')} />}</span>}
              <span className="min-w-0"><span className={`block text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>{t(a.titre)}</span><span className={`block text-[15px] leading-snug ${corpsFort}`}>{a.resume}</span>
                {/* Un e-mail aux clients se valide sur son texte entier, jamais sur un résumé. */}
                {a.outil === 'envoyer_promo' && <span className={`mt-2 block whitespace-pre-line break-words rounded-xl border border-[color:var(--v2-filet)] p-3 text-[14px] leading-snug ${corps}`}><b className={corpsFort}>{String(a.args.objet ?? '')}</b>{`\n\n${String(a.args.message ?? '')}`}</span>}
              </span>
            </li>
          )
        })}
      </ul>
      {(m.etat === 'attente' || m.etat === 'envoi') && (
        <div className="flex gap-2 px-3.5 pb-3.5">
          <button type="button" disabled={ecrit} onClick={() => { setPreciser(false); discussions.valider(id, m.id) }} className={`${BOUTON} flex-1 text-[color:var(--v2-color-sur-accent)]`} style={{ ...PRESSION, background: 'var(--v2-color-accent)' }}>{m.etat === 'envoi' ? t('Enregistrement…') : t('Valider')}</button>
          <button type="button" disabled={ecrit} onClick={() => { setPreciser(false); discussions.refuser(id, m.id) }} className={`${BOUTON} border border-[color:var(--v2-filet-fort)]`} style={PRESSION}>{t('Non')}</button>
        </div>
      )}
      {(m.etat === 'refusee' || m.etat === 'remplacee') && <p className={`px-3.5 pb-3 text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('Rien n’a été changé.')}</p>}
    </div>
  )
  const deLui = (cle: React.Key, contenu: React.ReactNode, apres?: React.ReactNode, qui?: string) => (
    <motion.div key={cle} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: immobile ? 0 : 0.2 }} className="flex items-start gap-2.5">
      {visage(qui, 'mt-0.5 h-9 w-9 shrink-0')}
      <div className="min-w-0 max-w-[min(560px,88%)]">
        {groupe && qui && <p className={`mb-1 text-[12.5px] leading-tight ${corps} text-[color:var(--v2-color-gris)]`}><span className={`${corpsFort} text-[color:var(--v2-color-encre)]`}>{prenomDe(qui)}</span> · {t(FICHES[qui].metier)}</p>}
        {contenu && <div className={`w-fit max-w-full rounded-[4px_16px_16px_16px] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)] px-3.5 py-2.5 text-[15px] leading-[1.45] ${corps}`}>{contenu}</div>}
        {apres}
      </div>
    </motion.div>
  )

  const conversation = (
    <section aria-label={t('Discussion avec {prenom}', { prenom: nom })} className={bureau
      ? 'flex min-w-0 flex-1 flex-col overflow-hidden rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-fond)]'
      : 'fixed inset-0 z-[60] flex flex-col bg-[color:var(--v2-color-fond)] text-[color:var(--v2-color-encre)] [font-family:var(--font-archivo)]'}>
      <header className="shrink-0 border-b border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)] px-2 py-2" style={bureau ? undefined : { paddingTop: 'calc(8px + env(safe-area-inset-top, 0px))' }}>
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={onFermer} aria-label={t('Retour à {ecran}', { ecran: t('Mon équipe') })} className={ROND}><ChevronLeft size={22} aria-hidden /></button>
          {visage(undefined, 'h-10 w-10 shrink-0')}
          <div className="min-w-0 flex-1 pl-1.5">
            <h1 className={`truncate text-[17px] leading-tight ${titre}`}>{prenom}</h1>
            <p role="status" className={`truncate text-[13px] leading-tight ${corps} text-[color:var(--v2-color-gris)]`}>{ecrit && ecrivent.length < 2 ? t('écrit…') : groupe ? membres.map(m => m.prenom).join(', ') : t(FICHES[id].metier)}</p>
          </div>
          {!groupe && <button type="button" onClick={() => { setNouveau(nouveau === null ? prenom : null); setErreurPrenom(null) }} aria-label={t('Changer son prénom')} title={t('Changer son prénom')} className={ROND}><Pencil size={17} aria-hidden /></button>}
          {fil.length > 0 && !ecrit && <button type="button" onClick={() => discussions.effacer(id)} aria-label={t('Effacer la discussion')} title={t('Effacer la discussion')} className={ROND}><Trash2 size={17} aria-hidden /></button>}
        </div>
        {nouveau !== null && (
          <form onSubmit={renommer} className="flex gap-2 px-2 pb-1 pt-2.5">
            <input autoFocus aria-label={t('Prénom')} value={nouveau} maxLength={20} onChange={e => setNouveau(e.target.value)} className={`${CHAMP} flex-1`} />
            <button type="submit" disabled={!nouveau.trim()} className={`${BOUTON} shrink-0 text-[color:var(--v2-color-sur-accent)]`} style={{ ...PRESSION, background: 'var(--v2-color-accent)' }}>{t('Enregistrer')}</button>
          </form>
        )}
        {erreurPrenom && <p role="alert" className="px-2 pb-1 pt-1.5 text-[13px]" style={{ color: 'var(--v2-color-rouge)' }}>{t(erreurPrenom)}</p>}
      </header>

      <div ref={liste} aria-live="polite" className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto overscroll-contain px-3.5 py-4">
        {deLui('accueil', t(groupe ? 'Écrivez ici, la bonne personne vous répond.' : FICHES[id].accueil))}
        {visibles.map((m, i) => (m.de === 'moi' ? (
          <div key={i} className="flex justify-end">
            <div className={`max-w-[min(520px,85%)] rounded-[16px_16px_4px_16px] px-3.5 py-2.5 text-[15px] leading-[1.45] text-[color:var(--v2-color-sur-accent)] ${corps}`} style={{ background: 'var(--v2-color-accent)' }}><span className="whitespace-pre-line [overflow-wrap:anywhere]">{m.texte}</span></div>
          </div>
        ) : deLui(i, m.texte ? <Texte texte={m.texte} /> : null, (
          <>
            {m.actions && proposition(m)}
            {!m.actions && (
              <button type="button" onClick={() => copier(m.texte, i)} className={`flex min-h-9 items-center gap-1.5 px-1 text-[12.5px] ${corps} text-[color:var(--v2-color-gris)]`}>
                {copie === i ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}{copie === i ? t('Copié') : t('Copier')}
              </button>
            )}
          </>
        ), m.qui)))}
        {ecrit && (ecrivent.length ? ecrivent.map(q => deLui(`ecrit-${q}`, <Points />, undefined, q)) : deLui('ecrit', <Points />))}
        {erreur && (
          <div role="alert" className={`flex flex-wrap items-center gap-x-3 pl-[46px] text-[14px] ${corps}`} style={{ color: 'var(--v2-color-rouge)' }}>
            {t(erreur)}
            {(fil.at(-1)?.de === 'moi' || discussions.reprises[id]) && <button type="button" onClick={() => discussions.reessayer(id)} className={`min-h-11 underline ${corpsFort}`}>{t('Réessayer')}</button>}
          </div>
        )}
        {visibles.length === 0 && !ecrit && (
          <div className="flex flex-col items-start gap-2 pl-[46px]">
            {(groupe ? IDEES_GROUPE : [...FICHES[id].idees, POINT_COMPLET]).map(x => (
              <button key={x} type="button" onClick={() => envoyer(t(x))} style={{ ...PRESSION, borderColor: 'var(--v2-color-accent)', color: 'var(--v2-color-accent)' }}
                className={`min-h-11 rounded-[22px] border bg-[color:var(--v2-color-surface)] px-4 py-2 text-left text-[14.5px] leading-snug transition-transform active:scale-[.97] ${corpsFort}`}>{t(x)}</button>
            ))}
          </div>
        )}
      </div>

      <form onSubmit={e => { e.preventDefault(); envoyer(saisie) }} className="shrink-0 border-t border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)] px-3 pt-3" style={{ paddingBottom: bureau ? 10 : 'calc(10px + env(safe-area-inset-bottom, 0px))' }}>
        {dictee.etat === 'repos' ? (
          <div className="flex items-end gap-2">
            <textarea ref={champ} rows={1} value={saisie} maxLength={MAX_DEMANDE} enterKeyHint="send" onChange={e => setSaisie(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); envoyer(saisie) } }}
              aria-label={t('Écrire à {prenom}', { prenom: nom })} placeholder={t('Écrire à {prenom}', { prenom: nom })}
              className={`block min-h-11 min-w-0 flex-1 resize-none rounded-[22px] border border-[color:var(--v2-filet-fort)] bg-[color:var(--v2-color-fond)] px-4 py-2.5 text-[16px] leading-[22px] placeholder:text-[color:var(--v2-color-gris)] focus:outline-none focus:ring-2 focus:ring-[color:var(--v2-color-accent)]/40 ${corps}`} />
            {avecMicro && !saisie.trim() ? (
              <button type="button" onClick={() => void dictee.commencer()} disabled={ecrit || discussions.usage.pourcent >= 100} aria-label={t('Parler à {prenom}', { prenom: nom })} title={t('Parler à {prenom}', { prenom: nom })} className={ROND_PLEIN} style={{ background: 'var(--v2-color-accent)' }}><Mic size={20} aria-hidden /></button>
            ) : (
              <button type="submit" disabled={!saisie.trim() || ecrit} aria-label={t('Envoyer')} className={ROND_PLEIN} style={{ background: 'var(--v2-color-accent)' }}><ArrowUp size={20} aria-hidden /></button>
            )}
          </div>
        ) : (
          <div className="flex items-end gap-2">
            <button type="button" onClick={dictee.annuler} aria-label={t('Annuler')} className={`${ROND} border border-[color:var(--v2-filet-fort)]`}><X size={20} aria-hidden /></button>
            <div className="min-h-11 min-w-0 flex-1 rounded-[22px] bg-[color:var(--v2-color-fond)] px-4 py-2.5">
              {dictee.apercu && <p ref={bas} aria-live="polite" className={`mb-1.5 max-h-[110px] overflow-y-auto text-[16px] leading-[22px] [overflow-wrap:anywhere] ${corps}`}>{dictee.apercu}</p>}
              <p role="status" className={`flex min-h-6 items-center gap-2.5 text-[15px] ${corps} ${dictee.apercu ? 'text-[color:var(--v2-color-gris)]' : ''}`}>
                <motion.span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: dictee.etat === 'ecoute' ? 'var(--v2-color-rouge)' : 'var(--v2-color-gris)' }} animate={immobile ? undefined : { opacity: [1, 0.3, 1] }} transition={{ duration: 1.2, repeat: Infinity }} />
                <span className="min-w-0 flex-1 truncate">{dictee.etat === 'ecoute' ? t('Je vous écoute…') : dictee.etat === 'demande' ? t('Autorisez le micro…') : t('J’écris votre message…')}</span>
                {dictee.etat === 'ecoute' && <span aria-hidden className="shrink-0 tabular-nums text-[color:var(--v2-color-gris)]">{Math.floor(dictee.secondes / 60)}:{String(dictee.secondes % 60).padStart(2, '0')}</span>}
              </p>
            </div>
            <button type="button" onClick={dictee.terminer} disabled={dictee.etat !== 'ecoute'} aria-label={t('Envoyer')} className={ROND_PLEIN} style={{ background: 'var(--v2-color-accent)' }}><ArrowUp size={20} aria-hidden /></button>
          </div>
        )}
        {preciser && <p role="alert" className={`mt-2 text-[13.5px] leading-snug ${corps}`}>{t('Touchez « Valider » sous la proposition que vous acceptez.')}</p>}
        {dictee.erreur && (
          <p role="alert" className={`mt-2 flex flex-wrap items-center gap-x-3 text-[13.5px] leading-snug ${corps}`} style={{ color: 'var(--v2-color-rouge)' }}>
            {t(dictee.erreur)}
            {dictee.reessayer && <button type="button" onClick={dictee.reessayer} className={`min-h-11 underline ${corpsFort}`}>{t('Réessayer')}</button>}
          </p>
        )}
        <div className="mt-2.5"><JaugeEquipe usage={discussions.usage} /></div>
        <p className={`mt-1.5 text-[12px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>{groupe ? t('Vos collègues sont des IA et peuvent se tromper. Rien ne change sans votre accord.') : t('{prenom} est une IA et peut se tromper. Rien ne change sans votre accord.', { prenom })}</p>
      </form>
    </section>
  )
  if (!bureau) return conversation
  // Toute l'équipe : en grand, le dernier qui a répondu.
  const enGrand = groupe ? visibles.findLast(m => m.qui)?.qui ?? 'secretaire' : id

  return (
    <div className="absolute inset-x-[34px] bottom-6 top-[26px] flex gap-4 text-[color:var(--v2-color-encre)] [font-family:var(--font-archivo)]">
      <nav aria-label={t('Mon équipe')} className="hidden w-[232px] shrink-0 overflow-y-auto min-[1040px]:block">
        <ul className="space-y-0.5">
          {[{ id: GROUPE, prenom: t('Toute l’équipe') }, ...membres].map(m => {
            const tous = m.id === GROUPE
            const dernier = (discussions.fils[m.id] ?? []).filter(x => x.de !== 'note').at(-1)
            return (
              <li key={m.id}>
                <button type="button" onClick={() => onChoisir(m.id)} aria-current={m.id === id ? 'true' : undefined}
                  className={`flex min-h-[60px] w-full items-center gap-3 rounded-[12px] px-2.5 py-2 text-left transition-colors ${m.id === id ? 'bg-[color:var(--v2-color-surface)] shadow-[0_0_0_1px_var(--v2-filet)]' : 'hover:bg-[color:var(--v2-filet)]'}`}>
                  {tous ? <TetesGroupe className="h-11 w-11 shrink-0" /> : <Personnage id={m.id} cadrage="tete" className="h-10 w-10 shrink-0 rounded-full" />}
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-[15px] leading-tight ${corpsFort}`}>{m.prenom}</span>
                    <span className={`mt-0.5 block truncate text-[13px] leading-tight ${corps} text-[color:var(--v2-color-gris)]`}>
                      {discussions.ecrit[m.id] ? t('écrit…') : dernier ? (dernier.texte || dernier.actions?.[0]?.resume || '').replace(/\*\*/g, '') : t(tous ? 'La bonne personne vous répond' : FICHES[m.id].metier)}
                    </span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </nav>
      {conversation}
      <aside className="hidden w-[236px] shrink-0 flex-col gap-4 min-[1240px]:flex">
        <Personnage key={`${id}-${visibles.length}`} id={enGrand} parle={!ecrit && visibles.at(-1)?.de !== 'moi'} className="aspect-[.92] w-full rounded-[var(--v2-radius-surface)]" />
        <div>
          <p className={`text-[22px] leading-tight ${titre}`}>{prenomDe(enGrand)}</p>
          <p className={`mt-1 text-[14.5px] ${corpsFort}`}>{t(FICHES[enGrand].metier)}</p>
        </div>
        {!groupe && services.map(s => PARLER[s] && (
          <a key={s} href={PARLER[s] + encodeURIComponent(t(PASSE_MOI, { prenom }))} target="_blank" rel="noopener noreferrer" className={`flex min-h-11 items-center gap-2 text-[14px] ${corpsFort}`} style={{ color: 'var(--v2-color-accent)' }}>
            <ExternalLink size={16} aria-hidden className="shrink-0" />{t('Parler à {prenom} dans {nom}', { prenom, nom: NOM_SERVICE[s] })}
          </a>
        ))}
      </aside>
    </div>
  )
}
