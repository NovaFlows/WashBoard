'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ChevronLeft, ChevronRight, MoreHorizontal, Phone, Plus } from 'lucide-react'
import AddressAutocomplete from '@/components/ui/AddressAutocomplete'
import { Feuille, BOUTON, CHAMP, ETIQUETTE, PRESSION, corps, corpsFort, titre } from '@/components/dashboard/FeuilleV2'
import { Constat, ConfirmationSuppression, nom } from '@/components/dashboard/PrestationsUiV2'
import FeuilleActionsDocumentV2 from '@/components/dashboard/FeuilleActionsDocumentV2'
import type { EntrepriseProfile, Site } from '@/lib/entrepriseProfile'
import type { ResumeClient } from '@/lib/listeClients'
import { rechercherClients } from '@/lib/listeClients'
import {
  ajouterSite, creerEntreprise, modifierEntreprise, modifierSite, rattacherEntreprise,
  supprimerEntreprise, supprimerSite,
} from '@/lib/clientsApi'
import { lireDocuments, envoyerDocument, marquerPayee } from '@/lib/documentsApi'
import type { Document } from '@/lib/documents'
import { FUSEAU } from '@/lib/dateUtils'
import { useT , useLocale } from '@/components/i18n/I18nProvider'

// Fiche entreprise — proposition de Yanis (canevas du 2026-09-28), construite le même jour.
// Réservée à la PWA installée, comme le reste de Clients (voir ClientsView.tsx).
//
// Toute l'agrégation (chiffre d'affaires, véhicules, derniers passages) vient de
// `buildEntrepriseProfile` (lib/entrepriseProfile.ts), calculée dans le navigateur à partir
// des MÊMES réservations et documents que le reste de l'écran — cet écran n'a sa propre requête
// que pour ce qui n'existe nulle part ailleurs : le nom, le délai de paiement, les sites, et le
// rattachement des contacts (tables `entreprises`, `sites`, `clients.entreprise_id`).
//
// Chaque écriture (site, entreprise, rattachement) se suit d'un `router.refresh()` : les
// données viennent d'un composant serveur (`clients/page.tsx`), pas d'une lecture propre à cet
// écran — même schéma que `ProfilV2.tsx`.
//
// Écart assumé : le total « au total » est TOUT L'HISTORIQUE, pas « cette année » comme le
// canevas de Yanis — aucun autre chiffre de la fiche client ne se borne à l'année en cours
// (`ClientProfile.totalRevenue` non plus), introduire cette seule exception ici aurait été
// incohérent avec le reste du produit.

const euros = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 })

function initiales(texte: string): string {
  const mots = texte.trim().split(/\s+/).filter(Boolean)
  if (mots.length === 0) return '?'
  if (mots.length === 1) return mots[0].slice(0, 2).toUpperCase()
  return (mots[0][0] + mots[mots.length - 1][0]).toUpperCase()
}

function dateCourte(iso: string, maintenant: number, loc = 'fr-FR'): string {
  const d = new Date(iso)
  const memeAnnee = d.getFullYear() === new Date(maintenant).getFullYear()
  return d.toLocaleDateString(loc, {
    day: 'numeric', month: 'short', ...(memeAnnee ? {} : { year: 'numeric' }), timeZone: FUSEAU,
  })
}

// ── Rattacher un contact ─────────────────────────────────────────────────────

/** Un contact est un client déjà connu (au moins une réservation ou un document) — voir
 *  l'en-tête de `lib/entrepriseProfile.ts` pour pourquoi on ne peut pas en créer un de zéro
 *  ici. La recherche porte sur le même fichier clients que l'écran Clients. */
function FeuilleAjouterContactV2({
  candidats, onEnregistrer, onClose,
}: {
  candidats: ResumeClient[]
  onEnregistrer: (cle: string, role: string) => Promise<string | null>
  onClose: () => void
}) {
  const t = useT()
  const [recherche, setRecherche] = useState('')
  const [choisi, setChoisi] = useState<ResumeClient | null>(null)
  const [role, setRole] = useState('')
  const [enCours, setEnCours] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const resultats = rechercherClients(candidats, recherche).slice(0, 20)

  async function soumettre() {
    if (!choisi || enCours) return
    setEnCours(true)
    setErreur(null)
    const message = await onEnregistrer(choisi.cle, role)
    setEnCours(false)
    if (message) setErreur(message)
  }

  return (
    <Feuille
      titre={t('Rattacher un contact')}
      sousTitre={choisi ? undefined : t('Choisissez un client déjà connu')}
      onClose={onClose}
      pied={choisi ? (
        <button type="button" onClick={() => void soumettre()} disabled={enCours} className={`${BOUTON} w-full text-[color:var(--v2-color-sur-accent)]`} style={{ background: 'var(--v2-color-accent)', ...PRESSION }}>
          {enCours ? t('Rattachement…') : t('Rattacher')}
        </button>
      ) : undefined}
    >
      {erreur && <div className="mb-3"><Constat ton="rouge" role="alert">{erreur}</Constat></div>}
      {choisi ? (
        <div className="space-y-4">
          <div className="rounded-[var(--v2-radius-carte)] border border-[color:var(--v2-filet)] px-3.5 py-3">
            <p className={`text-[15px] ${nom}`}>{choisi.name}</p>
            <p className={`mt-0.5 text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>{choisi.phone || choisi.email}</p>
          </div>
          <div>
            <label htmlFor="role-contact" className={ETIQUETTE}>{t('Son rôle (facultatif)')}</label>
            <input
              id="role-contact" className={CHAMP} value={role} onChange={e => setRole(e.target.value)}
              placeholder={t('Chef d’atelier, comptabilité…')} maxLength={200}
            />
          </div>
          <button type="button" onClick={() => setChoisi(null)} className={`text-[13px] ${corpsFort}`} style={{ color: 'var(--v2-color-accent)' }}>
            {t('Choisir un autre client')}
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          <input
            type="search" inputMode="search" value={recherche} onChange={e => setRecherche(e.target.value)}
            placeholder={t('Nom, téléphone, adresse')} aria-label={t('Rechercher un client')} className={CHAMP} autoFocus
          />
          {candidats.length === 0 ? (
            <p className={`py-4 text-[13.5px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>
              {t('Tous vos clients sont déjà rattachés à une entreprise.')}
            </p>
          ) : (
            <ul className="divide-y divide-[color:var(--v2-filet)]">
              {resultats.map(c => (
                <li key={c.cle}>
                  <button type="button" onClick={() => setChoisi(c)} className="flex w-full items-center gap-3 py-2.5 text-left">
                    <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[12px] ${corpsFort} bg-[color:var(--v2-filet)]`}>
                      {initiales(c.name)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={`block truncate text-[14.5px] ${nom}`}>{c.name}</span>
                      <span className={`block truncate text-[12.5px] ${corps} text-[color:var(--v2-color-gris)]`}>{c.phone || c.email}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Feuille>
  )
}

// ── Ajouter / modifier un site ───────────────────────────────────────────────

function FeuilleSiteV2({
  site, entrepriseId, onEnregistre, onSupprime, onClose,
}: {
  /** `null` : création. */
  site: Site | null
  entrepriseId: string
  onEnregistre: () => void
  onSupprime: () => void
  onClose: () => void
}) {
  const t = useT()
  const [adresse, setAdresse] = useState(site?.adresse ?? '')
  const [note, setNote] = useState(site?.note ?? '')
  const [enCours, setEnCours] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const [suppression, setSuppression] = useState(false)
  const [suppressionEnCours, setSuppressionEnCours] = useState(false)
  const [suppressionErreur, setSuppressionErreur] = useState<string | null>(null)

  async function enregistrer() {
    if (enCours) return
    if (!adresse.trim()) { setErreur(t('Indiquez l’adresse du site.')); return }
    setEnCours(true)
    setErreur(null)
    const r = site
      ? await modifierSite(site.id, adresse, note)
      : await ajouterSite(entrepriseId, adresse, note)
    setEnCours(false)
    if (!r.ok) { setErreur(r.message); return }
    onEnregistre()
  }

  async function confirmerSuppression() {
    if (!site || suppressionEnCours) return
    setSuppressionEnCours(true)
    setSuppressionErreur(null)
    const r = await supprimerSite(site.id)
    setSuppressionEnCours(false)
    if (!r.ok) { setSuppressionErreur(r.message); return }
    onSupprime()
  }

  if (suppression && site) {
    return (
      <ConfirmationSuppression
        titre={t('Supprimer ce site ?')}
        texte={t('Son adresse et ses instructions d’accès disparaissent.')}
        enCours={suppressionEnCours}
        erreur={suppressionErreur}
        onConfirmer={() => void confirmerSuppression()}
        onClose={() => setSuppression(false)}
      />
    )
  }

  return (
    <Feuille
      titre={site ? t('Modifier le site') : t('Nouveau site')}
      onClose={onClose}
      pied={
        <button type="button" onClick={() => void enregistrer()} disabled={enCours} className={`${BOUTON} w-full text-[color:var(--v2-color-sur-accent)]`} style={{ background: 'var(--v2-color-accent)', ...PRESSION }}>
          {enCours ? t('Enregistrement…') : t('Enregistrer')}
        </button>
      }
    >
      <div className="space-y-4">
        {erreur && <Constat ton="rouge" role="alert">{erreur}</Constat>}
        <div>
          <label htmlFor="site-adresse" className={ETIQUETTE}>{t('Adresse')}</label>
          <AddressAutocomplete value={adresse} onChange={setAdresse} className={CHAMP} placeholder={t('12 avenue de la Somme, Mérignac')} />
        </div>
        <div>
          <label htmlFor="site-note" className={ETIQUETTE}>{t('Instructions d’accès (facultatif)')}</label>
          <textarea
            id="site-note" value={note} onChange={e => setNote(e.target.value)} rows={3} maxLength={500}
            placeholder={t('Parking arrière, point d’eau à droite…')}
            className={`w-full min-w-0 resize-none rounded-[var(--v2-radius-bouton)] border border-[color:var(--v2-filet-fort)] bg-[color:var(--v2-color-surface)] px-3 py-2.5 text-[16px] ${corps} text-[color:var(--v2-color-encre)] placeholder:text-[color:var(--v2-color-gris)] focus:outline-none focus:ring-2 focus:ring-[color:var(--v2-color-accent)]/40`}
          />
        </div>
        {site && (
          <button type="button" onClick={() => setSuppression(true)} className={`text-[13px] ${corpsFort}`} style={{ color: 'var(--v2-color-rouge)' }}>
            {t('Supprimer ce site')}
          </button>
        )}
      </div>
    </Feuille>
  )
}

// ── Modifier le nom / délai de paiement ──────────────────────────────────────

function FeuilleInfosEntrepriseV2({
  id, nom: nomActuel, delaiPaiementJours, onEnregistre, onClose,
}: {
  id: string
  nom: string
  delaiPaiementJours: number | null
  onEnregistre: () => void
  onClose: () => void
}) {
  const t = useT()
  const [nomSaisi, setNomSaisi] = useState(nomActuel)
  const [delai, setDelai] = useState(delaiPaiementJours !== null ? String(delaiPaiementJours) : '')
  const [enCours, setEnCours] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)

  async function enregistrer() {
    if (enCours) return
    if (!nomSaisi.trim()) { setErreur(t('Indiquez le nom de l’entreprise.')); return }
    setEnCours(true)
    setErreur(null)
    const r = await modifierEntreprise(id, {
      nom: nomSaisi.trim(),
      delaiPaiementJours: delai.trim() ? Number(delai) : null,
    })
    setEnCours(false)
    if (!r.ok) { setErreur(r.message); return }
    onEnregistre()
  }

  return (
    <Feuille
      titre={t('Modifier l’entreprise')}
      onClose={onClose}
      pied={
        <button type="button" onClick={() => void enregistrer()} disabled={enCours} className={`${BOUTON} w-full text-[color:var(--v2-color-sur-accent)]`} style={{ background: 'var(--v2-color-accent)', ...PRESSION }}>
          {enCours ? t('Enregistrement…') : t('Enregistrer')}
        </button>
      }
    >
      <div className="space-y-4">
        {erreur && <Constat ton="rouge" role="alert">{erreur}</Constat>}
        <div>
          <label htmlFor="entreprise-nom" className={ETIQUETTE}>{t('Nom')}</label>
          <input id="entreprise-nom" className={CHAMP} value={nomSaisi} onChange={e => setNomSaisi(e.target.value)} maxLength={200} />
        </div>
        <div>
          <label htmlFor="entreprise-delai" className={ETIQUETTE}>{t('Délai de paiement, en jours (facultatif)')}</label>
          <input
            id="entreprise-delai" type="number" inputMode="numeric" min={0} max={3650} className={CHAMP}
            value={delai} onChange={e => setDelai(e.target.value)} placeholder="30"
          />
        </div>
      </div>
    </Feuille>
  )
}

// ── Écran principal ───────────────────────────────────────────────────────────

type SousFeuille =
  | { quoi: 'options' }
  | { quoi: 'infos' }
  | { quoi: 'contact' }
  | { quoi: 'site'; site: Site | null }
  | { quoi: 'supprimer' }

export default function FicheEntrepriseV2({
  profil, clientsDisponibles, nomLaveur, onOuvrirContact, onClose,
}: {
  profil: EntrepriseProfile
  /** Clients pas encore rattachés à CETTE entreprise — voir `FeuilleAjouterContactV2`. */
  clientsDisponibles: ResumeClient[]
  /** Signature du message WhatsApp d'une facture ouverte depuis l'alerte « impayées ». */
  nomLaveur: string
  onOuvrirContact: (cle: string) => void
  onClose: () => void
}) {
  const loc = useLocale()
  const t = useT()
  const router = useRouter()
  const [maintenant] = useState(() => Date.now())
  const [feuille, setFeuille] = useState<SousFeuille | null>(null)
  const [suppressionEnCours, setSuppressionEnCours] = useState(false)
  const [suppressionErreur, setSuppressionErreur] = useState<string | null>(null)
  const { entreprise, sites, contacts, totalRevenue, vehicules, derniersPassages, devisEnAttente, facturesImpayees } = profil

  // Ouvrir une facture depuis l'alerte « impayées » (Alexandre, 2026-09-28 : « quand je clique
  // sur la notification de la facture […] il faut que ça m'affiche la facture avec télécharger
  // envoyer etc »). `EntrepriseProfile` ne porte que `ClientDocument` — une forme minimale,
  // volontairement sans les mentions légales du laveur (voir `lib/clientProfile.ts`) — donc pas
  // de quoi ouvrir la MÊME feuille que Documents et factures, qui en a besoin. On va chercher le
  // document complet à la demande, une seule fois, plutôt que d'alourdir tout l'écran Clients
  // pour un geste occasionnel.
  const [documentsCharges, setDocumentsCharges] = useState<Document[] | null>(null)
  const [factureOuverteId, setFactureOuverteId] = useState<string | null>(null)
  const [chargementFacture, setChargementFacture] = useState(false)
  const [occupeFacture, setOccupeFacture] = useState(false)
  const [erreurFacture, setErreurFacture] = useState<string | null>(null)
  const factureOuverte = factureOuverteId ? documentsCharges?.find(d => d.id === factureOuverteId) ?? null : null

  async function ouvrirFacture(id: string) {
    setErreurFacture(null)
    setFactureOuverteId(id)
    if (documentsCharges) return
    setChargementFacture(true)
    const r = await lireDocuments()
    setChargementFacture(false)
    if (!r.ok) { setErreurFacture(r.message); setFactureOuverteId(null); return }
    setDocumentsCharges(r.data)
  }

  async function marquerFacturePayee(paye: boolean) {
    if (!factureOuverte || occupeFacture) return
    setOccupeFacture(true)
    setErreurFacture(null)
    const r = await marquerPayee(factureOuverte.id, paye)
    setOccupeFacture(false)
    if (!r.ok) { setErreurFacture(r.message); return }
    // Optimiste, comme Documents et factures : la fiche entreprise (totalRevenue,
    // facturesImpayees) se recalculera au prochain rendu serveur, `router.refresh()` ci-dessous.
    setDocumentsCharges(ds => (ds ?? []).map(d => (d.id === factureOuverte.id ? { ...d, paye_le: paye ? new Date().toISOString() : null } : d)))
    router.refresh()
  }

  async function envoyerFacture() {
    if (!factureOuverte || occupeFacture) return
    setOccupeFacture(true)
    setErreurFacture(null)
    const r = await envoyerDocument(factureOuverte.id)
    setOccupeFacture(false)
    if (!r.ok) { setErreurFacture(r.message); return }
    setDocumentsCharges(ds => (ds ?? []).map(d => (d.id === factureOuverte.id ? { ...d, envoye_le: new Date().toISOString() } : d)))
  }

  function apresEcriture() {
    setFeuille(null)
    router.refresh()
  }

  async function confirmerSuppression() {
    if (suppressionEnCours) return
    setSuppressionEnCours(true)
    setSuppressionErreur(null)
    const r = await supprimerEntreprise(entreprise.id)
    setSuppressionEnCours(false)
    if (!r.ok) { setSuppressionErreur(r.message); return }
    router.refresh()
    onClose()
  }

  // Premier contact joignable : c'est lui que le bouton Appeler compose, et lui qui pré-remplit
  // un nouveau devis — faute d'un contact « principal » désigné (rien dans le canevas de Yanis
  // ne distingue un contact des autres).
  const contactPrincipal = contacts.find(c => c.profile?.phone)?.profile ?? contacts[0]?.profile ?? null
  const premierTelephone = contacts.find(c => c.profile?.phone)?.profile?.phone ?? null

  // « + Devis » pré-rempli avec l'entreprise et son contact principal (Alexandre, 2026-09-28 :
  // « il faut que ce soit pré rempli avec les informations de l'entreprise dans le devis ») —
  // transporté par l'adresse, lue par `DocumentsV2.tsx` au même titre que `nouveau=1`. Rien à
  // pré-remplir sans contact joignable : le lien reste simple, sans paramètres inutiles.
  const hrefNouveauDevis = (() => {
    const params = new URLSearchParams({ nouveau: '1' })
    if (contactPrincipal) {
      params.set('entreprise', entreprise.nom)
      if (contactPrincipal.name) params.set('nom', contactPrincipal.name)
      if (contactPrincipal.phone) params.set('tel', contactPrincipal.phone)
      if (contactPrincipal.email) params.set('email', contactPrincipal.email)
      if (contactPrincipal.addresses[0]) params.set('adresse', contactPrincipal.addresses[0])
    }
    return `/dashboard/chiffres/documents?${params.toString()}`
  })()

  return (
    <div className="max-w-3xl mx-auto -mx-3 sm:-mx-4 -mt-6 px-3 sm:px-4 pt-3 pb-6 bg-[color:var(--v2-color-fond)] text-[color:var(--v2-color-encre)] [font-family:var(--font-archivo)]">
      <div className="flex items-center gap-1 pb-2">
        <button type="button" onClick={onClose} aria-label={t('Retour à Clients')} className="-ml-2 flex h-11 w-11 shrink-0 items-center justify-center text-[color:var(--v2-color-encre)]">
          <ChevronLeft size={22} strokeWidth={2} />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className={`truncate text-[24px] leading-none ${titre}`}>{entreprise.nom}</h1>
          <p className={`mt-1.5 text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('{length} site{v1} · {v2} contact{v3}', { length: sites.length, v1: sites.length > 1 ? 's' : '', v2: contacts.length, v3: contacts.length > 1 ? 's' : '' })}</p>
        </div>
        <button
          type="button" onClick={() => setFeuille({ quoi: 'options' })} aria-label={t('Options de l’entreprise')}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[color:var(--v2-color-gris)] hover:bg-[color:var(--v2-filet)] hover:text-[color:var(--v2-color-encre)]"
        >
          <MoreHorizontal size={20} strokeWidth={2} />
        </button>
      </div>

      {erreurFacture && <div className="mt-2"><Constat ton="rouge" role="alert">{erreurFacture}</Constat></div>}

      <dl className="grid grid-cols-3 gap-3 mt-3">
        <div className="flex flex-col-reverse">
          <dt className={`m-0 text-[12px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('au total')}</dt>
          <dd className={`m-0 text-[24px] leading-none ${corpsFort} tabular-nums`}>{euros.format(totalRevenue)}</dd>
        </div>
        <div className="flex flex-col-reverse">
          <dt className={`m-0 text-[12px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('véhicules')}</dt>
          <dd className={`m-0 text-[24px] leading-none ${corpsFort} tabular-nums`}>{vehicules}</dd>
        </div>
        <div className="flex flex-col-reverse">
          {/* « délai » et pas juste « paiement » : sans ça, confondu avec « a-t-il payé »
              (Alexandre, 2026-09-28) — ce chiffre est un délai CONVENU, pas un état d'encaissement,
              qui lui vit dans l'alerte « factures impayées » ci-dessous. */}
          <dt className={`m-0 text-[12px] leading-tight ${corps} text-[color:var(--v2-color-gris)]`}>{t('délai paiement')}</dt>
          <dd className={`m-0 text-[24px] leading-none ${corpsFort} tabular-nums`}>
            {entreprise.delaiPaiementJours !== null ? `${entreprise.delaiPaiementJours} j` : '—'}
          </dd>
        </div>
      </dl>

      {/* Une facture émise n'est pas de l'argent reçu tant qu'elle n'est pas encaissée (même
          règle que l'« Encaissé » de Chiffres) — cette alerte est le seul endroit de la fiche
          qui dit qu'il reste quelque chose à percevoir ; « au total » plus haut ne compte QUE
          ce qui est déjà encaissé. */}
      {facturesImpayees.length > 0 && (
        <div className="mt-4 overflow-hidden rounded-[var(--v2-radius-carte)] border border-[color:var(--v2-color-ambre)]/30 bg-[color:var(--v2-color-surface)]">
          <p className={`flex items-center gap-2 px-3.5 pt-3 text-[13px] leading-snug ${corps} text-[color:var(--v2-color-encre)]`}>
            <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: 'var(--v2-color-ambre)' }} aria-hidden />
            {facturesImpayees.length === 1
              ? t('Une facture n’est pas encore encaissée :')
              : t('{length} factures ne sont pas encore encaissées, pour {v1} au total :', { length: facturesImpayees.length, v1: euros.format(facturesImpayees.reduce((s, f) => s + f.document.contenu.totaux.ttc, 0)) })}
          </p>
          <ul className="mt-1 divide-y divide-[color:var(--v2-color-ambre)]/20">
            {facturesImpayees.map(f => (
              <li key={f.document.id}>
                {/* Ouvre la feuille de la facture — télécharger, envoyer, appeler, marquer
                    payée — voir `ouvrirFacture` : c'est de là qu'on encaisse. */}
                <button
                  type="button"
                  onClick={() => void ouvrirFacture(f.document.id)}
                  className="flex w-full items-center gap-2 px-3.5 py-2.5 text-left hover:bg-[color:var(--v2-color-ambre)]/10"
                >
                  <span className="min-w-0 flex-1">
                    <span className={`block text-[13.5px] ${corpsFort}`}>{f.document.numero}</span>
                    <span className={`block text-[12px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('Émise il y a {jours} j · {v1}', { jours: f.jours, v1: euros.format(f.document.contenu.totaux.ttc) })}</span>
                  </span>
                  {chargementFacture && factureOuverteId === f.document.id
                    ? <span className={`text-[12px] ${corps} text-[color:var(--v2-color-gris)]`}>…</span>
                    : <ChevronRight size={16} className="shrink-0 text-[color:var(--v2-color-gris)]" aria-hidden />}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {devisEnAttente.length > 0 && (
        <div className="mt-4 flex items-start gap-2.5 rounded-[var(--v2-radius-carte)] border border-[color:var(--v2-color-ambre)]/30 bg-[color:var(--v2-color-surface)] px-3.5 py-3">
          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: 'var(--v2-color-ambre)' }} aria-hidden />
          <p className={`text-[13px] leading-snug ${corps} text-[color:var(--v2-color-encre)]`}>
            {devisEnAttente.length === 1 ? (
              <>{t('Le devis envoyé il y a {jours} j n’a pas eu de réponse.', { jours: devisEnAttente[0].jours })}</>
            ) : (
              <>{t('{length} devis envoyés sont sans réponse, le plus ancien depuis {jours} j.', { length: devisEnAttente.length, jours: devisEnAttente[0].jours })}</>
            )}
          </p>
        </div>
      )}

      <div className="mt-4 flex gap-2.5">
        {premierTelephone && (
          <a href={`tel:${premierTelephone}`} className={`${BOUTON} flex-1 gap-2 border border-[color:var(--v2-filet-fort)] text-[color:var(--v2-color-encre)]`} style={PRESSION}>
            <Phone size={16} strokeWidth={2} aria-hidden />
            {t('Appeler')}
          </a>
        )}
        <a
          href={hrefNouveauDevis}
          className={`${BOUTON} flex-1 gap-2 text-white`}
          style={{ background: 'var(--v2-color-accent)', ...PRESSION }}
        >
          <Plus size={16} strokeWidth={2.4} aria-hidden />
          {t('Devis')}
        </a>
      </div>

      <section className="mt-6">
        <div className="flex items-center justify-between pb-1.5">
          <h2 className={`text-[14px] ${corpsFort} text-[color:var(--v2-color-gris)]`}>{t('Contacts')}</h2>
          <button type="button" onClick={() => setFeuille({ quoi: 'contact' })} className={`text-[13px] ${corpsFort}`} style={{ color: 'var(--v2-color-accent)' }}>
            {t('+ Contact')}
          </button>
        </div>
        {contacts.length === 0 ? (
          <p className={`py-3 text-[13px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>{t('Aucun contact rattaché.')}</p>
        ) : (
          <ul className="overflow-hidden rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)] divide-y divide-[color:var(--v2-filet)] px-4">
            {contacts.map(c => {
              // Les modèles donnés en réservant priment ; le champ manuel n'ajoute qu'un
              // complément — même règle que la fiche client, ClientProfileModalV2.tsx.
              const vehiculesTexte = [
                c.profile?.vehiculesReserves.length ? c.profile.vehiculesReserves.join(', ') : null,
                c.profile?.vehicules,
              ].filter(Boolean).join(' · ')
              return (
              <li key={c.cle}>
                <button type="button" onClick={() => onOuvrirContact(c.cle)} className="flex w-full items-center gap-3 py-2.5 text-left">
                  <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[12px] ${corpsFort} bg-[color:var(--v2-filet)]`}>
                    {initiales(c.profile?.name ?? c.cle)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-[14.5px] ${nom}`}>{c.profile?.name ?? c.cle}</span>
                    {c.role && <span className={`block truncate text-[12.5px] ${corps} text-[color:var(--v2-color-gris)]`}>{c.role}</span>}
                    {vehiculesTexte && <span className={`block truncate text-[12.5px] ${corps} text-[color:var(--v2-color-gris)]`}>{vehiculesTexte}</span>}
                  </span>
                  {c.profile?.phone && (
                    <a href={`tel:${c.profile.phone}`} onClick={e => e.stopPropagation()} aria-label={`Appeler ${c.profile.name}`} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[color:var(--v2-color-gris)] hover:bg-[color:var(--v2-filet)]">
                      <Phone size={15} strokeWidth={2} />
                    </a>
                  )}
                </button>
              </li>
              )
            })}
          </ul>
        )}
      </section>

      <section className="mt-6">
        <div className="flex items-center justify-between pb-1.5">
          <h2 className={`text-[14px] ${corpsFort} text-[color:var(--v2-color-gris)]`}>{t('Sites')}</h2>
          <button type="button" onClick={() => setFeuille({ quoi: 'site', site: null })} className={`text-[13px] ${corpsFort}`} style={{ color: 'var(--v2-color-accent)' }}>
            {t('+ Site')}
          </button>
        </div>
        {sites.length === 0 ? (
          <p className={`py-3 text-[13px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>{t('Aucun site pour l’instant.')}</p>
        ) : (
          <ul className="overflow-hidden rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)] divide-y divide-[color:var(--v2-filet)] px-4">
            {sites.map(s => (
              <li key={s.id}>
                <button type="button" onClick={() => setFeuille({ quoi: 'site', site: s })} className="flex w-full items-start gap-1 py-2.5 text-left">
                  <span className="min-w-0 flex-1">
                    <span className={`block text-[14.5px] leading-snug ${nom}`}>{s.adresse}</span>
                    {s.note && <span className={`mt-0.5 block text-[12.5px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>{s.note}</span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {derniersPassages.length > 0 && (
        <section className="mt-6 border-t border-[color:var(--v2-filet)] pt-1">
          <h2 className="sr-only">{t('Derniers passages')}</h2>
          <ol>
            {derniersPassages.slice(0, 10).map(b => (
              <li key={b.id} className="flex items-baseline justify-between gap-2 py-2.5">
                <span className="min-w-0">
                  <span className={`text-[14.5px] ${nom}`}>{b.services?.name ?? 'Prestation'}</span>
                  <span className={`ml-2 text-[12.5px] ${corps} text-[color:var(--v2-color-gris)]`}>{dateCourte(b.scheduled_at, maintenant, loc)}</span>
                </span>
                <span className={`shrink-0 text-[14px] ${corpsFort} tabular-nums`}>{b.booked_price ?? b.services?.price ?? 0} €</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      {feuille?.quoi === 'options' && (
        <Feuille titre={entreprise.nom} onClose={() => setFeuille(null)}>
          <div className="divide-y divide-[color:var(--v2-filet)]">
            <button
              type="button"
              onClick={() => setFeuille({ quoi: 'infos' })}
              className={`flex h-11 w-full items-center text-left text-[15px] ${corpsFort}`}
            >
              {t('Modifier le nom et le délai de paiement')}
            </button>
            <button
              type="button"
              onClick={() => setFeuille({ quoi: 'supprimer' })}
              className={`flex h-11 w-full items-center text-left text-[15px] ${corpsFort}`}
              style={{ color: 'var(--v2-color-rouge)' }}
            >
              {t('Supprimer cette entreprise')}
            </button>
          </div>
        </Feuille>
      )}

      {feuille?.quoi === 'supprimer' && (
        <ConfirmationSuppression
          titre={`Supprimer « ${entreprise.nom} » ?`}
          texte={t('Ses sites disparaissent avec elle. Ses contacts redeviennent de simples clients : ils gardent toutes leurs réservations et leurs documents, rien n\'est supprimé de leur côté.')}
          enCours={suppressionEnCours}
          erreur={suppressionErreur}
          onConfirmer={() => void confirmerSuppression()}
          onClose={() => setFeuille(null)}
        />
      )}

      {feuille?.quoi === 'infos' && (
        <FeuilleInfosEntrepriseV2
          id={entreprise.id} nom={entreprise.nom} delaiPaiementJours={entreprise.delaiPaiementJours}
          onEnregistre={apresEcriture} onClose={() => setFeuille(null)}
        />
      )}

      {feuille?.quoi === 'contact' && (
        <FeuilleAjouterContactV2
          candidats={clientsDisponibles}
          onEnregistrer={async (cle, role) => {
            const r = await rattacherEntreprise(cle, entreprise.id, role)
            if (!r.ok) return r.message
            apresEcriture()
            return null
          }}
          onClose={() => setFeuille(null)}
        />
      )}

      {feuille?.quoi === 'site' && (
        <FeuilleSiteV2
          site={feuille.site} entrepriseId={entreprise.id}
          onEnregistre={apresEcriture} onSupprime={apresEcriture} onClose={() => setFeuille(null)}
        />
      )}

      {factureOuverte && (
        <FeuilleActionsDocumentV2
          document={factureOuverte}
          nomLaveur={nomLaveur}
          occupe={occupeFacture}
          onEnvoyer={() => void envoyerFacture()}
          onRepondre={() => {}}
          onFacturer={() => {}}
          onPlanifier={() => {}}
          onPayer={paye => void marquerFacturePayee(paye)}
          onSupprimer={() => {}}
          onClose={() => { setFactureOuverteId(null); setErreurFacture(null) }}
        />
      )}
    </div>
  )
}

/** Crée une entreprise puis y rattache le contact — utilisé par la Fiche client quand aucune
 *  entreprise n'existe encore (voir ClientProfileModalV2.tsx, « Rattacher à une entreprise »). */
export async function creerEtRattacher(nomEntreprise: string, cle: string, role: string): Promise<{ id: string } | string> {
  const creation = await creerEntreprise(nomEntreprise, null)
  if (!creation.ok) return creation.message
  const rattachement = await rattacherEntreprise(cle, creation.data.id, role)
  if (!rattachement.ok) return rattachement.message
  return creation.data
}
