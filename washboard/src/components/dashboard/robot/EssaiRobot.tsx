'use client'

import { Fragment, useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'
import Link from 'next/link'
import { ArrowUp, Bot, ImagePlus, X } from 'lucide-react'
import { corps, corpsFort } from '@/components/dashboard/FeuilleV2'
import { useT } from '@/components/i18n/I18nProvider'
import { MAX_PHOTOS } from '@/lib/demandesDevis'
import { preparerPhoto } from '@/lib/photoDemande'
import { MAX_MESSAGE, robotSeTait, type DevisRobot, type Reprise, type TourRobot } from '@/lib/robot/regles'

// Le laveur joue le client. Bulles vertes à droite : ce qu'il écrit en tant que client, comme sur son propre WhatsApp.

const GRIS = 'text-[color:var(--v2-color-gris)]'
/** Les photos restent affichées depuis l'appareil ; le serveur, lui, ne reçoit que leur nombre. */
type TourEssai = TourRobot & { apercus?: string[] }
type Photo = { fichier: File; apercu: string }
const IDEES = ['Bonjour, c’est combien pour un lavage complet ?', 'Vous avez de la place samedi ?', 'Vous faites les plafonniers en tissu ?', 'Je voudrais un devis pour mon canapé.']

/** Les adresses deviennent des liens, *gras* devient gras : ce que WhatsApp affiche. */
function Texte({ texte }: { texte: string }) {
  return <span className="whitespace-pre-line [overflow-wrap:anywhere]">{texte.split(/(https?:\/\/\S+|\*[^*\n]+\*)/g).map((m, i) =>
    m.startsWith('http') ? <a key={i} href={m} target="_blank" rel="noopener noreferrer" className="underline">{m}</a> : /^\*.+\*$/.test(m) ? <strong key={i} className={corpsFort}>{m.slice(1, -1)}</strong> : m)}</span>
}

/** `relancer` : le laveur a répondu, le robot revient vers le client. `false` si ce client n'est plus dans l'essai. */
export type CommandeEssai = { relancer: (r: Reprise) => boolean }

export default function EssaiRobot({ nom, actif, onTransmis, ref }: { nom: string; actif: boolean; onTransmis: () => void; ref?: Ref<CommandeEssai> }) {
  const t = useT()
  const [tours, setTours] = useState<TourEssai[]>([])
  /** La même liste, lisible pendant qu'une réponse est en route. */
  const aJour = useRef<TourEssai[]>([])
  const poser = (suite: TourEssai[]) => { aJour.current = suite; setTours(suite) }
  /** Une seule réponse à la fois : la relance attend celle qui s'écrit. */
  const enRoute = useRef<Promise<void>>(Promise.resolve())
  const derniere = useRef<Reprise | undefined>(undefined)
  const cadre = useRef<HTMLElement>(null)
  const [saisie, setSaisie] = useState('')
  const [ecrit, setEcrit] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  /** « Répondre moi-même » : le prochain message part en tant que laveur. */
  const [laveur, setLaveur] = useState(false)
  const liste = useRef<HTMLDivElement>(null)
  /** Range les photos et la demande de devis ensemble. Une réponse qui arrive après « Recommencer » est jetée. */
  const conversation = useRef('')
  const [photos, setPhotos] = useState<Photo[]>([])
  const [envoi, setEnvoi] = useState(false)
  const choix = useRef<HTMLInputElement>(null)
  const aRendre = useRef<string[]>([])
  useEffect(() => () => aRendre.current.forEach(u => URL.revokeObjectURL(u)), [])
  const seTait = robotSeTait(tours)

  useEffect(() => { liste.current?.scrollTo({ top: liste.current.scrollHeight }) }, [tours.length, ecrit, erreur])

  async function demander(suite: TourEssai[], reprise?: Reprise) {
    derniere.current = reprise
    const celle = conversation.current
    setEcrit(true); setErreur(null)
    try {
      const r = await fetch('/api/robot/essai', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tours: suite.map(({ apercus: _, ...m }) => m), reprise, conversation: celle }) })
      const j = await r.json().catch(() => null) as { texte?: string; transmis?: string; remplace?: string; horsZone?: string; devis?: DevisRobot; error?: string } | null
      if (j?.transmis) onTransmis()
      if (celle !== conversation.current) return
      if (!r.ok) setErreur(j?.error ?? 'Le robot n’a pas réussi à répondre. Réessayez.')
      else if (j?.texte) poser([...suite, { de: 'robot', texte: j.texte, ...(j.transmis ? { transmis: j.transmis } : {}), ...(j.remplace ? { remplace: j.remplace } : {}), ...(j.horsZone !== undefined ? { horsZone: j.horsZone } : {}), ...(j.devis ? { devis: j.devis } : {}), ...(reprise ? { reprise } : {}) }])
    } catch { if (celle === conversation.current) setErreur('Connexion impossible. Réessayez.') } finally { if (celle === conversation.current) setEcrit(false) }
  }
  async function joindre(fichiers: File[]) {
    const celle = conversation.current
    setErreur(fichiers.length > MAX_PHOTOS - photos.length ? 'Six photos au maximum.' : null); setEnvoi(true)
    // L'une après l'autre : six photos décodées en même temps font tomber l'onglet sur un téléphone modeste.
    for (const fichier of fichiers.slice(0, MAX_PHOTOS - photos.length)) {
      const pret = await preparerPhoto(fichier)
      if (celle !== conversation.current) return
      if (!pret) { setErreur('Une photo n’a pas pu être lue. Essayez-en une autre.'); continue }
      const apercu = URL.createObjectURL(pret)
      aRendre.current.push(apercu)
      setPhotos(l => [...l, { fichier: pret, apercu }])
    }
    setEnvoi(false)
  }
  /** `true` : les photos sont rangées chez le laveur. */
  async function deposer(): Promise<boolean> {
    const f = new FormData(), celle = conversation.current
    f.set('conversation', celle)
    photos.forEach(p => f.append('photos', p.fichier))
    setEnvoi(true); setErreur(null)
    try {
      const r = await fetch('/api/robot/photos', { method: 'POST', body: f })
      if (celle !== conversation.current) return false
      if (!r.ok) setErreur(((await r.json().catch(() => null)) as { error?: string } | null)?.error ?? 'Impossible d’envoyer vos photos. Réessayez.')
      return r.ok
    } catch { if (celle === conversation.current) setErreur('Connexion impossible. Réessayez.'); return false } finally { if (celle === conversation.current) setEnvoi(false) }
  }
  async function envoyer(texte: string) {
    const propre = texte.trim(), jointes = laveur ? [] : photos
    if ((!propre && !jointes.length) || ecrit || envoi) return
    conversation.current ||= crypto.randomUUID()
    if (jointes.length && !await deposer()) return
    const suite: TourEssai[] = [...aJour.current, { de: laveur ? 'laveur' : 'client', texte: propre, ...(jointes.length ? { photos: jointes.length, apercus: jointes.map(p => p.apercu) } : {}) }]
    poser(suite); setSaisie(''); setLaveur(false); if (jointes.length) setPhotos([])
    if (!laveur && !seTait && actif) enRoute.current = demander(suite)
  }
  useImperativeHandle(ref, () => ({ relancer(r) {
    if (!actif || robotSeTait(aJour.current) || !aJour.current.some(m => m.transmis === r.question)) return false
    const celle = conversation.current
    enRoute.current = enRoute.current.then(() => (celle === conversation.current ? demander(aJour.current, r) : undefined))
    cadre.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    return true
  } }))
  function recommencer() { conversation.current = crypto.randomUUID(); poser([]); setPhotos([]); setEnvoi(false); setErreur(null); setEcrit(false); setLaveur(false) }

  const invite = t(laveur ? 'Votre réponse au client' : 'Écrivez comme un client')
  return <section ref={cadre} aria-label={t('Essayer mon robot')} className="overflow-hidden rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet-fort)] bg-[color:var(--v2-color-fond)]">
    <header className="flex items-center gap-2.5 px-3.5 py-2.5 text-white" style={{ background: '#075E54' }}>
      <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/20"><Bot size={20} /></span>
      <div className="min-w-0 flex-1">
        <h2 className={`truncate text-[15.5px] leading-tight ${corpsFort}`}>{nom}</h2>
        <p role="status" className={`truncate text-[12.5px] leading-tight ${corps}`}>{envoi ? t('Envoi des photos…') : ecrit ? t('écrit…') : t('Essai : vous êtes le client')}</p>
      </div>
      {tours.length > 0 && <button type="button" onClick={recommencer} className={`min-h-11 shrink-0 text-[13px] ${corpsFort} underline underline-offset-4`}>{t('Recommencer')}</button>}
    </header>

    <div ref={liste} aria-live="polite" className="flex h-[min(56vh,460px)] flex-col gap-2.5 overflow-y-auto overscroll-contain px-3 py-3.5">
      {!actif && <p className={`rounded-[12px] bg-[color:var(--v2-filet)] px-3 py-2.5 text-[14px] leading-snug ${corps}`}>{t('Le robot est éteint : il ne répond à personne. Allumez-le pour l’essayer.')}</p>}
      {tours.length === 0 && actif && <div className="flex flex-col items-end gap-2">
        <p className={`w-full pb-1 text-[14px] leading-snug ${corps} ${GRIS}`}>{t('Posez une question comme le ferait un client. Essayez aussi de le piéger.')}</p>
        {IDEES.map(x => <button key={x} type="button" onClick={() => void envoyer(t(x))} className={`min-h-11 rounded-[22px] border bg-[color:var(--v2-color-surface)] px-4 py-2 text-left text-[14.5px] leading-snug ${corpsFort}`} style={{ borderColor: 'var(--v2-color-accent)', color: 'var(--v2-color-accent)' }}>{t(x)}</button>)}
      </div>}
      {tours.map((m, i) => <Fragment key={i}>
        <div className={`max-w-[86%] px-3 py-2 text-[15px] leading-[1.42] ${corps} ${m.de === 'client' ? 'self-end rounded-[14px_14px_4px_14px] text-[#0B141A]' : 'self-start rounded-[4px_14px_14px_14px] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)]'}`} style={m.de === 'client' ? { background: '#D9FDD3' } : undefined}>
          {m.de === 'laveur' && <span className={`block text-[12.5px] ${corpsFort} ${GRIS}`}>{t('Vous')}</span>}
          {/* eslint-disable-next-line @next/next/no-img-element -- aperçus gardés sur l'appareil */}
          {m.apercus && <span className={`grid gap-1 ${m.apercus.length > 1 ? 'grid-cols-2' : ''} ${m.texte ? 'mb-1.5' : ''}`}>{m.apercus.map((u, n) => <img key={u} src={u} alt={t('Photo {n}', { n: n + 1 })} className="aspect-square w-full max-w-[220px] rounded-[10px] object-cover" />)}</span>}
          {m.texte && <Texte texte={m.texte} />}
        </div>
        {m.transmis && <p className={`self-center px-2 text-center text-[12.5px] leading-snug ${corps} ${GRIS}`}>{t('Vous êtes prévenu : {question}', { question: m.transmis })}</p>}
        {m.devis && <p role="status" className={`self-center px-2 text-center text-[12.5px] leading-snug ${corps} ${GRIS}`}>{t(m.devis.nouvelle ? 'Demande de devis créée.' : 'Demande de devis complétée.')} <Link href={`/dashboard/chiffres/documents?demande=${m.devis.id}`} className={`inline-flex min-h-11 items-center underline underline-offset-4 ${corpsFort} text-[color:var(--v2-color-accent)]`}>{t('Voir la demande')}</Link></p>}
        {m.de === 'laveur' && <p className={`self-center px-2 text-center text-[12.5px] leading-snug ${corps} ${GRIS}`}>{t('Vous avez pris la main : le robot se tait dans cette conversation.')}</p>}
      </Fragment>)}
      {erreur && <p role="alert" className={`text-[14px] ${corps}`} style={{ color: 'var(--v2-color-rouge)' }}>{t(erreur)} <button type="button" onClick={() => { enRoute.current = demander(aJour.current, derniere.current) }} className={`min-h-11 underline ${corpsFort}`}>{t('Réessayer')}</button></p>}
    </div>

    <form onSubmit={e => { e.preventDefault(); void envoyer(saisie) }} className="border-t border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)] px-3 pb-2 pt-3">
      {photos.length > 0 && !laveur && <ul className="mb-2.5 flex flex-wrap gap-2">{photos.map((p, i) => <li key={p.apercu} className="relative">
        {/* eslint-disable-next-line @next/next/no-img-element -- aperçu gardé sur l'appareil */}
        <img src={p.apercu} alt={t('Photo {n}', { n: i + 1 })} className="h-16 w-16 rounded-[10px] object-cover" />
        <button type="button" disabled={envoi} onClick={() => setPhotos(l => l.filter(x => x !== p))} aria-label={t('Retirer la photo {n}', { n: i + 1 })} className="absolute -right-2 -top-2 flex h-11 w-11 items-start justify-end"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-black/70 text-white"><X size={14} aria-hidden /></span></button>
      </li>)}</ul>}
      <div className="flex items-end gap-2">
        {!laveur && <>
          <input ref={choix} type="file" accept="image/*" multiple hidden onChange={e => { const f = [...(e.target.files ?? [])]; e.target.value = ''; if (f.length) void joindre(f) }} />
          <button type="button" disabled={!actif || envoi || photos.length >= MAX_PHOTOS} onClick={() => choix.current?.click()} aria-label={t('Joindre des photos')} className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[color:var(--v2-filet-fort)] ${GRIS} disabled:opacity-40`}><ImagePlus size={20} strokeWidth={1.8} aria-hidden /></button>
        </>}
        <textarea rows={1} value={saisie} maxLength={MAX_MESSAGE} enterKeyHint="send" aria-label={invite} placeholder={invite} onChange={e => setSaisie(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void envoyer(saisie) } }}
          className={`block min-h-11 min-w-0 flex-1 resize-none rounded-[22px] border border-[color:var(--v2-filet-fort)] bg-[color:var(--v2-color-fond)] px-4 py-2.5 text-[16px] leading-[22px] placeholder:text-[color:var(--v2-color-gris)] focus:outline-none focus:ring-2 focus:ring-[color:var(--v2-color-accent)]/40 ${corps}`} />
        <button type="submit" disabled={(!saisie.trim() && (laveur || !photos.length)) || ecrit || envoi} aria-label={t('Envoyer')} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[color:var(--v2-color-sur-accent)] disabled:opacity-40" style={{ background: 'var(--v2-color-accent)' }}><ArrowUp size={20} aria-hidden /></button>
      </div>
      {tours.length > 0 && !seTait && <button type="button" aria-pressed={laveur} onClick={() => setLaveur(!laveur)} className={`min-h-11 text-[13.5px] ${corpsFort} text-[color:var(--v2-color-accent)]`}>{t(laveur ? 'Redevenir le client' : 'Répondre moi-même')}</button>}
    </form>
  </section>
}
