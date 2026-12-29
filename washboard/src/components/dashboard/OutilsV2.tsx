'use client'

import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import RetourV2 from '@/components/dashboard/RetourV2'
import { Check, ChevronDown, Copy } from 'lucide-react'
import ListeReglagesV2, { type ReglagesListeProps } from '@/components/dashboard/ListeReglagesV2'
import { BOUTON, CHAMP, PRESSION, corps, corpsFort, titre } from '@/components/dashboard/FeuilleV2'
import { Constat, ConfirmationSuppression } from '@/components/dashboard/PrestationsUiV2'
import { useLocale, useT } from '@/components/i18n/I18nProvider'
import { useGrandEcran } from '@/hooks/useGrandEcran'
import LogoOutil from '@/components/dashboard/outils/LogoOutil'
import type { EtatLiaison } from '@/lib/liaison'
import { nomOutil, outilPrevenu, recoitDesDemandes, type OutilGuide } from '@/lib/mesOutils'
import { lienReservationPublic } from '@/lib/slug'
import { SITE_URL_FALLBACK } from '@/lib/plan'
import { buildTrackedBookingLink } from '@/lib/trafficSources'

// La page d'un outil de « Mes outils » : recevoir les demandes d'un formulaire de publicité, ou prévenir un outil extérieur à chaque réservation.
// Le laveur fait tout seul : la page dit ce que l'outil apporte, puis donne ses étapes.
// Les noms entre guillemets sont ceux affichés par Google Ads, Make, Zapier et Tally (relevés dans leurs aides le 2026-12-28).
// Les chemins Facebook › Make et relances › Make ont été suivis en vrai par Alexandre le 2026-12-29 ; Google Ads et Zapier pas encore.
// Google Ads : le lien d'abord, les formulaires repliés. Google réserve ses formulaires aux comptes qui ont déjà dépensé en pub (Alexandre, 2026-12-29).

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

/** « Name » à écrire dans Make, et l'étiquette bleue à toucher pour « Value ». Les mêmes dans toutes les langues : Make est en anglais. */
const LIGNES_MAKE = [['nom', 'Full name'], ['telephone', 'Phone number'], ['email', 'Email'], ['reference', 'Lead ID']] as const

type Pub = 'facebook-ads' | 'google-ads' | 'formulaire'
type Prevenu = Exclude<OutilGuide, Pub>

/** La réponse à « est-ce que j'ai quelque chose à faire ? », avant tout le reste. */
function Verdict({ titre: gras, children }: { titre: string; children: ReactNode }) {
  return <div className="rounded-[var(--v2-radius-bouton)] bg-[color:var(--v2-filet)] px-3.5 py-3">
    <p className={`flex items-center gap-2 text-[15px] ${corpsFort}`}>
      <span className="h-[8px] w-[8px] shrink-0 rounded-full" style={{ background: 'var(--v2-color-accent)' }} aria-hidden />{gras}
    </p>
    <p className={`mt-1 text-[13.5px] leading-snug ${corps}`}>{children}</p>
  </div>
}

/** Un guillemet ne reste jamais seul en bout de ligne. */
const souder = (texte: string) => texte.replace(/« /g, '«\u00a0').replace(/ »/g, '\u00a0»')

function Etapes({ etapes }: { etapes: ReactNode[] }) {
  return <ol className="mt-4 flex flex-col gap-4">
    {etapes.map((e, i) => <li key={i} className="flex gap-3">
      <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[color:var(--v2-filet-fort)] text-[12.5px] ${corpsFort}`} aria-hidden>{i + 1}</span>
      <div className={`min-w-0 flex-1 pt-0.5 text-[14px] leading-snug ${corps}`}>{typeof e === 'string' ? souder(e) : e}</div>
    </li>)}
  </ol>
}

export default function OutilsV2({ outil, etat: initial, liste }: { outil: OutilGuide; etat: EtatLiaison; liste: ReglagesListeProps }) {
  const t = useT()
  const loc = useLocale()
  const grandEcran = useGrandEcran()
  const [etat, setEtat] = useState(initial)
  const [adresse, setAdresse] = useState(outilPrevenu(initial.adresseAlerte) === outil ? initial.adresseAlerte ?? '' : '')
  const [occupe, setOccupe] = useState<string | null>(null)
  const [erreur, setErreur] = useState<{ ou: 'reception' | 'alerte' | 'cles'; texte: string } | null>(null)
  const [renouveler, setRenouveler] = useState(false)
  const [formulaires, setFormulaires] = useState(false)
  const [copie, setCopie] = useState<{ cle: string; ok: boolean } | null>(null)
  const minuterie = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (minuterie.current) clearTimeout(minuterie.current) }, [])

  // De retour de Google ou de Make : l'essai qu'il vient de faire doit se voir sans recharger. L'adresse en cours de saisie n'est pas touchée.
  useEffect(() => {
    const relire = () => {
      if (document.visibilityState !== 'visible') return
      void fetch('/api/liaison').then(r => r.ok ? r.json() : null).then((lu: { etat?: EtatLiaison } | null) => { if (lu?.etat) setEtat(lu.etat) }).catch(() => {})
    }
    document.addEventListener('visibilitychange', relire)
    window.addEventListener('focus', relire)
    return () => { document.removeEventListener('visibilitychange', relire); window.removeEventListener('focus', relire) }
  }, [])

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

  const lienPage = lienReservationPublic(liste.slug ?? '', SITE_URL_FALLBACK)
  // La source est écrite dans le lien : une pub affichée hors de Google n'annonce pas d'où vient le clic.
  const lienPub = buildTrackedBookingLink(lienPage, 'google')
  const parLien = outil === 'google-ads'
  const prevenu = outilPrevenu(etat.adresseAlerte)

  // L'adresse se crée et se copie à l'étape où il en a besoin.
  const adresseEtape = etat.adresseDepot
    ? <div className="mt-2.5">
      <p className={`truncate rounded-[var(--v2-radius-bouton)] bg-[color:var(--v2-filet)] px-3 py-2.5 text-[13px] ${corps}`}>{etat.adresseDepot}</p>
      <button type="button" onClick={() => void copier('depot', etat.adresseDepot!)} className={`${BOUTON} mt-2 w-full gap-2 text-white`} style={{ background: 'var(--v2-color-accent)', ...PRESSION }}>{libelleCopie('depot', t('Copier mon adresse'))}</button>
    </div>
    : <button type="button" disabled={!!occupe} onClick={() => void agir('reception', { action: 'reception', active: true })} className={`${BOUTON} mt-2.5 w-full text-white`} style={{ background: 'var(--v2-color-accent)', ...PRESSION }}>{occupe === 'reception' ? t('Création…') : t('Créer mon adresse')}</button>

  const etapesPub: Record<Pub, ReactNode[]> = {
    'facebook-ads': [
      t('Créez un compte sur make.com. C’est lui qui fait passer les demandes de Facebook à WashBoard. Son offre gratuite est limitée en nombre d’envois.'),
      t('Dans Make, touchez « Create scenario », puis le « + ». Cherchez « Facebook Lead Ads » et choisissez « New Lead ».'),
      t('Touchez « Create a webhook » et connectez-vous à Facebook en laissant toutes les autorisations cochées. Pour « Page », touchez « ID finder » et tapez le nom de votre Page. Choisissez votre formulaire dans « Form », puis « Save ».'),
      <>{souder(t('Touchez « Run once », puis envoyez un faux client avec l’outil de test de Facebook. Make apprend ainsi les questions de votre formulaire.'))}<a href="https://developers.facebook.com/tools/lead-ads-testing" target="_blank" rel="noopener noreferrer" className={`${SECOND} mt-2.5 w-full`} style={PRESSION}>{t('Ouvrir l’outil de test de Facebook')}</a></>,
      <>{souder(t('Touchez le « + » à droite, cherchez « HTTP » et choisissez « Make a request ». Mettez « No authentication », collez votre adresse dans « URL » et choisissez « POST » dans « Method ».'))}{adresseEtape}</>,
      <>
        {souder(t('Dans « Body content type », choisissez « application/x-www-form-urlencoded ». Ajoutez ces lignes avec « Add a field » : écrivez le nom dans « Name », puis touchez l’étiquette bleue pour remplir « Value ».'))}
        <span className="mt-2.5 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 rounded-[var(--v2-radius-bouton)] bg-[color:var(--v2-filet)] px-3 py-2.5 text-[13px]">
          {LIGNES_MAKE.map(([nom, etiquette]) => <Fragment key={nom}><span className={corpsFort}>{nom}</span><span>{etiquette}</span></Fragment>)}
        </span>
        <span className="mt-2 block">{t('Une autre question dans votre formulaire ? Ajoutez une ligne avec le nom de votre choix.')}</span>
      </>,
      t('Touchez « Save », puis « Run once ». Dans l’outil de Facebook, supprimez le faux client et créez-en un autre : sa demande doit arriver ici. Activez ensuite le scénario, en haut de l’écran de Make.'),
    ],
    'google-ads': [
      t('Dans Google Ads, ouvrez « Campagnes », puis « Composants ». Choisissez « Formulaire de lead » et touchez le crayon de votre formulaire.'),
      t('Ouvrez « Exporter les leads provenant de Google Ads », puis « Autres options d’intégration de données ».'),
      <>{souder(t('Sous « Intégration du webhook », collez votre adresse.'))}{adresseEtape}</>,
      t('Google a aussi une case pour une clé : écrivez le mot de votre choix, WashBoard n’en a pas besoin.'),
      t('Touchez « Envoyer les données de test », puis « Enregistrer ». Revenez ici : la date du dernier envoi s’affiche en bas.'),
    ],
    formulaire: [
      t('Ouvrez l’outil qui a servi à faire votre formulaire : Tally, Typeform, Wix, WordPress…'),
      t('Cherchez « Webhook » dans ses intégrations. Sur Tally : onglet « Integrations », puis « Connect » à côté de « Webhooks ».'),
      <>{souder(t('Collez votre adresse dans la case de l’adresse, ou « URL ».'))}{adresseEtape}</>,
      t('Remplissez vous-même votre formulaire. Votre demande doit apparaître dans vos demandes de devis.'),
    ],
  }

  const champAlerte = <form onSubmit={e => { e.preventDefault(); void agir('alerte', { action: 'alerte', adresse: adresse.trim() }) }} className="mt-2.5">
    <input type="url" inputMode="url" autoComplete="off" aria-label={t('Adresse donnée par votre outil')} value={adresse} onChange={e => setAdresse(e.target.value)} placeholder="https://" className={CHAMP} />
    {erreur?.ou === 'alerte' && <div className="mt-2.5"><Constat ton="rouge" role="alert">{erreur.texte}</Constat></div>}
    {!adresse.trim() || adresse.trim() !== etat.adresseAlerte
      ? <button type="submit" disabled={!!occupe || !adresse.trim()} className={`${BOUTON} mt-2 w-full text-white`} style={{ background: 'var(--v2-color-accent)', ...PRESSION }}>{occupe === 'alerte' ? t('Enregistrement…') : t('Enregistrer')}</button>
      : etat.adresseAlerte && <button type="button" disabled={!!occupe} onClick={() => void agir('alerte', { action: 'essayer' })} className={`${SECOND} mt-2 w-full`} style={PRESSION}>{occupe === 'essayer' ? t('Envoi en cours…') : t('Envoyer un essai')}</button>}
  </form>
  const finOutil = [
    <>{t('Collez cette adresse ici, enregistrez, puis envoyez un essai.')}{champAlerte}</>,
    t('Dans votre outil, ajoutez la suite : arrêter les relances de ce client. Le message reçu contient son téléphone et son e-mail.'),
  ]
  const etapesOutil: Record<Prevenu, ReactNode[]> = {
    make: [t('Dans Make, créez un scénario. Ajoutez « Webhooks », puis « Custom webhook ».'), t('Touchez « Create a webhook », puis « Save », et copiez l’adresse sous « Webhook URL ». N’ajoutez pas de clé « API key » : WashBoard ne pourrait plus écrire à Make.'), ...finOutil, t('Enregistrez le scénario, puis activez-le avec l’interrupteur en haut de l’écran de Make.')],
    zapier: [t('Dans Zapier, créez un Zap. Choisissez « Webhooks by Zapier », puis « Catch Hook ». Zapier le réserve à ses offres payantes.'), t('Copiez l’adresse que Zapier affiche.'), ...finOutil],
    autre: [t('Dans votre outil, cherchez « Webhook » ou « Webhook entrant » et créez-en un.'), t('Copiez l’adresse qu’il vous donne.'), ...finOutil],
  }

  const LIEN = `min-h-11 text-[14px] ${corpsFort} ${GRIS} underline decoration-[color:var(--v2-filet-fort)] underline-offset-4`
  const pastille = (couleur: string) => <span className="mt-[6px] h-[7px] w-[7px] shrink-0 rounded-full" style={{ background: couleur }} aria-hidden />

  const contenu = <div className={grandEcran ? 'text-[color:var(--v2-color-encre)] [font-family:var(--font-archivo)]' : 'max-w-3xl mx-auto -mx-3 sm:-mx-4 -mt-6 px-3 sm:px-4 pt-3 pb-6 bg-[color:var(--v2-color-fond)] text-[color:var(--v2-color-encre)] [font-family:var(--font-archivo)]'}>
    <div className="flex items-center gap-3 pb-4">
      <RetourV2 href="/dashboard/parametres/outils" label={t('Mes outils')} ariaLabel={t('Retour à Mes outils')} />
      <LogoOutil id={outil} taille={48} />
      <h1 className={`min-w-0 flex-1 text-[22px] leading-tight ${titre}`}>{t(nomOutil(outil))}</h1>
    </div>

    {parLien && <section aria-label={t('Votre pub ouvre votre page de réservation')} className={CARTE}>
      <Verdict titre={t('Votre pub ouvre votre page de réservation')}>{t('Le client touche votre pub, choisit son créneau et réserve. WashBoard compte les réservations qui viennent de Google.')}</Verdict>
      <Etapes etapes={[
        <>{t('Copiez votre lien.')}
          <p className={`mt-2.5 break-all rounded-[var(--v2-radius-bouton)] bg-[color:var(--v2-filet)] px-3 py-2.5 text-[13px] ${corps}`}>{lienPub.replace(/^https?:\/\/(www\.)?/, '')}</p>
          <button type="button" onClick={() => void copier('pub', lienPub)} className={`${BOUTON} mt-2 w-full gap-2 text-white`} style={{ background: 'var(--v2-color-accent)', ...PRESSION }}>{libelleCopie('pub', t('Copier mon lien'))}</button>
        </>,
        t('Dans Google Ads, ouvrez « Campagnes », puis « Annonces ». Touchez le crayon de votre pub, puis « Modifier ».'),
        t('Remplacez l’adresse sous « URL finale » par votre lien, puis enregistrez.'),
      ]} />
      <p className={`mt-4 border-t border-[color:var(--v2-filet)] pt-3.5 text-[13.5px] leading-snug ${corps}`}><span className={corpsFort}>{t('Pas encore de pub ?')}</span> {t('Collez ce même lien quand Google vous demande l’adresse de votre site.')}</p>
    </section>}

    {parLien && <button type="button" aria-expanded={formulaires} onClick={() => setFormulaires(v => !v)} className={`mt-3 flex w-full items-center gap-3 text-left ${CARTE}`}>
      <span className="min-w-0 flex-1">
        <span className={`block text-[15px] ${corpsFort}`}>{t('Vous avez déjà des formulaires Google ?')}</span>
        <span className={`mt-1 block text-[13.5px] leading-snug ${corps} ${GRIS}`}>{t('Google les réserve aux comptes qui font de la pub depuis un moment. Vous n’en avez pas ? Le lien suffit.')}</span>
      </span>
      <ChevronDown size={18} aria-hidden className={`shrink-0 transition-transform motion-reduce:transition-none ${formulaires ? 'rotate-180' : ''}`} />
    </button>}

    {recoitDesDemandes(outil) ? (!parLien || formulaires) && <section aria-label={t(nomOutil(outil))} className={parLien ? `mt-3 ${CARTE}` : CARTE}>
      <Verdict titre={t('À faire une seule fois')}>{t('Ensuite, chaque formulaire rempli arrive tout seul dans vos demandes de devis, et vous êtes prévenu.')}</Verdict>
      <Etapes etapes={etapesPub[outil as Pub]} />
      {!parLien && <div className="mt-4 border-t border-[color:var(--v2-filet)] pt-3.5">
        <p className={`text-[13.5px] leading-snug ${corps}`}><span className={corpsFort}>{t('Trop long ?')}</span> {t('Remplacez le formulaire de votre pub par le lien de votre page WashBoard. Le client réserve directement, et vous n’avez rien à relier.')}</p>
        <button type="button" onClick={() => void copier('page', lienPage)} className={`${SECOND} mt-3 w-full gap-2`} style={PRESSION}>{libelleCopie('page', t('Copier le lien de ma page'))}</button>
      </div>}
      {erreur?.ou === 'reception' && <div className="mt-3"><Constat ton="rouge" role="alert">{erreur.texte}</Constat></div>}
      {etat.adresseDepot && <div className="mt-4 border-t border-[color:var(--v2-filet)] pt-3">
        <p role="status" className={`flex items-start gap-2 text-[13.5px] leading-snug ${corps}`}>
          {pastille(etat.derniereDemande ? 'var(--v2-color-vert)' : 'var(--v2-color-gris)')}
          {etat.derniereDemande ? t('Ça marche. Dernier envoi reçu le {date}.', { date: quand(etat.derniereDemande) }) : t('Votre adresse est prête. Aucune demande reçue pour l’instant.')}
        </p>
        <p className={`mt-1.5 text-[13px] leading-snug ${corps} ${GRIS}`}>{t('Facebook, Google et votre site utilisent la même adresse : l’arrêter coupe les trois.')}</p>
        <button type="button" disabled={!!occupe} onClick={() => void agir('reception', { action: 'reception', active: false })} className={LIEN}>{occupe === 'reception' ? t('Arrêt…') : t('Ne plus recevoir')}</button>
      </div>}
    </section> : <section aria-label={t(nomOutil(outil))} className={CARTE}>
      <Verdict titre={t('À faire une seule fois')}>{t('Ensuite, WashBoard prévient votre outil à chaque réservation ou annulation. Il sait alors qui ne plus relancer.')}</Verdict>
      {prevenu && prevenu !== outil && <div className="mt-3"><Constat ton="ambre">{t('WashBoard prévient déjà un autre outil ({nom}). Il n’en prévient qu’un à la fois : une nouvelle adresse le remplace.', { nom: t(nomOutil(prevenu)) })}</Constat></div>}
      <Etapes etapes={etapesOutil[outil as Prevenu]} />
      {prevenu === outil && <div className="mt-4 border-t border-[color:var(--v2-filet)] pt-3">
        <p role="status" className={`flex items-start gap-2 text-[13.5px] leading-snug ${corps}`}>
          {pastille(etat.derniereAlerteOk === null ? 'var(--v2-color-gris)' : etat.derniereAlerteOk ? 'var(--v2-color-vert)' : 'var(--v2-color-rouge)')}
          {!etat.derniereAlerte ? t('Votre outil est relié. Aucun message envoyé pour l’instant.')
            : etat.derniereAlerteOk ? t('Ça marche. Votre outil a reçu le message du {date}.', { date: quand(etat.derniereAlerte) }) : t('Votre outil n’a pas répondu au message du {date}.', { date: quand(etat.derniereAlerte) })}
        </p>
        <button type="button" disabled={!!occupe} onClick={() => void agir('alerte', { action: 'alerte', adresse: '' })} className={LIEN}>{t('Ne plus prévenir cet outil')}</button>
      </div>}
    </section>}

    {(etat.adresseDepot || etat.adresseAlerte) && <section aria-label={t('Quelqu’un s’en occupe pour vous ?')} className={`mt-3 ${CARTE}`}>
      <h2 className={`text-[17px] leading-tight ${titre}`}>{t('Quelqu’un s’en occupe pour vous ?')}</h2>
      <p className={`mt-1.5 text-[13.5px] leading-snug ${corps} ${GRIS}`}>{t('Copiez le mode d’emploi et envoyez-le à la personne qui gère votre site ou vos pubs. Il contient votre adresse secrète : ne le publiez pas.')}</p>
      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1">
        <button type="button" onClick={() => void copier('explications', explications)} className={`${SECOND} gap-2`} style={PRESSION}>{libelleCopie('explications', t('Copier le mode d’emploi'))}</button>
        {etat.secretAlerte && <button type="button" onClick={() => void copier('secret', etat.secretAlerte!)} className={LIEN}>{copie?.cle === 'secret' ? (copie.ok ? t('Copié') : t('Copie impossible')) : t('Copier la clé de signature')}</button>}
        <button type="button" onClick={() => { setErreur(null); setRenouveler(true) }} className={LIEN}>{t('Changer mes clés')}</button>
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
