'use client'

import { useEffect, useRef, useState } from 'react'
import { Minus, Plus, Trash2 } from 'lucide-react'
import { Feuille, BOUTON, CHAMP, ETIQUETTE, PRESSION, corps, corpsFort, puce } from '@/components/dashboard/FeuilleV2'
import { Constat } from '@/components/dashboard/PrestationsUiV2'
import { Bloc } from '@/components/dashboard/ReglageAutomatismeV2'
import AdresseV2 from '@/components/dashboard/AdresseV2'
import { montantNombre } from '@/lib/depenses'
import {
  dateDansNJours, ligneVide, saisieNeuve, totalDocument, validerDocument,
  VALIDITE_DEVIS_JOURS, type GenreDocument, type LigneSaisie, type SaisieDocument,
} from '@/lib/documents'
import { useT } from '@/components/i18n/I18nProvider'
import ChampTelephone from '@/components/ui/ChampTelephone'
import { useIndicatifLaveur } from '@/components/TelephoneLaveurContext'
import { categoriesDesPrestations, designationLigne, devisPourCategorie, type PrestationDevis } from '@/lib/prestationsDevis'
import { DUREES_DEVIS, type DemandeDevis } from '@/lib/demandesDevis'
import type { ObjetReservation } from '@/lib/objetReservation'
import PhotosDemande from '@/components/booking/PhotosDemande'
import { formatDureeFr } from '@/lib/pricing'

// « Nouveau devis · Nouvelle facture » — feuille du bas de l'écran Devis et factures (PWA).
//
// Un seul formulaire pour les deux : à part la validité (le devis) et la date de prestation
// (la facture), tout est identique. Deux formulaires auraient divergé, et le laveur aurait dû
// apprendre deux écrans pour un même geste.
//
// Les prix se saisissent TTC, comme sur la page de réservation : c'est ce que le client paie.
// La TVA, si le laveur y est assujetti, est extraite à la construction du document.

const euros = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' })

type Prestation = PrestationDevis

/** Les mots du formulaire selon ce qu'on nettoie. */
const MOTS: Record<ObjetReservation, { exemple: string; lequel: string }> = {
  vehicule: { exemple: 'Lavage intérieur et extérieur', lequel: 'Pour quel véhicule ?' },
  canape: { exemple: 'Nettoyage canapé 3 places', lequel: 'Pour quel canapé ?' },
  matelas: { exemple: 'Nettoyage matelas 2 personnes', lequel: 'Pour quel matelas ?' },
  tapis: { exemple: 'Nettoyage tapis 2 × 3 m', lequel: 'Pour quel tapis ?' },
  autre: { exemple: 'Nettoyage en profondeur', lequel: 'Pour quel type ?' },
}

/** Une ligne du document : désignation large, quantité et prix serrés à droite. */
function LigneSaisieV2({
  ligne, index, seule, exemple, onChange, onRetirer,
}: {
  ligne: LigneSaisie
  index: number
  seule: boolean
  exemple: string
  onChange: (l: LigneSaisie) => void
  onRetirer: () => void
}) {
  const t = useT()
  // Le prix vit en texte tant qu'on tape : « 12, » n'est pas encore un nombre, et le
  // convertir à chaque frappe empêcherait d'écrire la virgule.
  const [prix, setPrix] = useState(() => (ligne.prixUnitaireTtc ? String(ligne.prixUnitaireTtc).replace('.', ',') : ''))
  const [quantite, setQuantite] = useState(() => String(ligne.quantite))

  return (
    <div className="flex flex-col gap-2 border-t border-[color:var(--v2-filet)] pt-3 first:border-t-0 first:pt-0">
      <div className="flex items-center gap-2">
        <input
          type="text"
          value={ligne.designation}
          onChange={e => onChange({ ...ligne, designation: e.target.value })}
          placeholder={t(exemple)}
          aria-label={t('Désignation de la ligne {v0}', { v0: index + 1 })}
          className={CHAMP}
        />
        {!seule && (
          <button
            type="button"
            onClick={onRetirer}
            aria-label={t('Retirer la ligne {v0}', { v0: index + 1 })}
            className="flex h-11 w-9 shrink-0 items-center justify-center text-[color:var(--v2-color-gris)]"
          >
            <Trash2 size={18} strokeWidth={2} aria-hidden />
          </button>
        )}
      </div>
      <div className="flex items-center gap-2">
        {/* Largeur portée par le conteneur : le champ est en `w-full`, un `w-16` sur lui
            perdrait l'arbitrage Tailwind selon l'ordre du CSS, pas celui des classes. */}
        <label className="flex shrink-0 items-center gap-2">
          <span className={`text-[12.5px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('Qté')}</span>
          <span className="block w-[68px]">
            <input
              type="text"
              inputMode="numeric"
              value={quantite}
              onChange={e => {
                setQuantite(e.target.value)
                onChange({ ...ligne, quantite: Math.trunc(montantNombre(e.target.value)) || 0 })
              }}
              aria-label={t('Quantité de la ligne {v0}', { v0: index + 1 })}
              className={`${CHAMP} text-center tabular-nums`}
            />
          </span>
        </label>
        <label className="relative min-w-0 flex-1">
          <input
            type="text"
            inputMode="decimal"
            value={prix}
            onChange={e => {
              setPrix(e.target.value)
              onChange({ ...ligne, prixUnitaireTtc: montantNombre(e.target.value) || 0 })
            }}
            placeholder="0,00"
            aria-label={t('Prix unitaire de la ligne {v0}', { v0: index + 1 })}
            className={`${CHAMP} pr-8 text-right tabular-nums`}
          />
          <span
            aria-hidden
            className={`pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[14px] ${corps} text-[color:var(--v2-color-gris)]`}
          >
            €
          </span>
        </label>
      </div>
    </div>
  )
}

export default function FeuilleDocumentV2({
  aujourdhui, prestations, genreInitial, prefill, demande, parCategorie = false, onEnregistrer, onClose,
}: {
  /** Jour de Paris, `AAAA-MM-JJ`. */
  aujourdhui: string
  /** Les prestations du laveur, pour remplir une ligne d'un tap au lieu de la taper. */
  prestations: Prestation[]
  genreInitial: GenreDocument
  /** Champs client posés d'avance — depuis la Fiche entreprise (2026-09-28), qui connaît déjà
   *  le nom, les coordonnées et l'entreprise du contact. Complète `saisieNeuve`, ne le remplace
   *  pas : les lignes, la remise, la validité restent celles d'un document tout neuf. */
  prefill?: Partial<SaisieDocument>
  /** Réponse à une demande de devis en ligne : toujours un devis, sans date (le client choisit son créneau), avec la durée à bloquer. */
  demande?: Pick<DemandeDevis, 'objet' | 'besoin' | 'photos'>
  /** Demander d'abord ce qu'on chiffre (voiture, canapé…) quand le laveur a plusieurs catégories. */
  parCategorie?: boolean
  /** `null` quand c'est émis, sinon la phrase à afficher — la feuille reste ouverte. */
  onEnregistrer: (saisie: SaisieDocument, dureeMinutes: number) => Promise<string | null>
  onClose: () => void
}) {
  const t = useT()
  const indicatifLaveur = useIndicatifLaveur()
  const pourDemande = !!demande
  const categories = parCategorie && !pourDemande ? categoriesDesPrestations(prestations) : []
  const [categorie, setCategorie] = useState<string | null>(demande?.objet ?? categories[0] ?? null)
  const { prestations: proposees, objet } = devisPourCategorie(prestations, categorie)
  const avecVehicule = objet === null || objet === 'vehicule'
  const nomCategorie = (c: string) => (c === 'Autre' || c === 'Véhicule' ? t(c) : c)
  const [saisie, setSaisie] = useState<SaisieDocument>(() => ({ ...saisieNeuve(genreInitial, aujourdhui), ...prefill }))
  const [remise, setRemise] = useState('')
  const [duree, setDuree] = useState(60)
  const [enCours, setEnCours] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const refErreur = useRef<HTMLDivElement>(null)
  // Trois étapes plutôt qu'une longue feuille qui défile (Alexandre, 2026-12-08 : « ça fait peur
  // de faire un nouveau devis »). Chaque écran tient sans défiler : le client, les lignes, puis
  // les détails. Adresse, véhicule et « professionnel » restent derrière « Plus de détails ».
  const [etape, setEtape] = useState(0)
  const [plusClient, setPlusClient] = useState(() => !!(prefill?.clientAdresse || prefill?.clientVehicule || prefill?.professionnel))

  // Le formulaire est long : un refus affiché tout en bas, alors qu'on est resté en haut sur
  // le champ fautif, donne un bouton « Créer » qui semble ne rien faire. On amène le message
  // sous les yeux (même défaut que le bouton « Continuer » de la couleur de marque, 2026-09-26).
  useEffect(() => {
    if (erreur) refErreur.current?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [erreur])

  const devis = saisie.genre === 'devis'
  const modifier = (champs: Partial<SaisieDocument>) => {
    setSaisie(s => ({ ...s, ...champs }))
    setErreur(null)
  }

  /** Changer de genre ne doit rien effacer de ce qui est déjà tapé : seules la validité et la
   *  date de prestation, propres à l'un ou à l'autre, sont réajustées. */
  function changerGenre(genre: GenreDocument) {
    modifier({
      genre,
      valableJusquau: genre === 'devis' ? (saisie.valableJusquau ?? dateDansNJours(aujourdhui, VALIDITE_DEVIS_JOURS)) : null,
      date: genre === 'facture' ? (saisie.date ?? aujourdhui) : saisie.date,
    })
  }

  // Une prestation dont le prix change selon le véhicule : on demande lequel avant d'ajouter la ligne.
  const [aChoisir, setAChoisir] = useState<Prestation | null>(null)

  function ajouterLigne(designation: string, prix: number) {
    setSaisie(s => {
      const lignes = s.lignes.filter(l => l.designation.trim())
      return { ...s, lignes: [...lignes, { designation, quantite: 1, prixUnitaireTtc: prix }] }
    })
    setAChoisir(null)
    setErreur(null)
  }

  function ajouterPrestation(p: Prestation) {
    if (p.types && p.types.length > 1) { setAChoisir(a => (a?.id === p.id ? null : p)); return }
    ajouterLigne(p.name, Number(p.price))
  }

  const total = totalDocument({ ...saisie, remiseTtc: montantNombre(remise) || 0 })

  /** Refus qui concerne l'étape `n` seule : on valide une copie où les autres étapes sont
   *  complétées d'office, pour ne pas reprocher au laveur ce qu'il n'a pas encore vu. */
  function refusEtape(n: number, complet: SaisieDocument): string | null {
    const ligneOk = { designation: 'x', quantite: 1, prixUnitaireTtc: 1 }
    const base: SaisieDocument = {
      ...complet,
      clientNom: n === 0 ? complet.clientNom : 'x',
      professionnel: n === 0 ? complet.professionnel : false,
      clientTelephone: n === 0 ? complet.clientTelephone : '',
      lignes: n === 1 ? complet.lignes : [ligneOk],
      remiseTtc: n === 1 ? complet.remiseTtc : 0,
      valableJusquau: complet.genre === 'devis' ? (n === 2 ? complet.valableJusquau : dateDansNJours(aujourdhui, 1)) : null,
      date: complet.genre === 'facture' ? (n === 2 ? complet.date : aujourdhui) : complet.date,
    }
    return validerDocument(base, aujourdhui)
  }

  function suivant() {
    const refus = refusEtape(etape, { ...saisie, remiseTtc: montantNombre(remise) || 0 })
    if (refus) { setErreur(refus); return }
    setErreur(null)
    setEtape(e => Math.min(e + 1, 2))
  }

  async function soumettre(e: React.FormEvent) {
    e.preventDefault()
    if (enCours) return
    // « Entrée » sur une étape intermédiaire passe à la suivante, ne crée rien.
    if (etape < 2) { suivant(); return }
    // Un véhicule tapé avant de passer à « Canapé » ne doit pas s'imprimer sur le devis.
    const complet: SaisieDocument = { ...saisie, clientVehicule: avecVehicule ? saisie.clientVehicule : '', remiseTtc: montantNombre(remise) || 0 }
    const refus = validerDocument(complet, aujourdhui)
    if (refus) {
      // Le refus peut venir d'une étape précédente (ex. la date de validité n'est jamais
      // fautive ici, mais le total à 0 € l'est à l'étape 2) : on y ramène le laveur.
      for (const n of [0, 1]) { if (refusEtape(n, complet)) { setEtape(n); break } }
      setErreur(refus); return
    }
    setEnCours(true)
    const message = await onEnregistrer(complet, duree)
    setEnCours(false)
    if (message) setErreur(message)
    else onClose()
  }

  const dernier = etape === 2

  return (
    <Feuille
      titre={demande ? t('Devis · {objet}', { objet: nomCategorie(demande.objet) }) : devis ? t('Nouveau devis') : t('Nouvelle facture')}
      sousTitre={demande ? t('Pour {name}', { name: saisie.clientNom }) : devis
        ? t('Un prix engageant, valable un temps donné. Il ne compte pas tant que le client n’a pas dit oui.')
        : t('Une facture pour un travail fait hors de votre page de réservation.')}
      onClose={onClose}
      pied={(
        <div className="flex gap-2.5">
          <button
            type="button"
            onClick={() => (etape === 0 ? onClose() : (setErreur(null), setEtape(etape - 1)))}
            className={`${BOUTON} flex-1 border border-[color:var(--v2-filet-fort)] text-[color:var(--v2-color-gris)]`}
            style={PRESSION}
          >
            {etape === 0 ? t('Annuler') : t('Retour')}
          </button>
          <button
            type="submit"
            form="document-nouveau"
            disabled={enCours}
            className={`${BOUTON} flex-[1.4] text-white`}
            style={{ background: 'var(--v2-color-accent)', ...PRESSION }}
          >
            {enCours ? t('Enregistrement…') : dernier ? (pourDemande ? t('Envoyer le devis') : devis ? t('Créer le devis') : t('Créer la facture')) : t('Suivant')}
          </button>
        </div>
      )}
    >
      <form id="document-nouveau" onSubmit={soumettre} noValidate>
        <div className="mb-4 flex items-center gap-1.5" aria-label={t('Étape {n} sur 3', { n: etape + 1 })} role="group">
          {[0, 1, 2].map(i => (
            <span
              key={i}
              aria-hidden
              className="h-1 flex-1 rounded-full"
              style={{ background: i <= etape ? 'var(--v2-color-accent)' : 'var(--v2-filet-fort)' }}
            />
          ))}
        </div>

        {/* Ce que le client a demandé reste sous les yeux pendant qu'on chiffre. */}
        {demande && etape < 2 && (demande.photos.length > 0 || demande.besoin) && <Bloc titre={t('Sa demande')}>
          <PhotosDemande photos={demande.photos} arrondi="rounded-[var(--v2-radius-carte)]" />
          {demande.besoin && <p className={`${demande.photos.length > 0 ? 'mt-2.5 ' : ''}whitespace-pre-line text-[14px] leading-snug ${corps}`}>{demande.besoin}</p>}
        </Bloc>}

        {etape === 0 && (<>
        {!pourDemande && <div className="flex gap-2 pb-3" role="group" aria-label={t('Type de document')}>
          {(['devis', 'facture'] as const).map(g => (
            <button
              key={g}
              type="button"
              aria-pressed={saisie.genre === g}
              onClick={() => changerGenre(g)}
              className={`${puce(saisie.genre === g)} flex-1 justify-center`}
              style={PRESSION}
            >
              {g === 'devis' ? t('Devis') : t('Facture')}
            </button>
          ))}
        </div>}

        {categories.length > 1 && <Bloc titre={t('Que faut-il laver ?')}>
          <div className="flex flex-wrap gap-2" role="group" aria-label={t('Que faut-il laver ?')}>
            {[...categories.filter(c => c !== 'Autre'), 'Autre'].map(c => (
              <button key={c} type="button" aria-pressed={categorie === c} onClick={() => { setCategorie(c); setAChoisir(null) }} className={puce(categorie === c)} style={PRESSION}>{nomCategorie(c)}</button>
            ))}
          </div>
        </Bloc>}

        <Bloc titre={t('Le client')}>
          <input
            type="text"
            value={saisie.clientNom}
            onChange={e => modifier({ clientNom: e.target.value })}
            placeholder={t('Marie Martin')}
            aria-label={t('Nom du client')}
            className={CHAMP}
          />
          <input
            type="email"
            inputMode="email"
            autoCapitalize="none"
            value={saisie.clientEmail}
            onChange={e => modifier({ clientEmail: e.target.value })}
            placeholder={t('marie@exemple.fr')}
            aria-label={t('Email du client')}
            className={`${CHAMP} mt-2`}
          />
          <div className="mt-2">
            <ChampTelephone
              id="document-client-telephone"
              variante="v2"
              libelleAccessible={t('Téléphone du client')}
              valeurInitiale={saisie.clientTelephone}
              codeParDefaut={indicatifLaveur}
              onChange={r => modifier({ clientTelephone: r.valeur })}
            />
          </div>
          <p className={`mt-1.5 text-[12px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>
            {t('Le téléphone sert à envoyer le document sur WhatsApp, l’email à l’envoyer d’ici. Sans l’un ni l’autre, il reste téléchargeable.')}
          </p>
          <button
            type="button"
            aria-expanded={plusClient}
            onClick={() => setPlusClient(v => !v)}
            className={`mt-2 flex h-10 items-center gap-1.5 text-[13.5px] ${corpsFort}`}
            style={{ color: 'var(--v2-color-accent)' }}
          >
            {plusClient ? <Minus size={16} strokeWidth={2.4} aria-hidden /> : <Plus size={16} strokeWidth={2.4} aria-hidden />}
            {plusClient ? t('Moins de détails') : avecVehicule ? t('Plus de détails (adresse, véhicule, pro)') : t('Plus de détails (adresse, pro)')}
          </button>
          {plusClient && (<>
          {/* Même champ d'adresse que le reste de la PWA (`AdresseV2`) : suggestions Google
              en ligne, sous le champ, pour ne pas être rognées par la feuille qui défile. */}
          <div className="mt-2">
            <AdresseV2
              id="document-adresse-client"
              valeur={saisie.clientAdresse}
              onChange={v => modifier({ clientAdresse: v })}
              placeholder={t('Adresse du client')}
            />
          </div>
          {/* Même besoin que la réservation publique (StepService.tsx, qui le demande déjà au
              client) : un devis ou une facture écrits à la main n'ont personne d'autre à qui
              le demander (Alexandre, 2026-09-28). */}
          {avecVehicule && <input
            type="text"
            value={saisie.clientVehicule}
            onChange={e => modifier({ clientVehicule: e.target.value })}
            placeholder={t('Véhicule (facultatif) — Peugeot 208 grise')}
            aria-label={t('Véhicule du client')}
            className={`${CHAMP} mt-2`}
          />}
          <button
            type="button"
            aria-pressed={saisie.professionnel}
            onClick={() => modifier({ professionnel: !saisie.professionnel })}
            className={`${puce(saisie.professionnel)} mt-2.5`}
            style={PRESSION}
          >
            {t('C’est un professionnel')}
          </button>
          {saisie.professionnel && (
            <>
              <input
                type="text"
                value={saisie.entreprise}
                onChange={e => modifier({ entreprise: e.target.value })}
                placeholder={t('Nom de l’entreprise')}
                aria-label={t('Entreprise du client')}
                className={`${CHAMP} mt-2`}
              />
              <input
                type="text"
                inputMode="numeric"
                value={saisie.siret}
                onChange={e => modifier({ siret: e.target.value })}
                placeholder={t('SIRET (facultatif)')}
                aria-label={t('SIRET du client')}
                className={`${CHAMP} mt-2`}
              />
            </>
          )}
          </>)}
        </Bloc>
        </>)}

        {etape === 1 && (<>
        <Bloc titre={t('Les lignes')} aide={t('Prix TTC')}>
          {proposees.length > 0 && (
            <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label={t('Ajouter une de mes prestations')}>
              {proposees.slice(0, 6).map(p => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => ajouterPrestation(p)}
                  className={puce(false)}
                  style={PRESSION}
                >
                  + {p.name}
                </button>
              ))}
            </div>
          )}
          {aChoisir?.types && (
            <div className="mb-3" role="group" aria-label={t(MOTS[aChoisir.objet ?? 'vehicule'].lequel)}>
              <p className={`${ETIQUETTE} mb-2`}>{t(MOTS[aChoisir.objet ?? 'vehicule'].lequel)} · {aChoisir.name}</p>
              <div className="flex flex-wrap gap-2">
                {aChoisir.types.map(ty => (
                  <button
                    key={ty.id}
                    type="button"
                    onClick={() => ajouterLigne(designationLigne(aChoisir.name, ty.nom), ty.prix)}
                    className={puce(false)}
                    style={PRESSION}
                  >
                    {ty.nom} · {ty.prix > 0 ? euros.format(ty.prix) : t('Sur devis')}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="flex flex-col gap-3">
            {saisie.lignes.map((l, i) => (
              <LigneSaisieV2
                key={i}
                ligne={l}
                index={i}
                seule={saisie.lignes.length === 1}
                exemple={MOTS[objet ?? 'canape'].exemple}
                onChange={maj => modifier({ lignes: saisie.lignes.map((x, j) => (j === i ? maj : x)) })}
                onRetirer={() => modifier({ lignes: saisie.lignes.filter((_, j) => j !== i) })}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={() => modifier({ lignes: [...saisie.lignes, ligneVide()] })}
            className={`mt-3 flex h-10 items-center gap-1.5 text-[13.5px] ${corpsFort}`}
            style={{ color: 'var(--v2-color-accent)' }}
          >
            <Plus size={16} strokeWidth={2.4} aria-hidden />
            {t('Ajouter une ligne')}
          </button>
        </Bloc>

        <Bloc titre={t('Remise')} aide={t('Facultative')}>
          <div className="relative">
            <input
              type="text"
              inputMode="decimal"
              value={remise}
              onChange={e => { setRemise(e.target.value); setErreur(null) }}
              placeholder="0,00"
              aria-label={t('Remise en euros')}
              className={`${CHAMP} pr-8 text-right tabular-nums`}
            />
            <span
              aria-hidden
              className={`pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[14px] ${corps} text-[color:var(--v2-color-gris)]`}
            >
              €
            </span>
          </div>
        </Bloc>

        </>)}

        {etape === 2 && (<>
        {pourDemande && <Bloc titre={t('Durée sur place')}>
          <select value={duree} onChange={e => setDuree(Number(e.target.value))} aria-label={t('Durée sur place')} className={CHAMP}>
            {DUREES_DEVIS.map(m => <option key={m} value={m}>{formatDureeFr(m)}</option>)}
          </select>
          <p className={`mt-1.5 text-[12px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>
            {t('Le client ne voit que les créneaux assez longs pour cette durée.')}
          </p>
        </Bloc>}
        {!pourDemande && <Bloc titre={t('La prestation')}>
          <label className="block">
            <span className={ETIQUETTE}>{devis ? t('Date prévue (facultative)') : t('Date de la prestation')}</span>
            <input
              type="date"
              value={saisie.date ?? ''}
              onChange={e => modifier({ date: e.target.value || null })}
              aria-label={t('Date de la prestation')}
              className={CHAMP}
            />
          </label>
          <div className="mt-2">
            <AdresseV2
              id="document-lieu"
              valeur={saisie.lieu}
              onChange={v => modifier({ lieu: v })}
              placeholder={t('Lieu de la prestation (facultatif)')}
            />
          </div>
        </Bloc>}

        {devis && (
          <Bloc titre={t('Valable jusqu’au')}>
            <input
              type="date"
              value={saisie.valableJusquau ?? ''}
              min={aujourdhui}
              onChange={e => modifier({ valableJusquau: e.target.value || null })}
              aria-label={t('Valable jusqu’au')}
              className={CHAMP}
            />
            <p className={`mt-1.5 text-[12px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>
              {t('Passé cette date, votre prix ne vous engage plus.')}
            </p>
          </Bloc>
        )}

        <Bloc titre={t('Mot pour le client')} aide={t('Facultatif')}>
          <textarea
            value={saisie.note}
            onChange={e => modifier({ note: e.target.value })}
            rows={3}
            placeholder={t('Intervention sur une demi-journée. Prévoir un point d’eau.')}
            aria-label={t('Mot pour le client')}
            className={`${CHAMP} h-auto py-2.5 leading-snug`}
          />
        </Bloc>

        </>)}

        {etape > 0 && (
          <div className="flex items-baseline justify-between border-t border-[color:var(--v2-filet)] pt-3">
            <span className={`text-[13.5px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('Total à payer')}</span>
            <span className={`text-[22px] ${corpsFort} tabular-nums`}>{euros.format(total)}</span>
          </div>
        )}

        <div ref={refErreur} aria-live="polite">
          {erreur && <div className="mt-3"><Constat ton="rouge" role="alert">{erreur}</Constat></div>}
        </div>
      </form>
    </Feuille>
  )
}
