'use client'

import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { ChevronDown, Download } from 'lucide-react'
import type { Availability } from '@/types'
import { LIBELLE_RYTHME, euros, type Papier, type Rythme, type StatutContrat } from '@/lib/contrats'
import { useLocale, useT } from '@/components/i18n/I18nProvider'
import StepSlot from '@/components/booking/StepSlot'
import type { ExistingBooking, UnavailabilityItem } from '@/components/booking/creneauxCommuns'
import LireEtSigner, { CARTE_CLIENT } from './LireEtSigner'
import PapierContrat from './PapierContrat'
import '@/components/booking/booking.css'

// Page du client, depuis le lien signé : signer le contrat reçu, puis voir ses lavages, en déplacer un, en sauter un, ou tout arrêter.

export type LavageClient = { id: string; debut: string; modifiable: boolean }
type Props = {
  id: string; jeton: string; accent: string; statut: StatutContrat; fini: boolean; particulier: boolean
  nom: string; prestation: string; rythme: Rythme; prix: number; forfait: boolean; adresse: string; dureeMinutes: number
  papier: Papier; signature: string | null; signeNom: string | null; fin: string | null; arretEnLigne: boolean
  lavages: LavageClient[]; aVenir: string[]
  laveur: { id: string; name: string; telephone: string | null; reservationJourMeme: boolean; equipe: number; fuseau: string }
  availabilities: Availability[]
}
type Dispos = { bookings: ExistingBooking[]; unavailabilities: UnavailabilityItem[] }

const CLAIR = 'min-h-11 rounded-xl border border-zinc-300 dark:border-zinc-700 text-sm font-semibold disabled:opacity-50'
const NOIR = 'min-h-11 rounded-xl bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 text-sm font-semibold disabled:opacity-50'

export default function ContratClient(p: Props) {
  const { id, jeton, accent, laveur } = p
  const t = useT()
  const loc = useLocale()
  const router = useRouter()
  const [statut, setStatut] = useState(p.statut)
  const [vientDeSigner, setVientDeSigner] = useState(false)
  const [question, setQuestion] = useState<string | null>(null)
  const [deplacer, setDeplacer] = useState<string | null>(null)
  const [voir, setVoir] = useState(false)
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)

  async function agir(corps: Record<string, unknown>): Promise<boolean> {
    if (envoi) return false
    setEnvoi(true)
    setErreur(null)
    try {
      const res = await fetch(`/api/contrat-client/${id}?j=${encodeURIComponent(jeton)}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) })
      const json = await res.json().catch(() => null) as { error?: string } | null
      if (!res.ok) throw new Error(json?.error)
      setQuestion(null)
      setDeplacer(null)
      router.refresh()
      return true
    } catch (e) {
      setErreur(e instanceof Error && e.message && !(e instanceof TypeError) ? t(e.message) : t('L’envoi n’a pas abouti. Vérifiez votre connexion et réessayez.'))
      return false
    } finally {
      setEnvoi(false)
    }
  }

  const contact = laveur.telephone ? t('Contactez {name} au {phone}.', { name: laveur.name, phone: laveur.telephone }) : t('Contactez directement {name}.', { name: laveur.name })
  const alerte = erreur && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">{erreur}</p>

  if (statut === 'refuse') return <div className={`wb-booking text-center ${CARTE_CLIENT}`}>
    <h2 className="text-xl font-bold" role="status">{t('Vous avez refusé ce contrat')}</h2>
    <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">{t('{name} est prévenu. Vous avez changé d’avis ?', { name: laveur.name })} {contact}</p>
  </div>

  if (statut === 'envoye') return <div className="wb-booking flex flex-col gap-2.5">
    <LireEtSigner papier={p.papier} nom={p.nom} nomModifiable bouton={t('Signer le contrat')} accent={accent} envoi={envoi && question === null} erreur={question ? null : erreur}
      onSigner={s => void agir({ action: 'signer', ...s }).then(ok => { if (ok) { setStatut('actif'); setVientDeSigner(true); window.scrollTo({ top: 0 }) } })}>
      {question === 'refus'
        ? <Confirmer titre={t('Refuser ce contrat ?')} texte={t('{name} sera prévenu.', { name: laveur.name })} oui={t('Oui, refuser')} envoi={envoi} onRetour={() => setQuestion(null)} onOui={() => void agir({ action: 'refuser' }).then(ok => { if (ok) setStatut('refuse') })}>{alerte}</Confirmer>
        : <button type="button" onClick={() => { setErreur(null); setQuestion('refus') }} className="min-h-11 text-sm text-zinc-500 underline underline-offset-2 dark:text-zinc-400">{t('Refuser ce contrat')}</button>}
    </LireEtSigner>
  </div>

  const arrete = statut === 'arrete' || p.fini
  const jour = (iso: string) => new Date(iso).toLocaleDateString(loc, { timeZone: laveur.fuseau, weekday: 'long', day: 'numeric', month: 'long' })
  const heure = (iso: string) => new Date(iso).toLocaleTimeString(loc, { timeZone: laveur.fuseau, hour: '2-digit', minute: '2-digit' })
  // Juste après la signature, le serveur pose encore les lavages : les dates prévues tiennent lieu de liste.
  const prevues = p.lavages.length === 0 && !arrete
  const enDeplacement = p.lavages.find(l => l.id === deplacer)

  return <div className="wb-booking flex flex-col gap-2.5" style={{ '--booking-accent': accent } as React.CSSProperties}>
    {vientDeSigner && <p role="status" className="rounded-2xl bg-emerald-50 p-4 text-sm font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">{t('Contrat signé, merci ! Il vous est envoyé par e-mail.')}</p>}
    <section className={CARTE_CLIENT}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="wb-booking-title mb-1!">{p.particulier ? t('Mon abonnement') : t('Mon contrat')}</h2>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">{p.prestation}<br />{t(LIBELLE_RYTHME[p.rythme])}, {p.forfait ? t('{prix} par mois', { prix: euros(p.prix) }) : t('{prix} par lavage', { prix: euros(p.prix) })}</p>
        </div>
        <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${arrete ? 'bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300' : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-400'}`}>{arrete ? (p.fini ? t('Terminé') : t('Arrêté')) : t('Actif')}</span>
      </div>
      {(p.lavages.length > 0 || prevues) && <ul className="mt-4 divide-y divide-zinc-200 dark:divide-zinc-800">
        {prevues && p.aVenir.map(d => <li key={d} className="py-3.5"><Date1 jour={jour(d)} heure={heure(d)} /></li>)}
        {p.lavages.map((l, i) => <li key={l.id} className="py-3.5">
          <Date1 jour={jour(l.debut)} heure={heure(l.debut)} />
          {!arrete && l.modifiable && (question === l.id
            ? <div className="mt-3"><Confirmer nu titre={t('Sauter ce lavage ?')} texte={p.particulier ? t('Votre abonnement continue avec le lavage suivant.') : t('Le contrat continue avec le lavage suivant.')} oui={t('Oui, sauter')} envoi={envoi} onRetour={() => setQuestion(null)} onOui={() => void agir({ action: 'sauter', lavage: l.id })}>{alerte}</Confirmer></div>
            : <div className="mt-3 grid grid-cols-2 gap-2">
              <button type="button" className={CLAIR} onClick={() => { setErreur(null); setQuestion(null); setDeplacer(l.id) }}>{t('Déplacer')}</button>
              <button type="button" className={CLAIR} onClick={() => { setErreur(null); setDeplacer(null); setQuestion(l.id) }}>{t('Sauter ce lavage')}</button>
            </div>)}
          {!arrete && !l.modifiable && i === 0 && <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400">{t('Pour changer ce rendez-vous :')} {[laveur.name, laveur.telephone].filter(Boolean).join(', ')}</p>}
        </li>)}
      </ul>}
      {arrete && p.lavages.length === 0 && <p className="mt-4 text-sm text-zinc-500 dark:text-zinc-400">{t('Plus aucun lavage n’est prévu.')}</p>}
      {p.fin && !arrete && <p className="mt-3 text-xs text-zinc-500 dark:text-zinc-400">{t('Contrat jusqu’au {date}.', { date: p.fin })}</p>}
    </section>

    {enDeplacement && <Deplacement key={enDeplacement.id} p={p} quand={`${jour(enDeplacement.debut)}, ${heure(enDeplacement.debut)}`} envoi={envoi} onRetour={() => setDeplacer(null)}
      onChoix={debut => agir({ action: 'deplacer', lavage: enDeplacement.id, scheduled_at: debut })} />}
    {!question && alerte}

    <section className={CARTE_CLIENT}>
      <button type="button" aria-expanded={voir} onClick={() => setVoir(v => !v)} className="flex min-h-11 w-full items-center justify-between text-sm font-semibold">{t('Voir mon contrat')}<ChevronDown size={18} aria-hidden className={voir ? 'rotate-180' : ''} /></button>
      {voir && <div className="mt-2 overflow-hidden rounded-xl border border-zinc-200 dark:border-zinc-700"><PapierContrat papier={p.papier} signature={p.signature} signeNom={p.signeNom} /></div>}
      <a href={`/api/contrats/${id}/pdf?j=${encodeURIComponent(jeton)}`} className="mt-1 flex min-h-11 items-center gap-2 text-sm font-semibold"><Download size={16} aria-hidden />{t('Télécharger mon contrat')}</a>
    </section>

    {!arrete && (p.arretEnLigne
      ? question === 'arret'
        ? <Confirmer titre={p.particulier ? t('Arrêter mon abonnement ?') : t('Arrêter ce contrat ?')} texte={t('Vos prochains lavages seront annulés. Un lavage prévu dans moins de 24 heures est maintenu.')} oui={t('Oui, arrêter')} envoi={envoi} onRetour={() => setQuestion(null)}
          onOui={() => void agir({ action: 'arreter' }).then(ok => { if (ok) { setStatut('arrete'); setVientDeSigner(false); window.scrollTo({ top: 0 }) } })}>{alerte}</Confirmer>
        : <button type="button" onClick={() => { setErreur(null); setDeplacer(null); setQuestion('arret') }} className="min-h-12 rounded-2xl border border-red-300 text-sm font-semibold text-red-700 dark:border-red-900 dark:text-red-400">{p.particulier ? t('Arrêter mon abonnement') : t('Arrêter ce contrat')}</button>
      : <p className="px-2 text-center text-xs text-zinc-500 dark:text-zinc-400">{t('Une question sur ce contrat ?')} {contact}</p>)}
  </div>
}

const Date1 = ({ jour, heure }: { jour: string; heure: string }) => <p className="text-[15px] font-semibold first-letter:uppercase">{jour} <span className="font-normal text-zinc-500 dark:text-zinc-400">{heure}</span></p>

function Confirmer({ titre, texte, oui, envoi, onRetour, onOui, children, nu = false }: { titre: string; texte: string; oui: string; envoi: boolean; onRetour: () => void; onOui: () => void; children?: ReactNode; nu?: boolean }) {
  const t = useT()
  return <div className={nu ? 'rounded-xl bg-zinc-100 p-3.5 dark:bg-zinc-800' : CARTE_CLIENT}>
    <p className="text-sm font-semibold">{titre}</p>
    <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">{texte}</p>
    {children && <div className="mt-3">{children}</div>}
    <div className="mt-3 grid grid-cols-2 gap-2"><button type="button" className={CLAIR} onClick={onRetour}>{t('Retour')}</button><button type="button" disabled={envoi} className={NOIR} onClick={onOui}>{oui}</button></div>
  </div>
}

/** Même calendrier que la réservation, avec les créneaux libres du laveur. */
function Deplacement({ p, quand, envoi, onRetour, onChoix }: { p: Props; quand: string; envoi: boolean; onRetour: () => void; onChoix: (debut: string) => Promise<boolean> }) {
  const t = useT()
  const [dispos, setDispos] = useState<Dispos | null>(null)
  const [echec, setEchec] = useState(false)
  const [version, setVersion] = useState(0)
  const [cible, setCible] = useState<HTMLDivElement | null>(null)
  const ignorer = useCallback(() => {}, [])
  useEffect(() => {
    let abandonne = false
    fetch(`/api/booking-availability?washer_id=${p.laveur.id}`)
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: Partial<Dispos>) => { if (!abandonne) setDispos({ bookings: d.bookings ?? [], unavailabilities: d.unavailabilities ?? [] }) })
      .catch(() => { if (!abandonne) setEchec(true) })
    return () => { abandonne = true }
  }, [p.laveur.id, version])
  return <section className={CARTE_CLIENT} aria-label={t('Déplacer')} ref={e => { if (e && !dispos) e.scrollIntoView({ block: 'start' }) }}>
    <h3 className="text-base font-bold">{t('Choisissez un nouveau créneau')}</h3>
    <p className="mt-1 mb-4 text-sm text-zinc-500 dark:text-zinc-400">{t('À la place du {quand}', { quand })}</p>
    {dispos ? <StepSlot key={version} adresseFixe initialAddress={p.adresse} active actionTarget={envoi ? null : cible} onDraft={ignorer}
      availabilities={p.availabilities} existingBookings={dispos.bookings} unavailabilities={dispos.unavailabilities} teamSize={p.laveur.equipe}
      serviceDuration={p.dureeMinutes} servicePrice={p.prix} washerId={p.laveur.id} reservationJourMeme={p.laveur.reservationJourMeme} fuseau={p.laveur.fuseau}
      libelleAction={t('Déplacer ce lavage')} accent={p.accent} onNext={d => void onChoix(d.scheduled_at).then(ok => { if (!ok) setVersion(v => v + 1) })} />
      : echec ? <p role="alert" className="py-6 text-center text-sm">{t('Impossible d’afficher les disponibilités')} <button type="button" className="min-h-11 underline" onClick={() => { setEchec(false); setVersion(v => v + 1) }}>{t('Réessayer')}</button></p>
        : <p role="status" className="py-6 text-center text-sm text-zinc-500">{t('Recherche des créneaux disponibles…')}</p>}
    <div className="wb-booking-footer">
      <div ref={setCible} />
      {envoi && <button type="button" disabled className="wb-booking-continue">{t('Envoi en cours…')}</button>}
      <button type="button" onClick={onRetour} className="mt-1 min-h-11 w-full text-sm underline underline-offset-2">{t('Retour')}</button>
    </div>
  </section>
}
