'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { Check, ChevronLeft, Copy } from 'lucide-react'
import ListeReglagesV2, { type ReglagesListeProps } from '@/components/dashboard/ListeReglagesV2'
import { BOUTON, CHAMP, ETIQUETTE, PRESSION, corps, corpsFort, titre } from '@/components/dashboard/FeuilleV2'
import { Constat, ConfirmationSuppression, Interrupteur } from '@/components/dashboard/PrestationsUiV2'
import { useLocale, useT } from '@/components/i18n/I18nProvider'
import { useGrandEcran } from '@/hooks/useGrandEcran'
import type { EtatLiaison } from '@/lib/liaison'

// « Relier mes outils » : recevoir les demandes des formulaires de publicité, et prévenir un outil extérieur à chaque réservation.

const GRIS = 'text-[color:var(--v2-color-gris)]'
const CARTE = 'rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)] p-4 lg:p-5'
const SECOND = `${BOUTON} border border-[color:var(--v2-filet-fort)]`

const EXEMPLE_DEMANDE = `{
  "nom": "Camille Durand",
  "telephone": "0600000000",
  "email": "camille@exemple.fr",
  "prestation": "Canapé 3 places",
  "message": "Taches sur l'assise",
  "source": "Publicité canapé",
  "reference": "numero-unique-de-la-demande"
}`
const EXEMPLE_ALERTE = `{
  "id": "…",
  "evenement": "reservation.creee",
  "envoye_le": "2027-01-10T09:30:00.000Z",
  "reservation": { "id": "…", "debut": "2027-01-15T13:00:00.000Z", "prestation": "Canapé 3 places", "prix": 80, "adresse": "1 rue des Lilas, 95000 Cergy" },
  "client": { "nom": "Camille Durand", "telephone": "+33600000000", "email": "camille@exemple.fr" },
  "reference_demande": "numero-unique-de-la-demande"
}`

export default function OutilsV2({ etat: initial, liste }: { etat: EtatLiaison; liste: ReglagesListeProps }) {
  const t = useT()
  const loc = useLocale()
  const grandEcran = useGrandEcran()
  const [etat, setEtat] = useState(initial)
  const [adresse, setAdresse] = useState(initial.adresseAlerte ?? '')
  const [occupe, setOccupe] = useState<string | null>(null)
  const [erreur, setErreur] = useState<{ ou: 'reception' | 'alerte' | 'cles'; texte: string } | null>(null)
  const [renouveler, setRenouveler] = useState(false)
  const [copie, setCopie] = useState<{ cle: string; ok: boolean } | null>(null)
  const minuterie = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (minuterie.current) clearTimeout(minuterie.current) }, [])

  async function agir(ou: 'reception' | 'alerte' | 'cles', corpsRequete: { action: string; [c: string]: unknown }): Promise<boolean> {
    if (occupe) return false
    setOccupe(corpsRequete.action)
    setErreur(null)
    try {
      const res = await fetch('/api/liaison', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpsRequete) })
      const lu = await res.json().catch(() => null) as { etat?: EtatLiaison; error?: string } | null
      if (!res.ok || !lu?.etat) { setErreur({ ou, texte: t(lu?.error ?? 'La modification a échoué.') }); return false }
      setEtat(lu.etat)
      setAdresse(lu.etat.adresseAlerte ?? '')
      return true
    } catch {
      setErreur({ ou, texte: t('Connexion impossible. Réessayez.') })
      return false
    } finally { setOccupe(null) }
  }

  async function copier(cle: string, texte: string) {
    let ok = true
    try { await navigator.clipboard.writeText(texte) } catch { ok = false }
    setCopie({ cle, ok })
    if (minuterie.current) clearTimeout(minuterie.current)
    minuterie.current = setTimeout(() => setCopie(null), 2200)
  }
  const libelleCopie = (cle: string, libelle: string) => <>
    {copie?.cle === cle && copie.ok ? <Check size={16} strokeWidth={2.4} aria-hidden /> : <Copy size={16} strokeWidth={2} aria-hidden />}
    {copie?.cle === cle ? (copie.ok ? t('Copié') : t('Copie impossible')) : libelle}
  </>
  const quand = (iso: string) => new Date(iso).toLocaleString(loc, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })

  const explications = [
    ...(etat.adresseDepot ? [
      t('RECEVOIR UNE DEMANDE DANS WASHBOARD'),
      t('Envoyez une requête POST en JSON à cette adresse, une par demande. Il faut au moins un téléphone ou un e-mail. Les noms de champs de Meta et de Google sont compris, et tout champ inconnu est ajouté au message.'),
      etat.adresseDepot, EXEMPLE_DEMANDE,
      t('« reference » doit être différente pour chaque demande : elle évite les doublons si vous renvoyez la même. Ajoutez "test": true pour voir ce que WashBoard comprend, sans rien enregistrer.'),
    ] : []),
    ...(etat.adresseAlerte ? [
      t('ÊTRE PRÉVENU D’UNE RÉSERVATION'),
      t('WashBoard envoie une requête POST à votre adresse. « evenement » vaut « reservation.creee », « reservation.annulee » ou « essai ». Répondez avec un code 200 en moins de 6 secondes ; sinon, WashBoard réessaie une seule fois.'),
      etat.adresseAlerte, EXEMPLE_ALERTE,
      t('Pour vérifier que le message vient de WashBoard : l’en-tête X-WashBoard-Signature vaut « sha256= » suivi du HMAC-SHA256 en hexadécimal de « horodatage.corps », calculé avec la clé de signature. L’horodatage est dans X-WashBoard-Horodatage. La clé vous est donnée à part.'),
    ] : []),
  ].join('\n\n')

  const contenu = <div className={grandEcran ? 'text-[color:var(--v2-color-encre)] [font-family:var(--font-archivo)]' : 'max-w-3xl mx-auto -mx-3 sm:-mx-4 -mt-6 px-3 sm:px-4 pt-3 pb-6 bg-[color:var(--v2-color-fond)] text-[color:var(--v2-color-encre)] [font-family:var(--font-archivo)]'}>
    <div className="flex items-center gap-1 pb-3">
      <Link href="/dashboard/parametres" aria-label={t('Retour à Plus')} className="-ml-2 flex h-11 w-11 shrink-0 items-center justify-center"><ChevronLeft size={22} strokeWidth={2} /></Link>
      <div className="min-w-0 flex-1">
        <h1 className={`text-[24px] leading-none ${titre}`}>{t('Relier mes outils')}</h1>
        <p className={`mt-1.5 text-[13px] ${corps} ${GRIS}`}>{t('Vos formulaires de pub et vos messages automatiques')}</p>
      </div>
    </div>

    <div className="grid items-start gap-3 lg:grid-cols-2">
      <section aria-label={t('Recevoir mes demandes de pub')} className={CARTE}>
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <h2 className={`text-[17px] leading-tight ${titre}`}>{t('Recevoir mes demandes de pub')}</h2>
            <p className={`mt-1.5 text-[13.5px] leading-snug ${corps} ${GRIS}`}>{t('Un client remplit votre formulaire Facebook, Google ou celui de votre site : sa demande arrive toute seule dans vos demandes de devis.')}</p>
          </div>
          <Interrupteur actif={etat.reception} enCours={occupe === 'reception'} libelle={t('Recevoir mes demandes de pub')} onClick={() => void agir('reception', { action: 'reception', active: !etat.reception })} />
        </div>
        {erreur?.ou === 'reception' && <div className="mt-3"><Constat ton="rouge" role="alert">{erreur.texte}</Constat></div>}
        {etat.adresseDepot && <>
          <p className={`mt-4 ${ETIQUETTE}`}>{t('Votre adresse secrète')}</p>
          <p className={`truncate rounded-[var(--v2-radius-bouton)] bg-[color:var(--v2-filet)] px-3 py-2.5 text-[13px] ${corps}`}>{etat.adresseDepot}</p>
          <button type="button" onClick={() => void copier('depot', etat.adresseDepot!)} className={`${BOUTON} mt-2.5 w-full gap-2 text-white`} style={{ background: 'var(--v2-color-accent)', ...PRESSION }}>{libelleCopie('depot', t('Copier l’adresse'))}</button>
          <p className={`mt-3 text-[13px] leading-snug ${corps} ${GRIS}`}>{etat.derniereDemande ? t('Dernière demande reçue le {date}.', { date: quand(etat.derniereDemande) }) : t('Aucune demande reçue pour l’instant.')}</p>
        </>}
      </section>

      <section aria-label={t('Prévenir mon outil')} className={CARTE}>
        <h2 className={`text-[17px] leading-tight ${titre}`}>{t('Prévenir mon outil')}</h2>
        <p className={`mt-1.5 text-[13.5px] leading-snug ${corps} ${GRIS}`}>{t('À chaque réservation ou annulation, WashBoard prévient l’outil qui écrit à vos clients. Il arrête ses relances tout seul.')}</p>
        <form onSubmit={e => { e.preventDefault(); void agir('alerte', { action: 'alerte', adresse: adresse.trim() }) }}>
          <label htmlFor="outil-adresse" className={`mt-4 ${ETIQUETTE}`}>{t('Adresse donnée par votre outil')}</label>
          <input id="outil-adresse" type="url" inputMode="url" autoComplete="off" value={adresse} onChange={e => setAdresse(e.target.value)} placeholder="https://" className={CHAMP} />
          {erreur?.ou === 'alerte' && <div className="mt-2.5"><Constat ton="rouge" role="alert">{erreur.texte}</Constat></div>}
          <div className="mt-2.5 flex gap-2.5">
            {adresse.trim() !== (etat.adresseAlerte ?? '')
              ? <button type="submit" disabled={!!occupe} className={`${BOUTON} flex-1 text-white`} style={{ background: 'var(--v2-color-accent)', ...PRESSION }}>{occupe === 'alerte' ? t('Enregistrement…') : t('Enregistrer')}</button>
              : etat.adresseAlerte && <button type="button" disabled={!!occupe} onClick={() => void agir('alerte', { action: 'essayer' })} className={`${SECOND} flex-1`} style={PRESSION}>{occupe === 'essayer' ? t('Envoi en cours…') : t('Envoyer un essai')}</button>}
          </div>
        </form>
        {etat.adresseAlerte && <>
          {etat.derniereAlerte && <p role="status" className={`mt-3 flex items-start gap-2 text-[13px] leading-snug ${corps}`}>
            <span className="mt-[6px] h-[7px] w-[7px] shrink-0 rounded-full" style={{ background: etat.derniereAlerteOk ? 'var(--v2-color-vert)' : 'var(--v2-color-rouge)' }} aria-hidden />
            {etat.derniereAlerteOk ? t('Votre outil a bien reçu le message du {date}.', { date: quand(etat.derniereAlerte) }) : t('Votre outil n’a pas répondu au message du {date}.', { date: quand(etat.derniereAlerte) })}
          </p>}
          {etat.secretAlerte && <button type="button" onClick={() => void copier('secret', etat.secretAlerte!)} className={`${SECOND} mt-3 w-full gap-2`} style={PRESSION}>{libelleCopie('secret', t('Copier la clé de signature'))}</button>}
        </>}
      </section>
    </div>

    {(etat.adresseDepot || etat.adresseAlerte) && <section aria-label={t('Pour la personne qui branche')} className={`mt-3 ${CARTE}`}>
      <h2 className={`text-[17px] leading-tight ${titre}`}>{t('Pour la personne qui branche')}</h2>
      <p className={`mt-1.5 text-[13.5px] leading-snug ${corps} ${GRIS}`}>{t('Copiez le mode d’emploi et envoyez-le à la personne qui s’occupe de votre site ou de vos pubs. Il contient votre adresse secrète : ne le publiez pas.')}</p>
      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1">
        <button type="button" onClick={() => void copier('explications', explications)} className={`${SECOND} gap-2`} style={PRESSION}>{libelleCopie('explications', t('Copier le mode d’emploi'))}</button>
        <button type="button" onClick={() => { setErreur(null); setRenouveler(true) }} className={`min-h-11 text-[14px] ${corpsFort} ${GRIS} underline decoration-[color:var(--v2-filet-fort)] underline-offset-4`}>{t('Changer mes clés')}</button>
      </div>
    </section>}

    {renouveler && <ConfirmationSuppression
      titre={t('Changer vos clés ?')} texte={t('L’adresse secrète et la clé de signature actuelles ne marcheront plus. Il faudra mettre les nouvelles dans vos outils.')}
      libelleAction={t('Changer')} libelleEnCours={t('Changement…')} enCours={occupe === 'renouveler'} erreur={erreur?.ou === 'cles' ? erreur.texte : null}
      onConfirmer={() => void agir('cles', { action: 'renouveler' }).then(ok => { if (ok) setRenouveler(false) })} onClose={() => setRenouveler(false)} />}
  </div>

  if (!grandEcran) return contenu
  return <div className="flex flex-col gap-5">
    <div className="w-full"><ListeReglagesV2 {...liste} selection="outils" /></div>
    <div className="min-w-0 flex-1">{contenu}</div>
  </div>
}
