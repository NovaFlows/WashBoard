'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ArrowUp, X } from 'lucide-react'
import { useT } from '@/components/i18n/I18nProvider'
import { corps, corpsFort } from '@/components/dashboard/FeuilleV2'
import { lienV2 } from '@/lib/lienV2'
import { chercherReponses, type Reponse } from '@/lib/washE/chercher'
import { orienter, problemeConnu, tropVague } from '@/lib/washE/orienter'
import { PARAM_DECOUVRIR } from '@/lib/washE/notification'
import { washEOuvert, CLE_INTRO_WASH_E, EVENEMENT_FIN_INTRO_WASH_E } from '@/lib/washE/ouverture'
import { RobotWashE, WashEStyles } from './RobotWashE'
import WashEIntro from './WashEIntro'
import BulleMobile from './BulleMobile'

// Wash-E, l'assistant d'aide de l'appli (nom et maquette validés par Alexandre, 2026-12-22). Un bouton flottant (en bas à droite sur ordinateur, au-dessus de la barre
// du bas sur téléphone) ouvre une conversation : le laveur pose sa question, Wash-E cherche dans le guide d'aide (lib/washE/chercher.ts) et répond avec un lien vers
// le bon écran. Si ce n'est pas ça, ou si le sujet est sensible, une demande de fonction ou un bug, il propose d'envoyer la question à l'équipe : elle part dans les
// questions au support (`POST /api/support/questions`), comme celles de l'écran « Aide et assistance ».
//
// Le moteur de réponse : Claude Haiku (`POST /api/wash-e/repondre`, lib/washE/consignes.ts) pour les questions ordinaires. Si l'IA n'est pas disponible (pas de clé,
// erreur, trop de questions), il retombe sans bruit sur la recherche dans le guide (lib/washE/chercher.ts), qui marche seule et sans frais.
// Ouvert à tous les laveurs depuis le 2026-12-23 (lib/washE/ouverture.ts).

const PRENOMS_EQUIPE = ['Alexandre', 'Ryan', 'Yanis']
const prenomAuHasard = () => PRENOMS_EQUIPE[Math.floor(Math.random() * PRENOMS_EQUIPE.length)]
// Le laveur lit « je passe ta question à Ryan » : le prénom est tiré au hasard parmi l'équipe, pour que ce soit une personne et pas un guichet.
const CLE_INTRO_VUE = CLE_INTRO_WASH_E
const SCORE_FORT = 15

type EtatEnvoi = 'a_envoyer' | 'envoi' | 'envoye' | 'erreur'
type Motif = 'sensible' | 'idee' | 'bug' | 'connu' | 'aucune' | 'non' | 'ia' | 'direct'

type Msg =
  | { id: number; type: 'moi'; texte: string }
  | { id: number; type: 'texte'; texte: string }
  | { id: number; type: 'reponse'; reponse: Reponse; autres: Reponse[]; avis: boolean }
  | { id: number; type: 'ecrit' }
  | { id: number; type: 'ia'; texte: string; avis: boolean }
  | { id: number; type: 'equipe'; question: string; motif: Motif; prenom: string; propose: string[]; etat: EtatEnvoi; erreur?: string }

function TexteAvecLiens({ texte, onLien }: { texte: string; onLien: () => void }) {
  const morceaux: React.ReactNode[] = []
  const motif = /\[([^\]]+)\]\(([^)]+)\)/g
  let dernier = 0
  let m: RegExpExecArray | null
  while ((m = motif.exec(texte)) !== null) {
    if (m.index > dernier) morceaux.push(texte.slice(dernier, m.index))
    if (!m[2].startsWith('/dashboard')) { morceaux.push(m[1]); dernier = m.index + m[0].length; continue }
    morceaux.push(
      <Link key={`${m.index}-${m[2]}`} href={lienV2(m[2])} onClick={onLien} className={corpsFort} style={{ color: 'var(--v2-color-accent)' }}>
        {m[1]}
      </Link>,
    )
    dernier = m.index + m[0].length
  }
  if (dernier < texte.length) morceaux.push(texte.slice(dernier))
  return <>{morceaux}</>
}

function Bulle({ de, children }: { de: 'wash' | 'moi'; children: React.ReactNode }) {
  if (de === 'moi') {
    return (
      <div className="flex justify-end">
        <div className={`max-w-[85%] rounded-[16px_16px_4px_16px] px-3.5 py-2.5 text-[14px] leading-[1.45] text-[color:var(--v2-color-sur-accent)] ${corps}`} style={{ background: 'var(--v2-color-accent)' }}>
          {children}
        </div>
      </div>
    )
  }
  return (
    <div className="flex items-start gap-2">
      <span className="mt-0.5 shrink-0"><RobotWashE size={28} /></span>
      <div className={`max-w-[88%] rounded-[4px_16px_16px_16px] border border-[color:var(--v2-filet-fort)] bg-[color:var(--v2-color-surface)] px-3.5 py-2.5 text-[14px] leading-[1.45] text-[color:var(--v2-color-encre)] ${corps}`}>
        {children}
      </div>
    </div>
  )
}

const PUCE = `min-h-11 rounded-full border px-3.5 text-[13.5px] ${corpsFort}`

/** Quatre lignes de 22 px, les marges intérieures et la bordure. */
const HAUTEUR_MAX_CHAMP = 110
/** Un message à l'équipe peut être long (la route en accepte 8 000) ; une question à l'IA reste courte. */
const MAX_MESSAGE_EQUIPE = 4000

/** Écrans où la bulle gênerait : l'aide y est déjà, ou elle couvrirait le champ d'une conversation. */
const SANS_BULLE = ['/dashboard/assistance', '/dashboard/parametres/assistants/agents', '/dashboard/parametres/outils/robot']

export default function WashE({ slug, bureau, offre, masquer = false }: { slug: string | null; bureau: boolean; offre: string; masquer?: boolean }) {
  const t = useT()
  const pathname = usePathname()
  const ouvert = washEOuvert(slug)
  const [intro, setIntro] = useState(false)
  const [panneau, setPanneau] = useState(false)
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [saisie, setSaisie] = useState('')
  // Mode « parler à l'équipe » : le message part tel quel au support, sans passer par l'IA.
  const [direct, setDirect] = useState(false)
  const [lanceur, setLanceur] = useState(false)
  const compteur = useRef(0)
  const iaIndisponible = useRef(false)
  const ouvrirApres = useRef(false)
  const bas = useRef<HTMLDivElement>(null)
  const champ = useRef<HTMLTextAreaElement>(null)

  // Le champ grandit avec le texte (une ligne au départ, quatre au plus, puis il défile) : sur une seule ligne, on ne relisait pas sa question.
  useEffect(() => {
    const c = champ.current
    if (!c) return
    c.style.height = 'auto'
    c.style.height = `${Math.min(c.scrollHeight + 2, HAUTEUR_MAX_CHAMP)}px`
    c.style.overflowY = c.scrollHeight + 2 > HAUTEUR_MAX_CHAMP ? 'auto' : 'hidden'
  }, [saisie, panneau])
  const nextId = () => (compteur.current += 1)

  // Présentation : une fois par appareil, un peu après l'arrivée, sans couper la visite guidée.
  useEffect(() => {
    if (!ouvert || masquer) return
    if (!bureau && pathname !== '/dashboard') return
    // Arrivée par la notification « Découvrez Wash-E » : la présentation se joue même déjà vue, puis la fenêtre s'ouvre.
    if (new URLSearchParams(window.location.search).has(PARAM_DECOUVRIR)) {
      const id = setTimeout(() => {
        // Retiré de l'adresse au moment de jouer : recharger la page ne la relance pas.
        const url = new URL(window.location.href)
        url.searchParams.delete(PARAM_DECOUVRIR)
        window.history.replaceState(window.history.state, '', url)
        ouvrirApres.current = true
        setIntro(true)
      }, 800)
      return () => clearTimeout(id)
    }
    let vue = false
    try { vue = !!localStorage.getItem(CLE_INTRO_VUE) } catch { /* présentée quand même */ }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- le lanceur ne s'affiche qu'une fois la décision prise côté navigateur
    if (vue) { setLanceur(true); return }
    // Pas vue dans ce navigateur : le compte sait peut-être qu'elle l'a été sur ce type d'écran (le site puis l'appli installée d'un même téléphone).
    let annule = false
    let id: ReturnType<typeof setTimeout> | undefined
    const presenter = () => { id = setTimeout(() => { if (!annule) setIntro(true) }, 1500) }
    fetch(`/api/washer/wash-e-intro?appareil=${bureau ? 'ordinateur' : 'mobile'}`)
      .then(r => (r.ok ? r.json() : null))
      .catch(() => null)
      .then(d => {
        if (annule) return
        if (d?.vue === true) {
          try { localStorage.setItem(CLE_INTRO_VUE, '1') } catch { /* rien à faire */ }
          setLanceur(true)
        } else presenter()
      })
    return () => { annule = true; clearTimeout(id) }
  }, [ouvert, masquer, bureau, pathname])

  const finIntro = useCallback(() => {
    try { localStorage.setItem(CLE_INTRO_VUE, '1') } catch { /* rien à faire */ }
    void fetch(`/api/washer/wash-e-intro?appareil=${bureau ? 'ordinateur' : 'mobile'}`, { method: 'POST' }).catch(() => {})
    setIntro(false)
    setLanceur(true)
    if (ouvrirApres.current) { ouvrirApres.current = false; setPanneau(true) }
    window.dispatchEvent(new Event(EVENEMENT_FIN_INTRO_WASH_E))
  }, [bureau])

  const fermer = useCallback(() => setPanneau(false), [])

  useEffect(() => {
    if (!panneau) return
    const surTouche = (e: KeyboardEvent) => { if (e.key === 'Escape') fermer() }
    window.addEventListener('keydown', surTouche)
    const id = setTimeout(() => champ.current?.focus(), 60)
    return () => { window.removeEventListener('keydown', surTouche); clearTimeout(id) }
  }, [panneau, fermer])

  useEffect(() => { bas.current?.scrollIntoView({ block: 'end' }) }, [msgs, panneau])

  if (!ouvert) return null

  const ajouter = (...nouveaux: Msg[]) => setMsgs(l => [...l, ...nouveaux])

  function poserQuestion(brut: string) {
    const question = brut.trim()
    if (!question) return
    setSaisie('')
    const moi: Msg = { id: nextId(), type: 'moi', texte: question }
    if (direct) {
      const msg: Extract<Msg, { type: 'equipe' }> = { id: nextId(), type: 'equipe', question, motif: 'direct', prenom: prenomAuHasard(), propose: [], etat: 'envoi' }
      ajouter(moi, msg)
      void envoyer(msg)
      return
    }
    const connu = problemeConnu(question)
    const o = orienter(question)
    const trouvees = chercherReponses(question, t)
    const propose = trouvees.map(r => r.entry.question)
    const equipe = (motif: Motif): Msg => ({ id: nextId(), type: 'equipe', question, motif, prenom: prenomAuHasard(), propose, etat: 'a_envoyer' })

    if (tropVague(question)) return ajouter(moi, { id: nextId(), type: 'texte', texte: t('Peux-tu préciser ? Dis-moi ce qui ne va pas (ou ce que tu veux changer), et sur quel écran.') })
    if (connu) return ajouter(moi, { id: nextId(), type: 'texte', texte: t(connu) }, equipe('connu'))
    if (o === 'sensible' || o === 'idee') return ajouter(moi, equipe(o))
    if (o === 'bug') {
      if (trouvees[0] && trouvees[0].score >= SCORE_FORT) {
        return ajouter(moi, { id: nextId(), type: 'reponse', reponse: trouvees[0], autres: [], avis: false }, equipe('bug'))
      }
      return ajouter(moi, equipe('bug'))
    }

    // Question ordinaire : l'IA d'abord ; la recherche dans le guide si elle n'est pas disponible.
    const repliLocal = () => {
      if (trouvees.length === 0) return [equipe('aucune')]
      return [{ id: nextId(), type: 'reponse', reponse: trouvees[0], autres: trouvees.slice(1), avis: true } as Msg]
    }
    if (iaIndisponible.current) return ajouter(moi, ...repliLocal())
    const idEcrit = nextId()
    const historique = msgs.flatMap(m => {
      if (m.type === 'moi') return [{ de: 'moi', texte: m.texte }]
      if (m.type === 'ia') return [{ de: 'wash', texte: m.texte }]
      if (m.type === 'reponse') return [{ de: 'wash', texte: t(m.reponse.entry.question) }]
      if (m.type === 'texte') return [{ de: 'wash', texte: m.texte }]
      if (m.type === 'equipe') return [{ de: 'wash', texte: 'Je passe ta question à l’équipe.' }]
      return []
    })
    ajouter(moi, { id: idEcrit, type: 'ecrit' })
    void demanderALIA(question, historique).then(rep => {
      const remplacement: Msg[] = rep
        ? rep.decision === 'equipe'
          ? [equipe('ia')]
          : /(passe|transmets?|envoie)\s.{0,25}l[’']équipe/i.test(rep.reponse)
            ? [{ id: nextId(), type: 'ia', texte: rep.reponse, avis: false }, equipe('ia')]
            : [{ id: nextId(), type: 'ia', texte: rep.reponse, avis: true }]
        : repliLocal()
      setMsgs(l => l.flatMap(m => (m.id === idEcrit ? remplacement : [m])))
    })
  }

  async function demanderALIA(question: string, historique: { de: string; texte: string }[]): Promise<{ decision: 'repondre' | 'equipe'; reponse: string } | null> {
    try {
      const res = await fetch('/api/wash-e/repondre', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question, historique, page: pathname ?? '', offre }),
      })
      if (!res.ok) {
        // Clé absente, compte pas ouvert : inutile de réessayer à chaque question. Une erreur passagère (502) ou trop de questions (429) n'éteint pas l'IA.
        if (res.status === 503 || res.status === 403) iaIndisponible.current = true
        return null
      }
      const donnees = await res.json()
      return (donnees?.decision === 'repondre' || donnees?.decision === 'equipe') && typeof donnees.reponse === 'string' ? donnees : null
    } catch {
      return null
    }
  }

  function voirAussi(r: Reponse) {
    ajouter({ id: nextId(), type: 'reponse', reponse: r, autres: [], avis: true })
  }

  function avisOui() {
    setMsgs(l => [...l.map(m => (m.type === 'reponse' || m.type === 'ia' ? { ...m, avis: false } : m)), { id: nextId(), type: 'texte', texte: t('Content d’avoir pu t’aider. Je reste là si tu as autre chose.') }])
  }

  function avisNon() {
    const derniereQuestion = [...msgs].reverse().find(m => m.type === 'moi')
    const question = derniereQuestion?.type === 'moi' ? derniereQuestion.texte : ''
    const propose = msgs.flatMap(m => (m.type === 'reponse' ? [m.reponse.entry.question] : m.type === 'ia' ? [m.texte.slice(0, 160)] : []))
    setMsgs(l => [...l.map(m => (m.type === 'reponse' || m.type === 'ia' ? { ...m, avis: false } : m)),
      { id: nextId(), type: 'equipe', question, motif: 'non', prenom: prenomAuHasard(), propose, etat: 'a_envoyer' }])
  }

  async function envoyer(msg: Extract<Msg, { type: 'equipe' }>) {
    const maj = (patch: Partial<Extract<Msg, { type: 'equipe' }>>) =>
      setMsgs(l => l.map(m => (m.id === msg.id && m.type === 'equipe' ? { ...m, ...patch } : m)))
    maj({ etat: 'envoi', erreur: undefined })
    // Le texte part à l'équipe, en français : la première ligne devient le sujet du fil (lib/supportSubject.ts), le reste lui donne le contexte sans rien redemander.
    const texte = [
      msg.question,
      '',
      '— Envoyé depuis Wash-E',
      `Page : ${pathname ?? ''}`,
      `Offre : ${offre}`,
      `À traiter par : ${msg.prenom} (c’est le prénom annoncé au laveur : signe la réponse ${msg.prenom})`,
      ...(msg.motif === 'direct'
        ? ['Message direct : le laveur a choisi de parler à l’équipe, sans passer par l’IA']
        : [`Wash-E a proposé : ${msg.propose.length ? msg.propose.join(' | ') : 'rien'}`]),
    ].join('\n')
    try {
      const res = await fetch('/api/support/questions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: texte }),
      })
      if (res.ok) return maj({ etat: 'envoye' })
      const donnees = await res.json().catch(() => null)
      maj({ etat: 'erreur', erreur: typeof donnees?.error === 'string' ? t(donnees.error) : undefined })
    } catch {
      maj({ etat: 'erreur' })
    }
  }

  const derniere = msgs.at(-1)
  const phrase = (motif: Motif, prenom: string): string => {
    switch (motif) {
      case 'sensible': return t('Ça, je ne peux pas le régler moi-même. Je passe ta demande à {prenom}, qui te répondra ici.', { prenom })
      case 'idee': return t('Bonne idée ! Je la transmets à {prenom}. Je ne peux pas te promettre de date.', { prenom })
      case 'ia': return t('Je passe ta question à {prenom} pour que tu aies une vraie réponse.', { prenom })
      case 'bug': return t('On dirait que quelque chose ne marche pas comme prévu. Je préviens {prenom} pour qu’il regarde.', { prenom })
      case 'connu': return t('Je préviens {prenom} pour que tu aies une réponse.', { prenom })
      case 'direct': return t('J’envoie ton message à l’équipe.')
      case 'non': return t('Pas de souci, je passe ta question à {prenom}.', { prenom })
      default: return t('Je n’ai rien trouvé qui corresponde. Je peux passer ta question à {prenom}.', { prenom })
    }
  }

  const conversation = (
    <>
      <Bulle de="wash">{t('Salut, moi c’est Wash-E. Pose-moi ta question, je connais toute l’appli.')}</Bulle>
      {msgs.map(m => {
        if (m.type === 'moi') return <Bulle key={m.id} de="moi">{m.texte}</Bulle>
        if (m.type === 'texte') return <Bulle key={m.id} de="wash">{m.texte}</Bulle>
        if (m.type === 'ecrit') return <Bulle key={m.id} de="wash"><span className="text-[color:var(--v2-color-gris)]">{t('Wash-E réfléchit…')}</span></Bulle>
        if (m.type === 'ia') {
          return (
            <div key={m.id} className="flex flex-col gap-2">
              <Bulle de="wash">
                <span className="block text-[14px] leading-relaxed whitespace-pre-line">
                  <TexteAvecLiens texte={m.texte} onLien={() => { if (!bureau) fermer() }} />
                </span>
              </Bulle>
              {m.avis && derniere?.id === m.id && (
                <div className="flex flex-col gap-2 pl-9">
                  <span className={`text-[13px] text-[color:var(--v2-color-gris)] ${corps}`}>{t('Ça répond à ta question ?')}</span>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={avisOui} className={PUCE} style={{ borderColor: 'var(--v2-color-accent)', color: 'var(--v2-color-accent)', background: 'var(--v2-color-surface)' }}>{t('Oui, merci')}</button>
                    <button type="button" onClick={avisNon} className={`${PUCE} text-[color:var(--v2-color-sur-accent)]`} style={{ borderColor: 'var(--v2-color-accent)', background: 'var(--v2-color-accent)' }}>{t('Non, ce n’est pas ça')}</button>
                  </div>
                </div>
              )}
            </div>
          )
        }
        if (m.type === 'reponse') {
          return (
            <div key={m.id} className="flex flex-col gap-2">
              <Bulle de="wash">
                <span className={`block text-[14.5px] ${corpsFort}`}>{t(m.reponse.entry.question)}</span>
                <span className="mt-1.5 block text-[14px] leading-relaxed">
                  <TexteAvecLiens texte={t(m.reponse.entry.answer)} onLien={() => { if (!bureau) fermer() }} />
                </span>
              </Bulle>
              {m.autres.length > 0 && (
                <div className="flex flex-col gap-1.5 pl-9">
                  <span className={`text-[12.5px] text-[color:var(--v2-color-gris)] ${corps}`}>{t('Voir aussi :')}</span>
                  {m.autres.map(r => (
                    <button key={r.entry.id} type="button" onClick={() => voirAussi(r)}
                      className={`min-h-11 rounded-[12px] border border-[color:var(--v2-filet-fort)] bg-[color:var(--v2-color-surface)] px-3 py-2 text-left text-[13.5px] text-[color:var(--v2-color-encre)] ${corpsFort}`}>
                      {t(r.entry.question)}
                    </button>
                  ))}
                </div>
              )}
              {m.avis && derniere?.id === m.id && (
                <div className="flex flex-col gap-2 pl-9">
                  <span className={`text-[13px] text-[color:var(--v2-color-gris)] ${corps}`}>{t('Ça répond à ta question ?')}</span>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={avisOui} className={PUCE} style={{ borderColor: 'var(--v2-color-accent)', color: 'var(--v2-color-accent)', background: 'var(--v2-color-surface)' }}>{t('Oui, merci')}</button>
                    <button type="button" onClick={avisNon} className={`${PUCE} text-[color:var(--v2-color-sur-accent)]`} style={{ borderColor: 'var(--v2-color-accent)', background: 'var(--v2-color-accent)' }}>{t('Non, ce n’est pas ça')}</button>
                  </div>
                </div>
              )}
            </div>
          )
        }
        return (
          <div key={m.id} className="flex flex-col gap-2">
            <Bulle de="wash">{m.etat === 'envoye'
              ? t('C’est envoyé. {prenom} te répond dans « Aide et assistance », et tu auras une notification.', { prenom: m.prenom })
              : phrase(m.motif, m.prenom)}</Bulle>
            {m.etat !== 'envoye' && (
              <div className="flex flex-col items-start gap-1.5 pl-9">
                <button type="button" disabled={m.etat === 'envoi'} onClick={() => envoyer(m)}
                  className={`min-h-11 rounded-full px-[18px] text-[14px] text-[color:var(--v2-color-sur-accent)] disabled:opacity-60 ${corpsFort}`} style={{ background: 'var(--v2-color-accent)' }}>
                  {m.etat === 'envoi' ? t('Envoi…') : t('Envoyer à {prenom}', { prenom: m.prenom })}
                </button>
                {m.etat === 'erreur' && (
                  <span role="alert" className={`text-[12.5px] text-[color:var(--v2-color-rouge)] ${corps}`}>{m.erreur ?? t('Impossible d’envoyer pour le moment. Réessaie dans un instant.')}</span>
                )}
              </div>
            )}
            {m.etat === 'envoye' && (
              <div className="pl-9">
                <Link href="/dashboard/assistance" onClick={() => { if (!bureau) fermer() }} className={`text-[13.5px] ${corpsFort}`} style={{ color: 'var(--v2-color-accent)' }}>
                  {t('Voir mes questions')}
                </Link>
              </div>
            )}
          </div>
        )
      })}
      <div ref={bas} />
    </>
  )

  function basculerDirect() {
    const vers = !direct
    setDirect(vers)
    ajouter({ id: nextId(), type: 'texte', texte: vers
      ? t('D’accord, tu écris directement à l’équipe, sans passer par moi. Dis-nous ce qui se passe, on te répond dans « Aide et assistance » et tu auras une notification.')
      : t('Me revoilà ! Pose-moi ta question.') })
    champ.current?.focus()
  }

  const entete = (
    <div className="flex shrink-0 items-center gap-3 px-4 py-3.5 text-[color:var(--v2-color-sur-accent)]" style={{ background: 'var(--v2-color-accent)', paddingTop: bureau ? undefined : 'calc(14px + env(safe-area-inset-top, 0px))' }}>
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white"><RobotWashE size={36} /></span>
      <div className="min-w-0 flex-1">
        <div className={`text-[16px] leading-tight ${corpsFort}`}>Wash-E</div>
        <div className={`text-[12px] leading-tight opacity-85 ${corps}`}>{direct ? t('Message direct à l’équipe') : t('Assistant WashBoard')}</div>
      </div>
      <button type="button" onClick={basculerDirect}
        className={`min-h-9 shrink-0 rounded-full border border-white/60 px-3 text-[12.5px] leading-tight ${corpsFort}`}>
        {direct ? t('Retour à Wash-E') : t('Parler à l’équipe')}
      </button>
      <button type="button" onClick={fermer} aria-label={t('Fermer')} className="flex h-11 w-11 items-center justify-center rounded-full">
        <X size={20} aria-hidden />
      </button>
    </div>
  )

  const pied = (
    <form
      onSubmit={e => { e.preventDefault(); poserQuestion(saisie) }}
      className="shrink-0 border-t border-[color:var(--v2-filet-fort)] bg-[color:var(--v2-color-surface)] px-3.5 pt-3"
      style={{ paddingBottom: bureau ? 12 : 'calc(12px + env(safe-area-inset-bottom, 0px))' }}
    >
      <div className="flex items-end gap-2.5">
        <textarea
          ref={champ}
          rows={1}
          enterKeyHint="send"
          onKeyDown={e => {
            // Entrée envoie (comme avant), Maj + Entrée va à la ligne ; pas d'envoi pendant la composition d'un accent.
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); poserQuestion(saisie) }
          }}
          value={saisie}
          onChange={e => setSaisie(e.target.value)}
          maxLength={direct ? MAX_MESSAGE_EQUIPE : 500}
          aria-label={t('Ta question')}
          placeholder={direct ? t('Écris ton message à l’équipe…') : t('Écris ta question…')}
          className={`block min-h-11 min-w-0 flex-1 resize-none rounded-[22px] border border-[color:var(--v2-filet-fort)] bg-[color:var(--v2-color-fond)] px-4 py-2.5 text-[16px] leading-[22px] [overflow-wrap:anywhere] text-[color:var(--v2-color-encre)] placeholder:text-[color:var(--v2-color-gris)] focus:outline-none focus:ring-2 focus:ring-[color:var(--v2-color-accent)]/40 ${corps}`}
        />
        <button type="submit" disabled={!saisie.trim()} aria-label={t('Envoyer')}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[color:var(--v2-color-sur-accent)] disabled:opacity-40" style={{ background: 'var(--v2-color-accent)' }}>
          <ArrowUp size={20} aria-hidden />
        </button>
      </div>
      <p className={`mt-2 text-[11.5px] leading-snug text-[color:var(--v2-color-gris)] ${corps}`}>
        {t('Wash-E peut se tromper. Pour un paiement ou ton compte, c’est l’équipe qui te répond.')}
      </p>
    </form>
  )

  return (
    <>
      <WashEStyles />
      {intro && <WashEIntro bureau={bureau} onFin={finIntro} />}

      {/* Pas sur « Aide et assistance » : le bouton y recouvrait le champ où l'on écrit à l'équipe (retour d'un laveur, 2026-12-23). Même raison dans « Mon équipe ». */}
      {lanceur && !intro && !panneau && !SANS_BULLE.includes(pathname ?? '') && (
        bureau ? (
          <button type="button" onClick={() => setPanneau(true)} aria-label={t('Ouvrir Wash-E, l’aide')}
            className="we-glisse fixed bottom-6 right-6 z-[40] flex items-center gap-2.5 rounded-full border border-[color:var(--v2-filet-fort)] bg-[color:var(--v2-color-surface)] py-2 pl-2.5 pr-5 shadow-[0_8px_24px_rgba(22,22,26,0.16)]">
            <RobotWashE size={44} />
            <span className="flex flex-col items-start text-left">
              <span className={`text-[15px] leading-tight text-[color:var(--v2-color-encre)] ${corpsFort}`}>Wash-E</span>
              <span className={`text-[12px] leading-tight text-[color:var(--v2-color-gris)] ${corps}`}>{t('Aide et support')}</span>
            </span>
          </button>
        ) : pathname === '/dashboard' ? (
          <BulleMobile onOuvrir={() => setPanneau(true)} label={t('Ouvrir Wash-E, l’aide')} />
        ) : null
      )}

      {panneau && (
        <div
          role="dialog"
          aria-label="Wash-E"
          className={bureau
            ? 'fixed bottom-6 right-6 z-[45] flex h-[min(560px,calc(100dvh-48px))] w-[380px] flex-col overflow-hidden rounded-[20px] border border-[color:var(--v2-filet-fort)] bg-[color:var(--v2-color-fond)] shadow-[0_18px_48px_rgba(22,22,26,0.22)]'
            : 'fixed inset-0 z-[60] flex flex-col bg-[color:var(--v2-color-fond)]'}
        >
          {entete}
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4" aria-live="polite">{conversation}</div>
          {pied}
        </div>
      )}
    </>
  )
}
