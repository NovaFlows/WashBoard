'use client'

import { useCallback, useEffect, useState } from 'react'
import { Mail, Phone, RotateCcw } from 'lucide-react'
import PhotosDemande from '@/components/booking/PhotosDemande'
import { Feuille, BOUTON, PRESSION, corps, corpsFort, titre } from '@/components/dashboard/FeuilleV2'
import { Constat } from '@/components/dashboard/PrestationsUiV2'
import { confirmerEnvoi, annoncerApresRetour } from '@/lib/confirmationEnvoi'
import { SOURCE_ESSAI, aTraiter, messageRefus, type DemandeDevis } from '@/lib/demandesDevis'
import { formatPhone, whatsappDigits } from '@/lib/phone'
import type { Document } from '@/lib/documents'
import { IconeWhatsapp } from '@/components/dashboard/FeuilleActionsDocumentV2'
import { useLocale, useT } from '@/components/i18n/I18nProvider'
import { appeler, type ResultatApi } from '@/lib/prestationsApi'
import { annoncerDemandesATraiter } from '@/hooks/useDemandesDevisATraiter'

// « Demandes reçues » : les clients qui attendent un prix (lib/demandesDevis.ts), en tête de l'écran Devis et factures.

const GRIS = 'text-[color:var(--v2-color-gris)]'

async function lireDemandes(parametres = ''): Promise<DemandeDevis[] | null> {
  try {
    const res = await fetch(`/api/demandes-devis${parametres}`)
    if (!res.ok) return null
    return ((await res.json()) as { demandes?: DemandeDevis[] }).demandes ?? []
  } catch { return null }
}

export const refuserDemande = (id: string, canal: 'email' | 'whatsapp'): Promise<ResultatApi<unknown>> => appeler('enregistrer', 'PATCH', `/api/demandes-devis/${id}`, { action: 'refuser', canal })
const effacerEssai = (id: string): Promise<ResultatApi<unknown>> => appeler('supprimer', 'DELETE', `/api/demandes-devis/${id}`)
const reprendreDemande = (id: string): Promise<ResultatApi<unknown>> => appeler('enregistrer', 'PATCH', `/api/demandes-devis/${id}`, { action: 'reprendre' })
export const rattacherDevis = (id: string, documentId: string, dureeMinutes: number): Promise<ResultatApi<unknown>> =>
  appeler('enregistrer', 'PATCH', `/api/demandes-devis/${id}`, { action: 'rattacher', documentId, dureeMinutes })

/** Les demandes du laveur. `actif` faux (fonction pas ouverte pour lui) : aucune lecture. */
export function useDemandesDevis(actif: boolean) {
  const [demandes, setDemandes] = useState<DemandeDevis[]>([])
  const [echec, setEchec] = useState(false)
  const charger = useCallback(async () => {
    if (!actif) return
    const lues = await lireDemandes()
    setEchec(lues === null)
    if (lues) { setDemandes(lues); annoncerDemandesATraiter(lues.filter(aTraiter).length) }
  }, [actif])
  // eslint-disable-next-line react-hooks/set-state-in-effect -- chargement des données au montage
  useEffect(() => { void charger() }, [charger])
  return { demandes, echec, charger }
}

export default function DemandesDevisV2({ demandes, nomLaveur, echec, ouvrir, onFaireDevis, onChange }: {
  demandes: DemandeDevis[]
  /** Signature du message WhatsApp de refus. */
  nomLaveur: string
  echec: boolean
  /** Demande à montrer tout de suite (`?demande=` de la notification et de l'e-mail). */
  ouvrir: string | null
  onFaireDevis: (d: DemandeDevis) => void
  onChange: () => Promise<void>
}) {
  const t = useT()
  const loc = useLocale()
  const [ouverteId, setOuverteId] = useState<string | null>(ouvrir)
  const [confirmation, setConfirmation] = useState(false)
  const [occupe, setOccupe] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const attente = demandes.filter(aTraiter)
  const ouverte = attente.find(d => d.id === ouverteId) ?? null
  const recue = (d: DemandeDevis) => dateRecue(d, loc)

  const fermer = () => { setOuverteId(null); setConfirmation(false); setErreur(null) }

  async function refuser(d: DemandeDevis, canal: 'email' | 'whatsapp') {
    if (occupe) return
    setOccupe(true)
    setErreur(null)
    if (canal === 'whatsapp') {
      annoncerApresRetour({ titre: t('Message envoyé'), detail: t('{name} est prévenu.', { name: d.nom }) })
      // Ouvert dans le geste même : après une attente, l'iPhone bloquerait la fenêtre.
      window.open(`https://wa.me/${whatsappDigits(d.telephone)}?text=${encodeURIComponent(messageRefus(d.nom, nomLaveur))}`, '_blank', 'noopener')
    }
    const r = await refuserDemande(d.id, canal)
    setOccupe(false)
    if (!r.ok) { setErreur(r.message); return }
    if (canal === 'email') confirmerEnvoi({ titre: t('Demande refusée'), detail: t('{name} est prévenu.', { name: d.nom }) })
    fermer()
    await onChange()
  }

  async function effacer(d: DemandeDevis) {
    if (occupe) return
    setOccupe(true)
    setErreur(null)
    const r = await effacerEssai(d.id)
    setOccupe(false)
    if (!r.ok) { setErreur(r.message); return }
    fermer()
    await onChange()
  }

  if (echec && demandes.length === 0) return <div className="mt-3"><Constat ton="rouge" role="alert">{t('Vos demandes de devis n’ont pas pu être chargées. Réessayez.')}</Constat></div>
  if (attente.length === 0) return null

  return <section aria-label={t('Demandes reçues')} className="mt-4">
    <h2 className={`px-0.5 pb-1.5 text-[19px] leading-tight ${titre}`}>{t('Demandes reçues')}</h2>
    <div className="overflow-hidden rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)]">
      <ul className="divide-y divide-[color:var(--v2-filet)] px-4">
        {attente.map(d => <li key={d.id}>
          <button type="button" onClick={() => { setErreur(null); setOuverteId(d.id) }} className="flex min-h-[62px] w-full items-center gap-3 py-2.5 text-left">
            {/* eslint-disable-next-line @next/next/no-img-element -- lien signé et privé */}
            {d.photos[0] && <img src={d.photos[0]} alt="" className="h-11 w-11 shrink-0 rounded-[var(--v2-radius-carte)] object-cover" />}
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className={`truncate text-[15px] ${corpsFort}`}>{d.nom}</span>
              <span className={`truncate text-[12.5px] ${corps} ${GRIS}`}>{[d.source && t(d.source), d.entreprise, d.objet, d.photos.length > 1 ? t('{n} photos', { n: d.photos.length }) : d.photos.length === 1 ? t('1 photo') : null].filter(Boolean).join(' · ')}</span>
            </span>
            <span className="flex shrink-0 flex-col items-end gap-0.5">
              <span className={`flex items-center gap-1.5 text-[12px] ${corpsFort}`}><span className="h-[6px] w-[6px] rounded-full" style={{ background: 'var(--v2-color-ambre)' }} aria-hidden />{t('À chiffrer')}</span>
              <span className={`text-[12px] ${corps} ${GRIS}`}>{recue(d)}</span>
            </span>
          </button>
        </li>)}
      </ul>
    </div>

    {ouverte && <Feuille
      titre={t('Demande de {name}', { name: ouverte.nom })}
      sousTitre={`${ouverte.objet} · ${recue(ouverte)}`}
      onClose={fermer}
      pied={confirmation
        ? <div>
          <p className={`text-[15px] ${corpsFort}`}>{t('Refuser et prévenir le client')}</p>
          <p className={`mb-2.5 mt-0.5 text-[13px] leading-snug ${corps} ${GRIS}`}>{t('Il reçoit un message poli lui disant que vous ne pouvez pas donner suite.')}</p>
          {erreur && <div className="mb-2.5"><Constat ton="rouge" role="alert">{erreur}</Constat></div>}
          <ChoixEnvoi email={ouverte.email} telephone={ouverte.telephone} occupe={occupe} onEmail={() => void refuser(ouverte, 'email')} onWhatsapp={() => void refuser(ouverte, 'whatsapp')} />
          <button type="button" disabled={occupe} onClick={() => { setConfirmation(false); setErreur(null) }} className={`${BOUTON} mt-1 w-full ${GRIS}`} style={PRESSION}>{t('Retour')}</button>
        </div>
        : <div>
          {erreur && <div className="mb-2.5"><Constat ton="rouge" role="alert">{erreur}</Constat></div>}
          <div className="flex gap-2.5">
          {ouverte.source === SOURCE_ESSAI ? <button type="button" disabled={occupe} onClick={() => void effacer(ouverte)} className={`${BOUTON} flex-1 border border-[color:var(--v2-filet-fort)] ${GRIS}`} style={PRESSION}>{t('Effacer l’essai')}</button>
          : <button type="button" onClick={() => setConfirmation(true)} className={`${BOUTON} flex-1 border border-[color:var(--v2-filet-fort)] ${GRIS}`} style={PRESSION}>{t('Refuser')}</button>}
          <button type="button" onClick={() => { const d = ouverte; fermer(); onFaireDevis(d) }} className={`${BOUTON} flex-[1.4] text-white`} style={{ background: 'var(--v2-color-accent)', ...PRESSION }}>{t('Faire le devis')}</button>
          </div>
        </div>}
    >
      <ContenuDemande demande={ouverte} />
    </Feuille>}
  </section>
}

const dateRecue = (d: DemandeDevis, loc: string) => new Date(d.created_at).toLocaleString(loc, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

function ContenuDemande({ demande: d }: { demande: DemandeDevis }) {
  const t = useT()
  return <>
    <PhotosDemande photos={d.photos} arrondi="rounded-[var(--v2-radius-carte)]" />
    {d.besoin && <p className={`mt-4 whitespace-pre-line text-[14.5px] leading-snug ${corps}`}>{d.besoin}</p>}
    <dl className={`mt-4 divide-y divide-[color:var(--v2-filet)] rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] px-4 text-[14px] ${corps}`}>
      {[...(d.source ? [[t('Vient de'), t(d.source)]] : []), ...(d.entreprise ? [[t('Entreprise'), d.entreprise]] : []), ...(d.siret ? [['SIRET', d.siret]] : []), [t('Adresse'), d.adresse || t('Le client la donnera en acceptant')], ...(d.telephone ? [[t('Téléphone'), formatPhone(d.telephone)]] : []), ...(d.email ? [[t('Email'), d.email]] : [])].map(([a, b]) =>
        <div key={a} className="flex justify-between gap-4 py-3"><dt className={GRIS}>{a}</dt><dd className="min-w-0 break-words text-right">{b}</dd></div>)}
    </dl>
    {d.telephone && <a href={`tel:${d.telephone}`} className={`${BOUTON} mt-3 w-full gap-2 border border-[color:var(--v2-filet-fort)]`} style={PRESSION}><Phone size={16} strokeWidth={2} aria-hidden />{t('Appeler')}</a>}
  </>
}

/** Les demandes auxquelles le laveur n'a pas donné suite : sans devis, elles n'ont pas de ligne dans la liste des documents. */
export function DemandesRefuseesV2({ demandes, onChange }: { demandes: DemandeDevis[]; onChange: () => Promise<void> }) {
  const t = useT()
  const loc = useLocale()
  const [ouverteId, setOuverteId] = useState<string | null>(null)
  const [occupe, setOccupe] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const ouverte = demandes.find(d => d.id === ouverteId) ?? null
  const ouvrir = (id: string | null) => { setErreur(null); setOuverteId(id) }

  async function reprendre(d: DemandeDevis) {
    if (occupe) return
    setOccupe(true)
    setErreur(null)
    const r = await reprendreDemande(d.id)
    setOccupe(false)
    if (!r.ok) { setErreur(r.message); return }
    ouvrir(null)
    confirmerEnvoi({ titre: t('Demande remise à traiter'), detail: t('Elle est de nouveau dans vos demandes reçues.') })
    await onChange()
  }

  if (demandes.length === 0) return null
  return <section aria-label={t('Demandes refusées')} className="mt-[26px]">
    <h2 className={`px-0.5 pb-1.5 text-[19px] leading-tight ${titre}`}>{t('Demandes refusées')}</h2>
    <div className="overflow-hidden rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)]">
      <ul className="divide-y divide-[color:var(--v2-filet)] px-4">
        {demandes.map(d => <li key={d.id}>
          <button type="button" onClick={() => ouvrir(d.id)} className="flex min-h-[62px] w-full items-center gap-3 py-2.5 text-left">
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className={`truncate text-[15px] ${corpsFort}`}>{d.nom}</span>
              <span className={`truncate text-[12.5px] ${corps} ${GRIS}`}>{d.objet} · {dateRecue(d, loc)}</span>
            </span>
            <span className={`flex shrink-0 items-center gap-1.5 text-[12px] ${corps} ${GRIS}`}><span className="h-[6px] w-[6px] rounded-full" style={{ background: 'var(--v2-color-gris)' }} aria-hidden />{t('Refusé')}</span>
          </button>
        </li>)}
      </ul>
    </div>
    {ouverte && <Feuille titre={t('Demande de {name}', { name: ouverte.nom })} sousTitre={`${ouverte.objet} · ${dateRecue(ouverte, loc)} · ${t('Refusé')}`} onClose={() => ouvrir(null)}
      pied={<div>
        {erreur && <div className="mb-2.5"><Constat ton="rouge" role="alert">{erreur}</Constat></div>}
        <button type="button" disabled={occupe} onClick={() => void reprendre(ouverte)} className={`${BOUTON} w-full gap-2 text-white`} style={{ background: 'var(--v2-color-accent)', ...PRESSION }}><RotateCcw size={16} strokeWidth={2} aria-hidden />{t('Reprendre la demande')}</button>
        <p className={`mt-2 text-center text-[12.5px] leading-snug ${corps} ${GRIS}`}>{t('Elle revient dans vos demandes reçues. Le client n’est pas prévenu.')}</p>
      </div>}>
      <ContenuDemande demande={ouverte} />
    </Feuille>}
  </section>
}

/** « Par e-mail » / « Par WhatsApp » : envoi d'un devis, et refus d'une demande. */
function ChoixEnvoi({ email, telephone, occupe, onEmail, onWhatsapp }: { email?: string | null; telephone?: string | null; occupe: boolean; onEmail: () => void; onWhatsapp: () => void }) {
  const t = useT()
  const choix = `${BOUTON} h-auto! min-h-14 w-full justify-start! gap-3 px-4 py-2.5 text-left disabled:opacity-60`
  return <div className="flex flex-col gap-2.5">
    {email && <button type="button" disabled={occupe} onClick={onEmail} className={`${choix} text-white`} style={{ background: 'var(--v2-color-accent)', ...PRESSION }}>
      <Mail size={19} strokeWidth={2} className="shrink-0" aria-hidden />
      <span className="min-w-0"><span className="block">{occupe ? t('Envoi en cours…') : t('Par e-mail')}</span><span className={`block truncate text-[12.5px] opacity-85 ${corps}`}>{email}</span></span>
    </button>}
    {telephone && <button type="button" disabled={occupe} onClick={onWhatsapp} className={`${choix} border border-[color:var(--v2-filet-fort)]`} style={PRESSION}>
      <span className="shrink-0"><IconeWhatsapp taille={19} /></span>
      <span className="min-w-0"><span className="block">{t('Par WhatsApp')}</span><span className={`block truncate text-[12.5px] ${corps} ${GRIS}`}>{formatPhone(telephone)}</span></span>
    </button>}
  </div>
}

/** Dernière étape de la réponse : le devis est prêt, par où part-il ? Fermée sans choix, il reste « à envoyer » dans la liste. */
export function FeuilleEnvoiDevisV2({ document: d, onEmail, onWhatsapp, onClose }: {
  document: Document
  /** `null` quand l'e-mail est parti, sinon la phrase à afficher. */
  onEmail: () => Promise<string | null>
  onWhatsapp: () => void
  onClose: () => void
}) {
  const t = useT()
  const [occupe, setOccupe] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const { email, telephone } = d.contenu.client
  async function parEmail() {
    if (occupe) return
    setOccupe(true)
    setErreur(null)
    setErreur(await onEmail())
    setOccupe(false)
  }
  return <Feuille titre={t('Comment l’envoyer ?')} sousTitre={t('Le client reçoit un lien pour accepter le devis et choisir son créneau.')} onClose={onClose}>
    <div className="flex flex-col gap-2.5">
      <ChoixEnvoi email={email} telephone={telephone} occupe={occupe} onEmail={() => void parEmail()} onWhatsapp={onWhatsapp} />
      {!email && !telephone && <p className={`text-[14px] ${corps}`}>{t('Ce devis n’a ni e-mail ni téléphone.')}</p>}
      {erreur && <Constat ton="rouge" role="alert">{erreur}</Constat>}
    </div>
  </Feuille>
}

/** Agenda : les photos envoyées par le client, pour un rendez-vous né d'un devis. Rien pour les autres rendez-vous. */
export function PhotosDuRendezVous({ rdvId }: { rdvId: string }) {
  const t = useT()
  const [photos, setPhotos] = useState<string[]>([])
  useEffect(() => {
    let abandonne = false
    void lireDemandes(`?rdv=${rdvId}`).then(d => { if (!abandonne) setPhotos(d?.[0]?.photos ?? []) })
    return () => { abandonne = true }
  }, [rdvId])
  if (photos.length === 0) return null
  return <div className="mt-4">
    <p className={`mb-1.5 text-[12px] ${corps} ${GRIS}`}>{t('Photos du client')}</p>
    <PhotosDemande photos={photos} arrondi="rounded-[var(--v2-radius-carte)]" />
  </div>
}
