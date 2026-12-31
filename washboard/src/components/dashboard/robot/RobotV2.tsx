'use client'

import { useRouter } from 'next/navigation'
import { useRef, useState } from 'react'
import { Phone } from 'lucide-react'
import { BOUTON, CHAMP, ETIQUETTE, PRESSION, corps, corpsFort, titre } from '@/components/dashboard/FeuilleV2'
import ListeReglagesV2, { type ReglagesListeProps } from '@/components/dashboard/ListeReglagesV2'
import { Interrupteur } from '@/components/dashboard/PrestationsUiV2'
import RetourV2 from '@/components/dashboard/RetourV2'
import { useT } from '@/components/i18n/I18nProvider'
import { useGrandEcran } from '@/hooks/useGrandEcran'
import { MAX_QUESTION, MAX_REPONSE, type QuestionRobot } from '@/lib/robot/regles'
import { PAIEMENT_ROBOT_OUVERT, PRIX_ROBOT } from '@/lib/robot/ouverture'
import type { EtatRobot } from '@/lib/robot/stockage'
import EssaiRobot, { type CommandeEssai } from './EssaiRobot'

// « Mon robot » : il répond aux clients avec ce que le laveur a rempli dans WashBoard, et lui passe la main quand il ne sait pas.

const GRIS = 'text-[color:var(--v2-color-gris)]'
const CARTE = 'rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)] p-4'
const ZONE = CHAMP.replace('h-11', 'min-h-[84px] py-2.5 leading-snug')

export default function RobotV2({ nom, etat, liste }: { nom: string; etat: EtatRobot; liste: ReglagesListeProps }) {
  const t = useT()
  const router = useRouter()
  const grandEcran = useGrandEcran()
  const [actif, setActif] = useState(etat.actif)
  const [enCours, setEnCours] = useState<string | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const [ajout, setAjout] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const essai = useRef<CommandeEssai>(null)

  async function appeler(cle: string, url: string, methode: string, corpsJson?: unknown): Promise<boolean> {
    setEnCours(cle); setErreur(null)
    try {
      const r = await fetch(url, { method: methode, ...(corpsJson ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpsJson) } : {}) })
      if (!r.ok) { setErreur((await r.json().catch(() => null))?.error ?? 'Enregistrement impossible. Réessayez.'); return false }
      router.refresh()
      return true
    } catch { setErreur('Connexion impossible. Réessayez.'); return false } finally { setEnCours(null) }
  }
  /** Le laveur répond : la question est réglée (et retenue s'il le veut), puis le robot revient vers le client qui attend. */
  async function repondre(q: QuestionRobot, reponse: string, retenir: string | null) {
    setNote(null)
    if (!await appeler(q.id, '/api/robot/questions', 'PATCH', { id: q.id, ...(retenir ? { question: retenir, reponse } : {}) })) return
    if (!essai.current?.relancer({ question: q.question, reponse })) setNote('Cette conversation n’est plus dans l’essai : le robot n’a pas pu envoyer votre réponse.')
  }
  async function basculer() {
    if (await appeler('actif', '/api/robot', 'PUT', { actif: !actif })) setActif(!actif)
  }

  const contenu = <div className={grandEcran ? 'text-[color:var(--v2-color-encre)] [font-family:var(--font-archivo)]' : 'max-w-3xl mx-auto -mx-3 sm:-mx-4 -mt-6 px-3 sm:px-4 pt-3 pb-6 bg-[color:var(--v2-color-fond)] text-[color:var(--v2-color-encre)] [font-family:var(--font-archivo)]'}>
    <div className="flex items-center gap-1 pb-4">
      <RetourV2 href="/dashboard/parametres/outils" label={t('Mes outils')} ariaLabel={t('Retour à {ecran}', { ecran: t('Mes outils') })} />
      <div className="min-w-0 flex-1">
        <h1 className={`text-[24px] leading-none ${titre}`}>{t('Mon robot')}</h1>
        <p className={`mt-1.5 text-[13px] ${corps} ${GRIS}`}>{t('Il répond à vos clients pendant que vous lavez.')}</p>
      </div>
    </div>
    {erreur && <p role="alert" className={`mb-3 text-[14px] ${corps}`} style={{ color: 'var(--v2-color-rouge)' }}>{t(erreur)}</p>}

    <div className={grandEcran ? 'grid grid-cols-[minmax(0,1fr)_minmax(340px,420px)] items-start gap-5' : 'flex flex-col gap-6'}>
      <div className={grandEcran ? 'flex min-w-0 flex-col gap-6' : 'contents'}>
        <section className={`${CARTE} ${grandEcran ? '' : 'order-1'}`}>
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className={`text-[16px] leading-tight ${corpsFort}`}>{actif ? t('Robot allumé') : t('Robot éteint')}</p>
              <p className={`mt-1 text-[13.5px] leading-snug ${corps} ${GRIS}`}>{t('Il se sert de vos prestations, vos prix, vos horaires et votre zone. Quand il ne sait pas, il vous prévient.')}</p>
            </div>
            <Interrupteur actif={actif} enCours={enCours === 'actif'} verrouille={!etat.pret} libelle={t('Allumer le robot')} onClick={() => void basculer()} />
          </div>
          <p className={`mt-3 border-t border-[color:var(--v2-filet)] pt-3 text-[13.5px] leading-snug ${corps}`}><span className={corpsFort}>{t('WhatsApp n’est pas encore relié.')}</span> {t('Pour l’instant, le robot ne répond que dans l’essai.')}</p>
          <Location />
        </section>

        <section className={grandEcran ? '' : 'order-3'} aria-labelledby="robot-rappeler">
          <h2 id="robot-rappeler" className={`mb-2.5 text-[17px] leading-tight ${titre}`}>{t('Questions en attente')}{etat.enAttente.length > 0 && ` · ${etat.enAttente.length}`}</h2>
          {note && <p role="status" className={`mb-2.5 text-[14px] leading-snug ${corps}`}>{t(note)}</p>}
          {etat.enAttente.length === 0 ? <p className={`text-[14px] ${corps} ${GRIS}`}>{t('Personne n’attend de réponse.')}</p>
            : <ul className="flex flex-col gap-2.5">{etat.enAttente.map(q => <Question key={q.id} q={q} occupe={enCours === q.id} onRegler={() => void appeler(q.id, '/api/robot/questions', 'PATCH', { id: q.id })} onRepondre={(reponse, retenir) => repondre(q, reponse, retenir)} />)}</ul>}
        </section>

        <section className={grandEcran ? '' : 'order-4'} aria-labelledby="robot-appris">
          <h2 id="robot-appris" className={`text-[17px] leading-tight ${titre}`}>{t('Ce que vous lui avez appris')}</h2>
          <p className={`mb-2.5 mt-1 text-[13px] leading-snug ${corps} ${GRIS}`}>{t('Il connaît déjà vos prestations et vos prix. Ajoutez ici le reste.')}</p>
          {etat.apprises.length > 0 && <ul className={`${CARTE} mb-2.5 divide-y divide-[color:var(--v2-filet)] !py-0`}>
            {etat.apprises.map(a => <li key={a.id} className="flex items-start gap-3 py-3">
              <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                <p className={`text-[14.5px] leading-snug ${corpsFort}`}>{a.question}</p>
                <p className={`mt-0.5 whitespace-pre-line text-[14px] leading-snug ${corps}`}>{a.reponse}</p>
              </div>
              <button type="button" disabled={enCours === a.id} onClick={() => void appeler(a.id, `/api/robot/questions?id=${a.id}`, 'DELETE')} className={`min-h-11 shrink-0 text-[13.5px] ${corpsFort} ${GRIS} underline underline-offset-4 disabled:opacity-50`}>{t('Supprimer')}</button>
            </li>)}
          </ul>}
          {ajout ? <Apprendre occupe={enCours === 'ajout'} onAnnuler={() => setAjout(false)} onEnregistrer={async (question, reponse) => { if (await appeler('ajout', '/api/robot/questions', 'POST', { question, reponse })) setAjout(false) }} />
            : <button type="button" disabled={!etat.pret} onClick={() => setAjout(true)} className={`${BOUTON} w-full border border-[color:var(--v2-filet-fort)]`} style={PRESSION}>{t('Lui apprendre une réponse')}</button>}
        </section>
      </div>
      <div className={grandEcran ? 'sticky top-5' : 'order-2'}><EssaiRobot ref={essai} nom={nom} actif={actif} onTransmis={() => router.refresh()} /></div>
    </div>
  </div>

  if (!grandEcran) return contenu
  return <div className="flex flex-col gap-5">
    <div className="w-full"><ListeReglagesV2 {...liste} selection="outils" /></div>
    <div className="min-w-0 flex-1">{contenu}</div>
  </div>
}

/** Le prix de la location. Tant que le paiement est fermé, le bouton explique pourquoi et n'ouvre pas PayPal. */
function Location() {
  const t = useT()
  const [ferme, setFerme] = useState(false)
  const bouton = `mt-3 flex min-h-11 w-full items-center justify-center rounded-[var(--v2-radius-bouton)] px-3 py-2 text-center text-[14.5px] text-white ${corpsFort} transition-transform active:scale-[.98]`
  const texte = t('PayPal — {prix} € par mois', { prix: PRIX_ROBOT })
  return <div className="mt-3 border-t border-[color:var(--v2-filet)] pt-3">
    <p className={`text-[15px] leading-tight ${corpsFort}`}>{t('Louer le robot')}</p>
    <p className={`mt-1 text-[13.5px] leading-snug ${corps} ${GRIS}`}>{t('En plus de votre abonnement WashBoard. Vous l’arrêtez quand vous voulez, sans toucher au reste.')}</p>
    {PAIEMENT_ROBOT_OUVERT ? <a href={`https://paypal.me/WashBoardSAAS/${PRIX_ROBOT}`} target="_blank" rel="noopener noreferrer" className={bouton} style={{ background: '#003087' }}>{texte}</a>
      : <button type="button" onClick={() => setFerme(true)} className={bouton} style={{ background: '#003087' }}>{texte}</button>}
    {ferme && <p role="status" className={`mt-2 text-[13.5px] leading-snug ${corps}`}>{t('Rien à payer pour l’instant : l’essai est gratuit tant que WhatsApp n’est pas relié.')}</p>}
  </div>
}

function Question({ q, occupe, onRegler, onRepondre }: { q: QuestionRobot; occupe: boolean; onRegler: () => void; onRepondre: (reponse: string, retenir: string | null) => Promise<void> }) {
  const t = useT()
  const [ouvert, setOuvert] = useState(false)
  return <li className={CARTE}>
    <p className={`text-[13px] ${corps} ${GRIS}`}>{q.essai ? t('Essai') : q.client ?? q.telephone ?? t('Client')}</p>
    <p className={`mt-0.5 text-[15px] leading-snug [overflow-wrap:anywhere] ${corpsFort}`}>{q.question}</p>
    {ouvert ? <div className="mt-3"><Repondre question={q.question} occupe={occupe} onAnnuler={() => setOuvert(false)} onEnvoyer={onRepondre} /></div>
      : <div className="mt-3 flex flex-wrap gap-2">
        {q.telephone && <a href={`tel:${q.telephone}`} className={`${BOUTON} flex-1 gap-2 sm:flex-none border border-[color:var(--v2-filet-fort)]`} style={PRESSION}><Phone size={16} aria-hidden />{t('Appeler')}</a>}
        <button type="button" onClick={() => setOuvert(true)} className={`${BOUTON} order-first w-full sm:order-none sm:w-auto text-[color:var(--v2-color-sur-accent)]`} style={{ ...PRESSION, background: 'var(--v2-color-accent)' }}>{t('Répondre au client')}</button>
        <button type="button" disabled={occupe} onClick={onRegler} className={`${BOUTON} flex-1 sm:flex-none border border-[color:var(--v2-filet-fort)]`} style={PRESSION}>{t('C’est réglé')}</button>
      </div>}
  </li>
}

function Repondre({ question: depart, occupe, onAnnuler, onEnvoyer }: { question: string; occupe: boolean; onAnnuler: () => void; onEnvoyer: (reponse: string, retenir: string | null) => Promise<void> }) {
  const t = useT()
  const [reponse, setReponse] = useState('')
  const [retenir, setRetenir] = useState(true)
  const [question, setQuestion] = useState(depart)
  return <form onSubmit={e => { e.preventDefault(); void onEnvoyer(reponse.trim(), retenir ? question.trim() : null) }}>
    <label className="block"><span className={ETIQUETTE}>{t('Votre réponse au client')}</span><textarea required maxLength={MAX_REPONSE} value={reponse} onChange={e => setReponse(e.target.value)} className={ZONE} /></label>
    <p className={`mt-1.5 text-[13px] leading-snug ${corps} ${GRIS}`}>{t('Le robot l’envoie au client avec ses mots, puis continue la conversation.')}</p>
    <label className="mt-2 flex min-h-11 cursor-pointer items-center gap-3">
      <input type="checkbox" checked={retenir} onChange={e => setRetenir(e.target.checked)} className="h-5 w-5 shrink-0" style={{ accentColor: 'var(--v2-color-accent)' }} />
      <span className="min-w-0"><span className={`block text-[14.5px] leading-snug ${corpsFort}`}>{t('Retenir pour les prochains clients')}</span><span className={`block text-[13px] leading-snug ${corps} ${GRIS}`}>{t('Décochez si votre réponse ne vaut que pour ce client, comme un horaire.')}</span></span>
    </label>
    {retenir && <label className="mt-2 block"><span className={ETIQUETTE}>{t('Quand un client demande')}</span><textarea required maxLength={MAX_QUESTION} value={question} onChange={e => setQuestion(e.target.value)} className={ZONE} /></label>}
    <div className="mt-3 flex gap-2">
      <button type="submit" disabled={occupe || !reponse.trim() || (retenir && !question.trim())} className={`${BOUTON} flex-1 text-[color:var(--v2-color-sur-accent)]`} style={{ ...PRESSION, background: 'var(--v2-color-accent)' }}>{t('Envoyer au client')}</button>
      <button type="button" onClick={onAnnuler} className={`${BOUTON} border border-[color:var(--v2-filet-fort)]`} style={PRESSION}>{t('Annuler')}</button>
    </div>
  </form>
}

function Apprendre({ occupe, onAnnuler, onEnregistrer }: { occupe: boolean; onAnnuler: () => void; onEnregistrer: (question: string, reponse: string) => Promise<void> }) {
  const t = useT()
  const [question, setQuestion] = useState('')
  const [reponse, setReponse] = useState('')
  return <form className={CARTE} onSubmit={e => { e.preventDefault(); void onEnregistrer(question.trim(), reponse.trim()) }}>
    <label className="block"><span className={ETIQUETTE}>{t('Quand un client demande')}</span><textarea required maxLength={MAX_QUESTION} value={question} onChange={e => setQuestion(e.target.value)} placeholder={t('Est-ce que vous faites les plafonniers en tissu ?')} className={ZONE} /></label>
    <label className="mt-3 block"><span className={ETIQUETTE}>{t('Le robot répond')}</span><textarea required maxLength={MAX_REPONSE} value={reponse} onChange={e => setReponse(e.target.value)} placeholder={t('Oui, à partir de 60 €, selon l’état du tissu.')} className={ZONE} /></label>
    <div className="mt-3 flex gap-2">
      <button type="submit" disabled={occupe || !question.trim() || !reponse.trim()} className={`${BOUTON} flex-1 text-[color:var(--v2-color-sur-accent)]`} style={{ ...PRESSION, background: 'var(--v2-color-accent)' }}>{t('Enregistrer')}</button>
      <button type="button" onClick={onAnnuler} className={`${BOUTON} border border-[color:var(--v2-filet-fort)]`} style={PRESSION}>{t('Annuler')}</button>
    </div>
  </form>
}
