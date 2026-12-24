'use client'

import { useCallback, useEffect, useState } from 'react'
import { Mail, Phone } from 'lucide-react'
import PhotosDemande from '@/components/booking/PhotosDemande'
import { Feuille, BOUTON, PRESSION, corps, corpsFort, titre } from '@/components/dashboard/FeuilleV2'
import { Constat } from '@/components/dashboard/PrestationsUiV2'
import { aTraiter, type DemandeDevis } from '@/lib/demandesDevis'
import { formatPhone } from '@/lib/phone'
import type { Document } from '@/lib/documents'
import { IconeWhatsapp } from '@/components/dashboard/FeuilleActionsDocumentV2'
import { useLocale, useT } from '@/components/i18n/I18nProvider'
import { appeler, type ResultatApi } from '@/lib/prestationsApi'

// « Demandes reçues » : les clients qui attendent un prix (lib/demandesDevis.ts), en tête de l'écran Devis et factures.

const GRIS = 'text-[color:var(--v2-color-gris)]'

async function lireDemandes(parametres = ''): Promise<DemandeDevis[] | null> {
  try {
    const res = await fetch(`/api/demandes-devis${parametres}`)
    if (!res.ok) return null
    return ((await res.json()) as { demandes?: DemandeDevis[] }).demandes ?? []
  } catch { return null }
}

export const refuserDemande = (id: string): Promise<ResultatApi<unknown>> => appeler('enregistrer', 'PATCH', `/api/demandes-devis/${id}`, { action: 'refuser' })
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
    if (lues) setDemandes(lues)
  }, [actif])
  // eslint-disable-next-line react-hooks/set-state-in-effect -- chargement des données au montage
  useEffect(() => { void charger() }, [charger])
  return { demandes, echec, charger }
}

export default function DemandesDevisV2({ demandes, echec, ouvrir, onFaireDevis, onChange }: {
  demandes: DemandeDevis[]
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
  const recue = (d: DemandeDevis) => new Date(d.created_at).toLocaleString(loc, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

  const fermer = () => { setOuverteId(null); setConfirmation(false); setErreur(null) }

  async function refuser(d: DemandeDevis) {
    if (occupe) return
    setOccupe(true)
    const r = await refuserDemande(d.id)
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
              <span className={`truncate text-[12.5px] ${corps} ${GRIS}`}>{[d.objet, d.photos.length > 1 ? t('{n} photos', { n: d.photos.length }) : d.photos.length === 1 ? t('1 photo') : null].filter(Boolean).join(' · ')}</span>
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
          <p className={`mb-2.5 text-[13.5px] ${corps}`}>{t('Refuser cette demande ? Le client reçoit un e-mail poli lui disant que vous ne donnez pas suite.')}</p>
          <div className="flex gap-2.5">
            <button type="button" onClick={() => setConfirmation(false)} className={`${BOUTON} flex-1 border border-[color:var(--v2-filet-fort)] ${GRIS}`} style={PRESSION}>{t('Retour')}</button>
            <button type="button" disabled={occupe} onClick={() => void refuser(ouverte)} className={`${BOUTON} flex-[1.4] text-white`} style={{ background: 'var(--v2-color-rouge)', ...PRESSION }}>{t('Oui, refuser')}</button>
          </div>
        </div>
        : <div className="flex gap-2.5">
          <button type="button" onClick={() => setConfirmation(true)} className={`${BOUTON} flex-1 border border-[color:var(--v2-filet-fort)] ${GRIS}`} style={PRESSION}>{t('Refuser')}</button>
          <button type="button" onClick={() => { const d = ouverte; fermer(); onFaireDevis(d) }} className={`${BOUTON} flex-[1.4] text-white`} style={{ background: 'var(--v2-color-accent)', ...PRESSION }}>{t('Faire le devis')}</button>
        </div>}
    >
      <PhotosDemande photos={ouverte.photos} arrondi="rounded-[var(--v2-radius-carte)]" />
      {ouverte.besoin && <p className={`mt-4 whitespace-pre-line text-[14.5px] leading-snug ${corps}`}>{ouverte.besoin}</p>}
      <dl className={`mt-4 divide-y divide-[color:var(--v2-filet)] rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] px-4 text-[14px] ${corps}`}>
        {[[t('Adresse'), ouverte.adresse], [t('Téléphone'), formatPhone(ouverte.telephone)], [t('Email'), ouverte.email]].map(([a, b]) =>
          <div key={a} className="flex justify-between gap-4 py-3"><dt className={GRIS}>{a}</dt><dd className="min-w-0 break-words text-right">{b}</dd></div>)}
      </dl>
      <a href={`tel:${ouverte.telephone}`} className={`${BOUTON} mt-3 w-full gap-2 border border-[color:var(--v2-filet-fort)]`} style={PRESSION}><Phone size={16} strokeWidth={2} aria-hidden />{t('Appeler')}</a>
      {erreur && <div className="mt-3"><Constat ton="rouge" role="alert">{erreur}</Constat></div>}
    </Feuille>}
  </section>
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
  const choix = `${BOUTON} h-auto! min-h-14 w-full justify-start! gap-3 px-4 py-2.5 text-left disabled:opacity-60`
  return <Feuille titre={t('Comment l’envoyer ?')} sousTitre={t('Le client reçoit un lien pour accepter le devis et choisir son créneau.')} onClose={onClose}>
    <div className="flex flex-col gap-2.5">
      {email && <button type="button" disabled={occupe} onClick={() => void parEmail()} className={`${choix} text-white`} style={{ background: 'var(--v2-color-accent)', ...PRESSION }}>
        <Mail size={19} strokeWidth={2} className="shrink-0" aria-hidden />
        <span className="min-w-0"><span className="block">{occupe ? t('Envoi en cours…') : t('Par e-mail')}</span><span className={`block truncate text-[12.5px] opacity-85 ${corps}`}>{email}</span></span>
      </button>}
      {telephone && <button type="button" disabled={occupe} onClick={onWhatsapp} className={`${choix} border border-[color:var(--v2-filet-fort)]`} style={PRESSION}>
        <span className="shrink-0"><IconeWhatsapp taille={19} /></span>
        <span className="min-w-0"><span className="block">{t('Par WhatsApp')}</span><span className={`block truncate text-[12.5px] ${corps} ${GRIS}`}>{formatPhone(telephone)}</span></span>
      </button>}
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
