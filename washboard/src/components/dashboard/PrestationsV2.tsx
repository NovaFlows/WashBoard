'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { Plus, Trash2 } from 'lucide-react'
import type { Availability, Service, ServiceCategory, ZoneConfig } from '@/types'
import { usePrestationsV2 } from '@/hooks/usePrestationsV2'
import { useLigneGlissante, LARGEUR_ACTION_PX } from '@/hooks/useLigneGlissante'
import { BOUTON, COLONNES, Feuille, PRESSION, corps, corpsFort, titre } from '@/components/dashboard/FeuilleV2'
import { ActionLigne, CarteListe, Chevron, Ligne } from '@/components/dashboard/ListeV2'
import FeuillePrestationV2 from '@/components/dashboard/FeuillePrestationV2'
import FeuilleCategorieV2 from '@/components/dashboard/FeuilleCategorieV2'
import FeuilleZoneV2 from '@/components/dashboard/FeuilleZoneV2'
import PrestationsEtatVideV2 from '@/components/dashboard/PrestationsEtatVideV2'
import { ConfirmationSuppression, Constat, Interrupteur, LigneDeuxNiveaux, nom } from '@/components/dashboard/PrestationsUiV2'
import { enregistrerProfil } from '@/lib/profilApi'
import { aMettreEnVeille, estReservable, estEnVeille, estVisibleParLesClients, prestationsSelonLeType } from '@/lib/prestation'
import { PLAN_LABELS, offreCatalogueIllimite, type Plan } from '@/lib/plan'
import {
  detailPrestation, formulaireDepuisService, formulaireNeuf, prixListe, sousTitrePrestations, typesDepuisModele,
  type FormulairePrestation, type ModeleCategorie,
} from '@/lib/prestationForm'
import { formatDureeFr } from '@/lib/pricing'
import { resumeZone } from '@/lib/zoneForm'
import { enregistrerZoneCreneaux } from '@/lib/zoneApi'
import { FOND_MASQUE, useRetourApresFeuille } from '@/hooks/useRetourApresFeuille'
import { useGrandEcran } from '@/hooks/useGrandEcran'
import ListeReglagesV2, { type ReglagesListeProps } from '@/components/dashboard/ListeReglagesV2'
import { CLE_ANNONCE_DEVIS } from '@/lib/demandesDevis'
import { contientDuSurDevis, prestationSurDevis } from '@/lib/surDevis'
import RetourV2 from '@/components/dashboard/RetourV2'
import { useT } from '@/components/i18n/I18nProvider'

// « Prestations et prix » — refonte 2026, destination NEUVE de « Plus » (la
// maquette n'a aucun écran pour gérer les prestations ; Alexandre, 2026-09-24 :
// « avec le même design que les autres pages et les mêmes fonctionnalités
// qu'avant la refonte »).
//
// Ce que l'écran configure, c'est ce que le client final voit sur la page de
// réservation (`StepService`, `StepOptions`) : le chemin qui rapporte l'argent.
// Toute la logique de saisie vient de `lib/prestationForm.ts` (testée), les
// appels de `lib/prestationsApi.ts`, l'état de `usePrestationsV2` — cet écran et
// ses feuilles ne contiennent que de la présentation et du câblage.
//
// Toute la ligne d'une prestation ouvre son édition : pas de boutons Modifier /
// Supprimer en série. La suppression se fait depuis la feuille d'édition, avec
// une confirmation (plus de `confirm()` natif).
//
// 2026-09-25 — deux réglages de l'ancien onglet Identité rejoignent cet écran
// (décision d'Alexandre) : la zone d'intervention et les créneaux intelligents.
// Ils sont ici parce qu'ils décrivent la même chose que les prix : ce que le client
// final voit et peut réserver — pour qui, où, et à quel prix. Le site, lui,
// continue de les régler dans `admin/IdentiteForm.tsx`, inchangé.
//
// Deux vues (Alexandre, 2026-09-25 : « trois entrées, et Prestations mène à une
// page où il n'y a que les prestations ») : l'accueil, avec trois lignes
// (Prestations, Zone d'intervention, Créneaux intelligents), et la liste
// `?vue=prestations`. Zone et créneaux ouvrent leur feuille depuis l'accueil.

type FeuilleOuverte =
  | { quoi: 'prestation'; service: Service | null; formulaire: FormulairePrestation }
  | { quoi: 'categorie'; categorie: ServiceCategory | null }
  | { quoi: 'zone' }
  | { quoi: 'reglages' }
  | null

type Suppression =
  | { quoi: 'prestation'; service: Service }
  | { quoi: 'categorie'; categorie: ServiceCategory; nbPrestations: number }
  | null

type Props = {
  services: Service[]
  categories: ServiceCategory[]
  availabilities: Availability[]
  /** La lecture des prestations ou des catégories a échoué : on n'affiche PAS un
   *  écran vide (le laveur le prendrait pour son état réel et referait sa
   *  configuration, doublons à la clé). */
  lectureIncomplete: boolean
  /** `washers.zone_config` — la zone d'intervention, réglée par la feuille `#zone`. */
  zone: ZoneConfig
  /** `washers.base_address` : proposée d'un tap dans la feuille Zone, jamais
   *  fusionnée avec `zone_config.center_address` (deux adresses distinctes). */
  adresseDeBase: string | null
  /** `washers.silhouettes_vehicules` : le véhicule choisi apparaît en 3D sur la page de
   *  réservation. Allumé par défaut pour tous (Alexandre, 2026-10-19). */
  silhouettesVehicules: boolean
  /** `washers.demander_type_vehicule` : le client choisit citadine, SUV… Allumé par défaut ;
   *  éteint, un seul prix par prestation (demande de My Clean, 2026-11-06). */
  demanderTypeVehicule: boolean
  /** `washers.besoin_prise` / `besoin_eau` : « À prévoir sur place » montré au client avant de réserver. Éteints par défaut. */
  besoinPrise?: boolean
  besoinEau?: boolean
  /** `washers.plusieurs_prestations` : le client peut cumuler plusieurs prestations dans une
   *  réservation (lib/plusieursPrestations.ts). Éteint par défaut (2026-11-13). */
  plusieursPrestations?: boolean
  /** `washers.demandes_devis` : onglet « Demander un devis » de la page de réservation (lib/demandesDevis.ts). `null` : pas ouvert à ce laveur. */
  demandesDevis?: boolean | null
  /** `washers.silhouettes_couleur` : le véhicule choisi apparaît dans ses vraies couleurs
   *  (photos d'Alexandre) plutôt que grisé. Éteint par défaut (2026-11-13). */
  silhouettesCouleur?: boolean
  /** `washers.recherche_voiture` : « Trouvez votre voiture » (marque puis modèle) au-dessus des types
   *  de véhicule sur la page de réservation (lib/voitures.ts). Éteint par défaut (2026-12-12). */
  rechercheVoiture?: boolean
  /** Le laveur propose à la fois le déplacement et le centre auto : une prestation peut alors n'être faite qu'à l'un des deux. */
  lieuxMixtes?: boolean
  /** Centres du laveur avec identifiant (plusieurs centres : choix des centres d'une prestation). */
  centresProposes?: { id: string; nom: string; adresse: string }[]
  /** Nombre de prestations que l'offre affiche sur la page de réservation —
   *  `null` : aucune limite (Pro, Business, clients historiques). Au-delà, les
   *  suivantes sont MASQUÉES aux clients sans être effacées, voir
   *  `lib/prestation.ts` (`prestationsAffichees`) et la fenêtre de choix
   *  (`ChoixVeilleModal`). L'écran le disait nulle part : un laveur plafonné
   *  voyait quatre prestations ici et trois sur sa page. */
  plafond: number | null
  /** Offre en cours, pour la nommer plutôt que dire « votre offre ». */
  offre: Plan
  /** Liste « Plus », affichée à gauche sur grand écran (voir `ListeReglagesV2.tsx`) — le
   *  compte de prestations qu'elle porte est ici RECALCULÉ depuis `services` (voir plus bas),
   *  pour rester juste si une prestation est ajoutée ou supprimée sans recharger la page. */
  liste: ReglagesListeProps
}

/** Où en est le catalogue face au plafond de l'offre : le compte de ce que la
 *  page de réservation affiche, et, selon le cas, soit la demande de choisir
 *  (trop de prestations : rien n'est effacé, on ne choisit pas à sa place), soit
 *  la porte vers l'offre qui lève le plafond (catalogue plein). Jamais en rouge :
 *  ce n'est pas une faute, c'est le moment où l'offre supérieure sert. */
function BandeauPlafondV2({ enLigne, plafond, offre, aRanger, complet }: {
  enLigne: number; plafond: number; offre: Plan; aRanger: number; complet: boolean
}) {
  const t = useT()
  const suivante = offreCatalogueIllimite()
  return (
    <div className="mt-3 rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)] px-4 py-3.5">
      <div className="flex items-baseline justify-between gap-3">
        <p className={`text-[14px] ${corpsFort}`}>{t('{enLigne} / {plafond} en ligne', { enLigne, plafond })}</p>
        <p className={`text-[12.5px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('Offre {v0}', { v0: PLAN_LABELS[offre] })}</p>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[color:var(--v2-filet)]" aria-hidden>
        <div
          className="h-full rounded-full"
          style={{
            width: `${Math.min(100, Math.round((enLigne / plafond) * 100))}%`,
            background: aRanger > 0 ? 'var(--v2-color-ambre)' : 'var(--v2-color-accent)',
          }}
        />
      </div>
      {aRanger > 0 ? (
        <p className={`mt-3 text-[13.5px] leading-snug ${corps}`}>{t('Votre offre en affiche {plafond} au maximum, vous en avez {enLigne}. Ouvrez une prestation pour la mettre en veille : vos clients ne la voient plus, rien n’est effacé.', { plafond, enLigne })}</p>
      ) : complet ? (
        <p className={`mt-3 text-[13.5px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>{t('Catalogue complet. Mettez une prestation en veille ou modifiez-en une, ou passez à l’offre {v0} pour un catalogue illimité.', { v0: PLAN_LABELS[suivante] })}</p>
      ) : null}
      {(aRanger > 0 || complet) && (
        <Link
          href="/dashboard/abonnement"
          className={`${BOUTON} mt-3 w-full border border-[color:var(--v2-filet-fort)] text-[color:var(--v2-color-encre)]`}
          style={PRESSION}
        >
          {t('Voir les offres')}
        </Link>
      )}
    </div>
  )
}

/** Titre de section en phrase, gris. `nombre` est facultatif : les sections
 *  « Où vous intervenez » et « Créneaux intelligents » n'ont rien à compter. */
export function Section({
  titre: intitule, nombre, ancre, action, children,
}: {
  titre: string
  nombre?: number
  ancre?: string
  action?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <section className="mt-[22px] scroll-mt-20" id={ancre}>
      <div className="flex items-center justify-between gap-3 pb-1.5">
        <h2 className={`flex min-w-0 items-center gap-2 px-0.5 text-[19px] leading-tight ${titre}`}>
          <span className="truncate">{intitule}</span>
          {typeof nombre === 'number' && (
            <span
              className={`inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-[color:var(--v2-color-surface)] px-2 text-[13px] ${corpsFort} tabular-nums text-[color:var(--v2-color-gris)]`}
              style={{ boxShadow: 'inset 0 0 0 1px var(--v2-filet-fort)' }}
            >
              {nombre}
            </span>
          )}
        </h2>
        {action}
      </div>
      {children}
    </section>
  )
}

// Ligne de prestation. Glissée vers la gauche (doigt), elle révèle un bouton rouge
// « Supprimer » avec sa poubelle, qui ouvre la même confirmation que le lien de la
// feuille d'édition : une suppression reste un geste à confirmer (elle échoue d'ailleurs
// si des réservations utilisent la prestation, et la confirmation le dit).
function LignePrestation({ service, categorie, typeDemande, avecDevis, onOuvrir, ouverte, onOuvrirLigne, onFermerLigne, onSupprimer }: {
  service: Service
  /** `false` : le client ne choisit pas le type, la ligne montre le prix principal seul. */
  typeDemande: boolean
  /** Fonction devis ouverte à ce laveur : sans prix, la ligne dit « Sur devis » et non « 0 € ». */
  avecDevis: boolean
  categorie: ServiceCategory | undefined
  onOuvrir: () => void
  ouverte: boolean
  onOuvrirLigne: () => void
  onFermerLigne: () => void
  onSupprimer: () => void
}) {
  const t = useT()
  const grandEcran = useGrandEcran()
  const reservable = estReservable(service)
  const sansType = !typeDemande && reservable
  const prix = prixListe(sansType ? prestationsSelonLeType([service], { demander_type_vehicule: false })[0] : service)
  const surDevis = avecDevis && prestationSurDevis(service)
  const enVeille = estEnVeille(service)
  const { refLigne, poignee, styleContenu, clicAbsorbe } = useLigneGlissante({
    ouverte, onOuvrir: onOuvrirLigne, onFermer: onFermerLigne,
  })
  return (
    <li ref={refLigne} className="relative overflow-hidden">
      {/* Derrière la ligne : cachée tant que la ligne n'est pas glissée, et retirée de
          l'ordre de tabulation (l'action reste joignable par la feuille d'édition). */}
      <button
        type="button"
        onClick={onSupprimer}
        tabIndex={ouverte ? 0 : -1}
        aria-hidden={!ouverte}
        aria-label={`Supprimer ${service.name}`}
        className={`absolute inset-y-1.5 right-0 flex flex-col items-center justify-center gap-1 rounded-[12px] text-[12px] text-white ${corpsFort}`}
        style={{ width: LARGEUR_ACTION_PX, background: 'var(--v2-color-rouge)' }}
      >
        <Trash2 size={20} strokeWidth={2} aria-hidden />
        {t('Supprimer')}
      </button>
      <div
        {...poignee}
        style={styleContenu}
        className="relative bg-[color:var(--v2-color-surface)] motion-reduce:!transition-none"
      >
        <button
          type="button"
          onClick={() => { if (!clicAbsorbe()) onOuvrir() }}
          className="group flex min-h-[60px] w-full items-center gap-3 py-2.5 text-left"
        >
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className={`truncate text-[15.5px] ${nom}`}>{service.name}</span>
            <span className={`truncate text-[12.5px] ${corps} text-[color:var(--v2-color-gris)]`}>
              {reservable && !sansType ? detailPrestation(service, categorie) : formatDureeFr(service.duration_minutes)}
            </span>
            {!reservable && (
              <span className="flex items-start gap-2">
                <span className="mt-[6px] h-[7px] w-[7px] shrink-0 rounded-full" style={{ background: 'var(--v2-color-rouge)' }} aria-hidden />
                <span className={`text-[12.5px] leading-snug ${corpsFort} text-[color:var(--v2-color-encre)]`}>
                  {t('Invisible pour vos clients : aucun type')}
                </span>
              </span>
            )}
            {/* Même forme que l'avertissement ci-dessus, en ambre : ce n'est pas
                une erreur de configuration, c'est le plafond de l'offre qui
                garde cette prestation hors ligne. Sans cette ligne, l'écran
                montrait quatre prestations quand la page n'en affichait que
                trois, sans dire lesquelles. */}
            {reservable && enVeille && (
              <span className="flex items-start gap-2">
                <span className="mt-[6px] h-[7px] w-[7px] shrink-0 rounded-full" style={{ background: 'var(--v2-color-ambre)' }} aria-hidden />
                <span className={`text-[12.5px] leading-snug ${corpsFort} text-[color:var(--v2-color-encre)]`}>
                  {t('En veille : vos clients ne la voient pas')}
                </span>
              </span>
            )}
          </span>
          <span className={`shrink-0 text-right text-[15.5px] ${corpsFort} tabular-nums`}>
            {prix.des && !surDevis && <span className={`mr-1 text-[12px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('dès')}</span>}
            {surDevis ? t('Sur devis') : prix.montant}
          </span>
          {grandEcran ? <ActionLigne>{t('Modifier')}</ActionLigne> : <Chevron />}
        </button>
      </div>
    </li>
  )
}

export default function PrestationsV2({
  services: servicesServeur, categories: categoriesServeur, availabilities, lectureIncomplete,
  zone: zoneServeur, adresseDeBase, silhouettesVehicules, demanderTypeVehicule, plusieursPrestations = false, demandesDevis = null, silhouettesCouleur = false, rechercheVoiture = false, besoinPrise = false, besoinEau = false, lieuxMixtes = false, centresProposes = [], plafond, offre, liste,
}: Props) {
  const t = useT()
  const router = useRouter()
  const grandEcran = useGrandEcran()
  const p = usePrestationsV2(servicesServeur, categoriesServeur)
  const { services, categories } = p
  // Zone et créneaux : l'état local suit la base dès qu'une écriture réussit, sans
  // attendre le rechargement — la phrase de la ligne change tout de suite.
  const [zone, setZone] = useState(zoneServeur)
  // Arrivée par un lien de l'accueil de l'app (`#zone`) : on ouvre directement la feuille
  // visée. Lu au montage, l'ancre n'existant pas au rendu serveur.
  const [feuille, setFeuille] = useState<FeuilleOuverte>(null)
  // Ouvert par une carte de « Plus » : on y revient une fois la fenêtre fermée (ordinateur).
  const [arriveeZone, zoneDepuisCarte] = useRetourApresFeuille(feuille !== null, '/dashboard/parametres#zone')
  const [arriveePrestation, prestationDepuisCarte] = useRetourApresFeuille(feuille !== null, '/dashboard/parametres#prestations')
  const [arriveeCategorie, categorieDepuisCarte] = useRetourApresFeuille(feuille !== null, '/dashboard/parametres#categories')
  const [arriveeReglages, reglagesDepuisCarte] = useRetourApresFeuille(feuille !== null, '/dashboard/parametres#reglages-reservation')
  const fondMasque = zoneDepuisCarte || prestationDepuisCarte || categorieDepuisCarte || reglagesDepuisCarte
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- ancre lue au montage
    if (window.location.hash === '#zone') { arriveeZone(); setFeuille({ quoi: 'zone' }) }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- ancre lue une fois, au montage
  }, [])
  const [suppression, setSuppression] = useState<Suppression>(null)
  const [suppressionEnCours, setSuppressionEnCours] = useState(false)
  const [suppressionErreur, setSuppressionErreur] = useState<string | null>(null)
  // Mise en veille (plafond de catalogue) : l'état de l'aller-retour en cours et
  // le refus éventuel, lus par la feuille d'édition de la prestation ouverte.
  const [veilleEnCours, setVeilleEnCours] = useState<string | null>(null)
  const [veilleRefus, setVeilleRefus] = useState<string | null>(null)
  const [silhouettes, setSilhouettes] = useState(silhouettesVehicules)
  const [silhouettesEnCours, setSilhouettesEnCours] = useState(false)
  const [silhouettesErreur, setSilhouettesErreur] = useState<string | null>(null)

  // L'affichage suit la base, pas le doigt : on n'inverse l'interrupteur qu'une fois l'écriture faite.
  async function basculerSilhouettes() {
    if (silhouettesEnCours) return
    setSilhouettesEnCours(true)
    setSilhouettesErreur(null)
    const r = await enregistrerProfil({ silhouettes_vehicules: !silhouettes })
    setSilhouettesEnCours(false)
    if (r.ok) setSilhouettes(!silhouettes)
    else setSilhouettesErreur(r.message)
  }

  const [couleur, setCouleur] = useState(silhouettesCouleur)
  const [couleurEnCours, setCouleurEnCours] = useState(false)
  const [couleurErreur, setCouleurErreur] = useState<string | null>(null)

  async function basculerCouleur() {
    if (couleurEnCours) return
    setCouleurEnCours(true)
    setCouleurErreur(null)
    const r = await enregistrerProfil({ silhouettes_couleur: !couleur })
    setCouleurEnCours(false)
    if (r.ok) setCouleur(!couleur)
    else setCouleurErreur(r.message)
  }

  const [voiture, setVoiture] = useState(rechercheVoiture)
  const [voitureEnCours, setVoitureEnCours] = useState(false)
  const [voitureErreur, setVoitureErreur] = useState<string | null>(null)

  async function basculerVoiture() {
    if (voitureEnCours) return
    setVoitureEnCours(true)
    setVoitureErreur(null)
    const r = await enregistrerProfil({ recherche_voiture: !voiture })
    setVoitureEnCours(false)
    if (r.ok) setVoiture(!voiture)
    else setVoitureErreur(r.message)
  }

  const [plusieurs, setPlusieurs] = useState(plusieursPrestations)
  const [plusieursEnCours, setPlusieursEnCours] = useState(false)
  const [plusieursErreur, setPlusieursErreur] = useState<string | null>(null)

  const [devis, setDevis] = useState(demandesDevis === true)
  const [devisEnCours, setDevisEnCours] = useState(false)
  const [devisErreur, setDevisErreur] = useState<string | null>(null)

  async function basculerDevis() {
    if (devisEnCours) return
    // Éteindre l'onglet laisserait ces prestations à 0 €, réservables gratuitement.
    const concernees = devis ? services.filter(contientDuSurDevis) : []
    if (concernees.length > 0) {
      setDevisErreur(t('Donnez d’abord un prix à ce qui est sur devis : {noms}.', { noms: concernees.map(s => s.name).join(', ') }))
      return
    }
    setDevisEnCours(true)
    setDevisErreur(null)
    const r = await enregistrerProfil({ demandes_devis: !devis })
    setDevisEnCours(false)
    if (r.ok) setDevis(!devis)
    else setDevisErreur(r.message)
  }

  async function basculerPlusieurs() {
    if (plusieursEnCours) return
    setPlusieursEnCours(true)
    setPlusieursErreur(null)
    const r = await enregistrerProfil({ plusieurs_prestations: !plusieurs })
    setPlusieursEnCours(false)
    if (r.ok) setPlusieurs(!plusieurs)
    else setPlusieursErreur(r.message)
  }

  // À prévoir sur place : prise électrique, point d'eau (camion sans générateur ni cuve).
  const [prise, setPrise] = useState(besoinPrise)
  const [priseEnCours, setPriseEnCours] = useState(false)
  const [priseErreur, setPriseErreur] = useState<string | null>(null)
  async function basculerPrise() {
    if (priseEnCours) return
    setPriseEnCours(true)
    setPriseErreur(null)
    const r = await enregistrerProfil({ besoin_prise: !prise })
    setPriseEnCours(false)
    if (r.ok) setPrise(!prise)
    else setPriseErreur(r.message)
  }

  const [eau, setEau] = useState(besoinEau)
  const [eauEnCours, setEauEnCours] = useState(false)
  const [eauErreur, setEauErreur] = useState<string | null>(null)
  async function basculerEau() {
    if (eauEnCours) return
    setEauEnCours(true)
    setEauErreur(null)
    const r = await enregistrerProfil({ besoin_eau: !eau })
    setEauEnCours(false)
    if (r.ok) setEau(!eau)
    else setEauErreur(r.message)
  }

  const [typeDemande, setTypeDemande] = useState(demanderTypeVehicule)
  const [typeEnCours, setTypeEnCours] = useState(false)
  const [typeErreur, setTypeErreur] = useState<string | null>(null)

  async function basculerTypeDemande() {
    if (typeEnCours) return
    setTypeEnCours(true)
    setTypeErreur(null)
    const r = await enregistrerProfil({ demander_type_vehicule: !typeDemande })
    setTypeEnCours(false)
    if (r.ok) setTypeDemande(!typeDemande)
    else setTypeErreur(r.message)
  }

  // Ce que les clients voient VRAIMENT : ni en veille, ni sans type de véhicule.
  // C'est ce compte-là que le plafond borne, pas le nombre de lignes de l'écran.
  const enLigne = p.services.filter(estVisibleParLesClients)
  const catalogueComplet = plafond !== null && enLigne.length >= plafond

  async function basculerVeille(service: Service) {
    if (veilleEnCours) return
    setVeilleEnCours(service.id)
    setVeilleRefus(null)
    const r = await p.basculerVeille(service.id, !estEnVeille(service))
    setVeilleEnCours(null)
    if (!r.ok) { setVeilleRefus(r.message); return }
    // La page de réservation change : les compteurs du serveur doivent suivre.
    router.refresh()
  }
  // Une seule ligne de prestation glissée (bouton « Supprimer » visible) à la fois.
  const [ligneOuverte, setLigneOuverte] = useState<string | null>(null)

  const categorieDe = (id: string | null) => categories.find(c => c.id === id)
  const sansCategorie = services.filter(s => !categories.some(c => c.id === s.category_id))
  const vide = categories.length === 0 && services.length === 0

  const ouvrirNouvellePrestation = () => setFeuille({ quoi: 'prestation', service: null, formulaire: formulaireNeuf(categories) })
  const ouvrirPrestation = (s: Service) => { setLigneOuverte(null); setFeuille({ quoi: 'prestation', service: s, formulaire: formulaireDepuisService(s) }) }
  const supprimerDepuisLigne = (s: Service) => { setLigneOuverte(null); demanderSuppression({ quoi: 'prestation', service: s }) }
  const fermerLigne = () => setLigneOuverte(null)
  const fermerFeuille = () => setFeuille(null)

  async function enregistrerPrestation(form: FormulairePrestation): Promise<string | null> {
    if (feuille?.quoi !== 'prestation') return null
    if (demandesDevis !== null && !devis && contientDuSurDevis({ ...form, price: Number(form.price) })) {
      const r = await enregistrerProfil({ demandes_devis: true })
      if (!r.ok) return r.message
      setDevis(true)
      setDevisErreur(null)
    }
    const message = feuille.service
      ? await p.modifierPrestation(feuille.service.id, form)
      : await p.creerPrestation(form)
    if (!message) setFeuille(null)
    return message
  }

  async function enregistrerCategorie(nomCategorie: string, types: ServiceCategory['types']): Promise<string | null> {
    if (feuille?.quoi !== 'categorie') return null
    if (feuille.categorie) {
      const message = await p.modifierCategorie(feuille.categorie.id, nomCategorie, types)
      if (!message) setFeuille(null)
      return message
    }
    const r = await p.creerCategorie(nomCategorie, types)
    if (!r.ok) return r.message
    setFeuille(null)
    return null
  }

  // État vide, un tap (voir PrestationsEtatVideV2 — retirable). Catégorie créée
  // avec les types du modèle, puis directement la feuille de la première
  // prestation. Si la création échoue, rien n'est créé : l'erreur est dite sur
  // place. Si c'est ENSUITE l'enregistrement de la prestation qui échoue (ou
  // qu'on annule), la catégorie existe déjà : elle est visible dans la liste,
  // avec « Ajouter une prestation » — pas d'objet orphelin invisible.
  async function creerDepuisModele(modele: ModeleCategorie): Promise<string | null> {
    const r = await p.creerCategorie(modele.name, typesDepuisModele(modele))
    if (!r.ok) return r.message
    setFeuille({ quoi: 'prestation', service: null, formulaire: formulaireNeuf([r.data]) })
    return null
  }

  function demanderSuppression(s: Suppression) {
    setSuppressionErreur(null)
    setSuppression(s)
  }

  async function confirmerSuppression() {
    if (!suppression || suppressionEnCours) return
    setSuppressionEnCours(true)
    setSuppressionErreur(null)
    const message = suppression.quoi === 'prestation'
      ? await p.supprimerPrestation(suppression.service.id)
      : await p.supprimerCategorie(suppression.categorie.id)
    setSuppressionEnCours(false)
    if (message) { setSuppressionErreur(message); return }
    setSuppression(null)
    setFeuille(null)
  }

  // Un seul `PATCH /api/washer` par feuille : plusieurs champs doivent être
  // valides ensemble (un rayon sans adresse, une remise sans son type n'ont
  // pas de sens). En cas d'échec la feuille reste ouverte, avec la saisie.
  async function enregistrerZone(config: ZoneConfig): Promise<string | null> {
    const r = await enregistrerZoneCreneaux({ zone_config: config })
    if (!r.ok) return r.message
    setZone(config)
    setFeuille(null)
    router.refresh()
    return null
  }

  const ligneZone = resumeZone(zone)

  const peutAjouterPrestation = categories.length > 0

  // Deux vues : l'accueil de « Prestations et prix » (trois entrées) et la liste des
  // prestations. `?vue=prestations` est une vraie adresse : le geste « retour » du
  // téléphone ramène à l'accueil, comme n'importe quelle application.
  const parametres = useSearchParams()
  // Sur ordinateur, pas d'étape intermédiaire : la zone a sa carte dans « Ma page ».
  const vueListe = grandEcran || parametres.get('vue') === 'prestations'

  // `?voir=devis` (notification, fiche d'arrivée) : le réglage des devis arrive au milieu de l'écran.
  const voirDevis = parametres.get('voir') === 'devis'
  const refDevis = useRef<HTMLElement>(null)
  const [devisNouveau, setDevisNouveau] = useState(false)

  // `?modifier=<id>` ou `?ajouter=1` (carte « Mes prestations et prix » de Plus), `?categorie=<id>`
  // ou `?categorie=nouvelle` (carte « Mes catégories ») : la feuille s'ouvre tout de suite. Le
  // paramètre est retiré de l'adresse aussitôt, pour qu'un rechargement ne la rouvre pas.
  // Prestation ou catégorie introuvable, offre pleine : la liste seule.
  const aModifier = parametres.get('modifier')
  const aAjouter = parametres.get('ajouter') === '1'
  const aCategorie = parametres.get('categorie')
  // `?reglages=1` (carte « Réglages de réservation » de Plus) : la fenêtre des réglages.
  const aReglages = parametres.get('reglages') === '1'
  useEffect(() => {
    if (!aModifier && !aAjouter && !aCategorie && !aReglages) return
    const service = aModifier ? services.find(s => s.id === aModifier) : undefined
    const categorie = aCategorie && aCategorie !== 'nouvelle' ? categories.find(c => c.id === aCategorie) : undefined
    // eslint-disable-next-line react-hooks/set-state-in-effect -- ouverture demandée par l'adresse
    if (service) { arriveePrestation(); ouvrirPrestation(service) }
    else if (aAjouter && !lectureIncomplete && peutAjouterPrestation && !catalogueComplet) { arriveePrestation(); ouvrirNouvellePrestation() }
    else if (categorie) { arriveeCategorie(); setFeuille({ quoi: 'categorie', categorie }) }
    else if (aCategorie === 'nouvelle' && !lectureIncomplete) { arriveeCategorie(); setFeuille({ quoi: 'categorie', categorie: null }) }
    else if (aReglages) { arriveeReglages(); setFeuille({ quoi: 'reglages' }) }
    window.history.replaceState(null, '', `${window.location.pathname}?vue=prestations`)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- une seule ouverture par arrivée
  }, [aModifier, aAjouter, aCategorie, aReglages])
  useEffect(() => {
    if (!vueListe || !refDevis.current) return
    let vu = false
    try { vu = !!localStorage.getItem(CLE_ANNONCE_DEVIS); localStorage.setItem(CLE_ANNONCE_DEVIS, '1') } catch { /* badge montré quand même */ }
     
    if (!vu || voirDevis) setDevisNouveau(true)
    if (!voirDevis) return
    // Après la mise en page : au montage, les blocs du dessus n'ont pas encore leur hauteur.
    const attente = setTimeout(() => refDevis.current?.scrollIntoView({ block: 'center' }), 80)
    return () => clearTimeout(attente)
  }, [voirDevis, vueListe])

  const enteteListe = (
    <div className="flex items-center gap-1 pb-2">
      <RetourV2 href="/dashboard/parametres/prestations" hrefBureau="/dashboard/parametres#prestations" label={t('Ma page')} ariaLabel={t('Retour à Prestations et prix')} />
      <div className="min-w-0 flex-1">
        <h1 className={`text-[24px] leading-none ${titre}`}>{t('Prestations')}</h1>
        {!lectureIncomplete && (
          <p className={`mt-1.5 text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>
            {sousTitrePrestations(services.length, categories.length)}
          </p>
        )}
      </div>
      {!lectureIncomplete && peutAjouterPrestation && !catalogueComplet && (
        <button
          type="button"
          onClick={ouvrirNouvellePrestation}
          aria-label={t('Ajouter une prestation')}
          data-visite-cible="prestations"
          className={grandEcran
            ? `${BOUTON} shrink-0 gap-1.5 text-white`
            : 'flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white transition-transform active:scale-[.94] motion-reduce:transition-none'}
          style={{ background: 'var(--v2-color-accent)', ...PRESSION }}
        >
          <Plus size={grandEcran ? 18 : 22} strokeWidth={2.4} aria-hidden />
          {grandEcran && t('Ajouter une prestation')}
        </button>
      )}
    </div>
  )

  const enteteAccueil = (
    <div className="flex items-center gap-1 pb-2">
      <RetourV2 href="/dashboard/parametres" hrefBureau="/dashboard/parametres#prestations" label={t('Ma page')} ariaLabel={t('Retour à Plus')} />
      <h1 className={`text-[24px] leading-none ${titre}`}>{t('Prestations et prix')}</h1>
    </div>
  )

  const resumePrestations = lectureIncomplete
    ? t('À recharger : la lecture a échoué')
    : sousTitrePrestations(services.length, categories.length)

  const accueil = (
    <div className="mt-2">
      <CarteListe>
        <ul className="divide-y divide-[color:var(--v2-filet)]">
          <LigneDeuxNiveaux
            label={t('Prestations')}
            valeur={resumePrestations}
            ton={lectureIncomplete ? 'ambre' : undefined}
            cibleVisite="prestations"
            onClick={() => router.push('/dashboard/parametres/prestations?vue=prestations')}
          />
          <LigneDeuxNiveaux
            label={t('Zone d’intervention')}
            valeur={ligneZone.texte}
            ton={ligneZone.ton}
            onClick={() => setFeuille({ quoi: 'zone' })}
          />
        </ul>
      </CarteListe>
    </div>
  )

  // Ordinateur, catalogue court : ce réglage passe sous la liste pour équilibrer les colonnes.
  const surPlaceAGauche = grandEcran && services.length <= 6
  const surPlace = (
          <section aria-label={t('Sur place')} className="mt-[22px]">
            <CarteListe>
              <div className="flex items-center gap-1">
                <div className="min-w-0 flex-1 py-3">
                  <p className={`text-[15.5px] ${nom}`}>{t('Besoin d’une prise électrique')}</p>
                  <p className={`mt-0.5 text-[13.5px] ${corps} text-[color:var(--v2-color-gris)]`}>
                    {prise
                      ? t('Vos clients voient, avant de réserver, qu’ils doivent prévoir un accès à une prise électrique.')
                      : t('À cocher si vous n’avez pas de générateur dans votre camion.')}
                  </p>
                </div>
                <Interrupteur
                  actif={prise}
                  enCours={priseEnCours}
                  libelle={t('Demander un accès à une prise électrique avant la réservation')}
                  onClick={basculerPrise}
                />
              </div>
              <div className="flex items-center gap-1 border-t border-[color:var(--v2-filet)]">
                <div className="min-w-0 flex-1 py-3">
                  <p className={`text-[15.5px] ${nom}`}>{t('Besoin d’un point d’eau')}</p>
                  <p className={`mt-0.5 text-[13.5px] ${corps} text-[color:var(--v2-color-gris)]`}>
                    {eau
                      ? t('Vos clients voient, avant de réserver, qu’ils doivent prévoir un accès à un point d’eau.')
                      : t('À cocher si vous n’avez pas de cuve dans votre camion.')}
                  </p>
                </div>
                <Interrupteur
                  actif={eau}
                  enCours={eauEnCours}
                  libelle={t('Demander un accès à un point d’eau avant la réservation')}
                  onClick={basculerEau}
                />
              </div>
            </CarteListe>
            {priseErreur && <div className="mt-2"><Constat ton="rouge" role="alert">{priseErreur}</Constat></div>}
            {eauErreur && <div className="mt-2"><Constat ton="rouge" role="alert">{eauErreur}</Constat></div>}
          </section>
  )

  // Réglages communs à toutes les prestations, en deux groupes : dans la colonne de droite de cet
  // écran, et dans la fenêtre « Réglages de réservation » ouverte depuis la carte de Plus
  // (Alexandre, 2026-12-29 : « un bon pop-up, comme pour modifier une prestation »).
  const reglagesVehicule = (
    <>
          <section aria-label={t('Type de véhicule')} className="mt-[22px]">
            <CarteListe>
              <div className="flex items-center gap-1">
                <div className="min-w-0 flex-1 py-3">
                  <p className={`text-[15.5px] ${nom}`}>{t('Demander le type de véhicule')}</p>
                  <p className={`mt-0.5 text-[13.5px] ${corps} text-[color:var(--v2-color-gris)]`}>
                    {typeDemande
                      ? t('Vos clients choisissent citadine, berline, SUV… et paient le prix de ce type.')
                      : t('Vos clients choisissent seulement la prestation et le nombre de véhicules : le prix principal de chaque prestation s’applique.')}
                  </p>
                </div>
                <Interrupteur
                  actif={typeDemande}
                  enCours={typeEnCours}
                  libelle={t('Demander le type de véhicule sur la page de réservation')}
                  onClick={basculerTypeDemande}
                />
              </div>
            </CarteListe>
            {typeErreur && <div className="mt-2"><Constat ton="rouge" role="alert">{typeErreur}</Constat></div>}
          </section>

          {/* Recherche par marque et modèle (2026-12-12) : au choix du laveur, éteinte par défaut. */}
          {typeDemande && <section aria-label={t('Trouvez votre voiture')} className="mt-[22px]">
            <CarteListe>
              <div className="flex items-center gap-1">
                <div className="min-w-0 flex-1 py-3">
                  <p className={`text-[15.5px] ${nom}`}>{t('Recherche par marque et modèle')}</p>
                  <p className={`mt-0.5 text-[13.5px] ${corps} text-[color:var(--v2-color-gris)]`}>
                    {voiture
                      ? t('Vos clients peuvent choisir leur voiture (Renault, Clio V…) : le type de véhicule se choisit tout seul.')
                      : t('Vos clients choisissent directement le type de véhicule (citadine, SUV…).')}
                  </p>
                </div>
                <Interrupteur
                  actif={voiture}
                  enCours={voitureEnCours}
                  libelle={t('Proposer le choix de la voiture par marque et modèle')}
                  onClick={basculerVoiture}
                />
              </div>
            </CarteListe>
            {voitureErreur && <div className="mt-2"><Constat ton="rouge" role="alert">{voitureErreur}</Constat></div>}
          </section>}

          {/* Demande d'Alexandre (2026-10-19) : pouvoir éteindre le véhicule 3D de la page de
              réservation ; allumé par défaut pour tous. Sans type demandé, il n'y a rien à montrer. */}
          {typeDemande && <section aria-label={t('Silhouette du véhicule')} className="mt-[22px]">
            <CarteListe>
              <div className="flex items-center gap-1">
                <div className="min-w-0 flex-1 py-3">
                  <p className={`text-[15.5px] ${nom}`}>{t('Afficher la silhouette du véhicule')}</p>
                  <p className={`mt-0.5 text-[13.5px] ${corps} text-[color:var(--v2-color-gris)]`}>
                    {silhouettes
                      ? t('Sur votre page de réservation, le véhicule choisi par le client apparaît en 3D.')
                      : t('Votre page de réservation n’affiche pas le véhicule choisi.')}
                  </p>
                </div>
                <Interrupteur
                  actif={silhouettes}
                  enCours={silhouettesEnCours}
                  libelle={t('Afficher la silhouette du véhicule sur la page de réservation')}
                  onClick={basculerSilhouettes}
                />
              </div>
            </CarteListe>
            {silhouettesErreur && <div className="mt-2"><Constat ton="rouge" role="alert">{silhouettesErreur}</Constat></div>}
          </section>}

          {/* Couleur de la silhouette (2026-11-13) : grisée par défaut, teintée de la couleur de la page sinon. */}
          {typeDemande && silhouettes && <section aria-label={t('Couleur de la silhouette')} className="mt-[22px]">
            <CarteListe>
              <div className="flex items-center gap-1">
                <div className="min-w-0 flex-1 py-3">
                  <p className={`text-[15.5px] ${nom}`}>{t('Silhouette en couleur')}</p>
                  <p className={`mt-0.5 text-[13.5px] ${corps} text-[color:var(--v2-color-gris)]`}>
                    {couleur
                      ? t('Le véhicule choisi apparaît dans ses vraies couleurs (le camping-car reste grisé).')
                      : t('Le véhicule choisi apparaît en gris.')}
                  </p>
                </div>
                <Interrupteur
                  actif={couleur}
                  enCours={couleurEnCours}
                  libelle={t('Afficher la silhouette du véhicule en couleur')}
                  onClick={basculerCouleur}
                />
              </div>
            </CarteListe>
            {couleurErreur && <div className="mt-2"><Constat ton="rouge" role="alert">{couleurErreur}</Constat></div>}
          </section>}
    </>
  )
  /** `avecRef` : seul l'écran porte la cible de `?voir=devis` (la fenêtre n'en a pas besoin). */
  const reglagesReservation = (avecRef: boolean) => (
    <>
          {/* Plusieurs prestations par réservation (2026-11-13), demande de Paint Étrier 77 : éteint par défaut. */}
          <section aria-label={t('Plusieurs prestations')} className="mt-[22px]">
            <CarteListe>
              <div className="flex items-center gap-1">
                <div className="min-w-0 flex-1 py-3">
                  <p className={`text-[15.5px] ${nom}`}>{t('Plusieurs prestations par réservation')}</p>
                  <p className={`mt-0.5 text-[13.5px] ${corps} text-[color:var(--v2-color-gris)]`}>
                    {plusieurs
                      ? t('Vos clients peuvent cocher plusieurs prestations pour un même véhicule : prix et durée s’additionnent.')
                      : t('Vos clients choisissent une seule prestation par réservation.')}
                  </p>
                </div>
                <Interrupteur
                  actif={plusieurs}
                  enCours={plusieursEnCours}
                  libelle={t('Permettre de choisir plusieurs prestations dans une réservation')}
                  onClick={basculerPlusieurs}
                />
              </div>
            </CarteListe>
            {plusieursErreur && <div className="mt-2"><Constat ton="rouge" role="alert">{plusieursErreur}</Constat></div>}
          </section>

          {/* « Demander un devis » (2026-12-24) : éteint par défaut, chaque laveur l'allume lui-même. */}
          {demandesDevis !== null && <section ref={avecRef ? refDevis : undefined} aria-label={t('Demandes de devis')} className="mt-[22px]">
            <CarteListe>
              <div className="flex items-center gap-1">
                <div className="min-w-0 flex-1 py-3">
                  <p className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-[15.5px] ${nom}`}>
                    {t('Demandes de devis')}
                    {devisNouveau && <span className={`rounded-full px-2 py-0.5 text-[11.5px] text-white ${corpsFort}`} style={{ background: 'var(--v2-color-accent)' }}>{t('Nouveauté')}</span>}
                  </p>
                  <p className={`mt-0.5 text-[13.5px] ${corps} text-[color:var(--v2-color-gris)]`}>
                    {devis
                      ? t('Votre page propose « Demander un devis » : le client envoie ses photos, vous fixez le prix, il choisit son créneau.')
                      : t('Ajoutez un onglet « Demander un devis » à votre page, pour les travaux sans prix fixe.')}
                  </p>
                </div>
                <Interrupteur
                  actif={devis}
                  enCours={devisEnCours}
                  libelle={t('Proposer « Demander un devis » sur ma page')}
                  onClick={basculerDevis}
                />
              </div>
            </CarteListe>
            {devisErreur && <div className="mt-2"><Constat ton="rouge" role="alert">{devisErreur}</Constat></div>}
          </section>}
    </>
  )

  const contenu = (
    <div
      className={grandEcran
        ? 'text-[color:var(--v2-color-encre)] [font-family:var(--font-archivo)]'
        : 'max-w-3xl mx-auto -mx-3 sm:-mx-4 -mt-6 px-3 sm:px-4 pt-3 pb-6 bg-[color:var(--v2-color-fond)] text-[color:var(--v2-color-encre)] [font-family:var(--font-archivo)]'}
    >
      {vueListe ? enteteListe : enteteAccueil}

      {!vueListe ? accueil : lectureIncomplete ? (
        <div className="mt-4 rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)] px-4 py-4">
          <Constat ton="ambre" role="status">
            {t('Vos prestations n’ont pas pu être lues. Rien n’a été modifié. Rechargez la page avant d’y toucher : un écran vide ici ne veut pas dire que vous n’avez rien configuré.')}
          </Constat>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className={`${BOUTON} mt-4 w-full border border-[color:var(--v2-filet-fort)] text-[color:var(--v2-color-encre)]`}
            style={PRESSION}
          >
            {t('Recharger la page')}
          </button>
        </div>
      ) : vide ? (
        <>
          <PrestationsEtatVideV2
            onModele={creerDepuisModele}
            onAutre={() => setFeuille({ quoi: 'categorie', categorie: null })}
          />
        </>
      ) : (
        <div className={grandEcran ? 'mt-2 grid grid-cols-[minmax(0,1fr)_minmax(340px,420px)] items-start gap-6' : undefined}>
          <div className={grandEcran ? 'min-w-0 [&>section:first-child]:mt-0' : undefined}>
          {plafond !== null && (
            <BandeauPlafondV2
              enLigne={enLigne.length}
              plafond={plafond}
              offre={offre}
              aRanger={aMettreEnVeille(enLigne.length, plafond)}
              complet={catalogueComplet}
            />
          )}

          {!peutAjouterPrestation && (
            <p className={`mt-1 px-0.5 text-[13.5px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>
              {t('Créez d’abord une catégorie : elle liste ce que vos clients peuvent choisir (Voiture avec Citadine, Berline, SUV…).')}
            </p>
          )}

          {categories.map(cat => {
            const deLaCategorie = services.filter(s => s.category_id === cat.id)
            return (
              <Section
                key={cat.id}
                titre={cat.name}
                nombre={deLaCategorie.length}
                action={
                  <button
                    type="button"
                    onClick={() => setFeuille({ quoi: 'categorie', categorie: cat })}
                    aria-label={t('Modifier la catégorie {name}', { name: cat.name })}
                    className={`-mr-2 flex min-h-11 shrink-0 items-center px-2 text-[14.5px] ${corpsFort} underline decoration-[color:var(--v2-filet-fort)] underline-offset-4`}
                  >
                    {t('Modifier')}
                  </button>
                }
              >
                <CarteListe>
                  {deLaCategorie.length === 0 ? (
                    <p className={`py-3.5 text-[14px] ${corps} text-[color:var(--v2-color-gris)]`}>
                      {t('Aucune prestation dans cette catégorie.')}
                    </p>
                  ) : (
                    <ul className="divide-y divide-[color:var(--v2-filet)]">
                      {deLaCategorie.map(s => (
                        <LignePrestation avecDevis={demandesDevis !== null} key={s.id} service={s} categorie={cat} typeDemande={typeDemande} onOuvrir={() => ouvrirPrestation(s)} ouverte={ligneOuverte === s.id} onOuvrirLigne={() => setLigneOuverte(s.id)} onFermerLigne={fermerLigne} onSupprimer={() => supprimerDepuisLigne(s)} />
                      ))}
                    </ul>
                  )}
                </CarteListe>
              </Section>
            )
          })}

          {sansCategorie.length > 0 && (
            <Section titre={t('Sans catégorie')} nombre={sansCategorie.length}>
              <CarteListe>
                <ul className="divide-y divide-[color:var(--v2-filet)]">
                  {sansCategorie.map(s => (
                    <LignePrestation avecDevis={demandesDevis !== null} key={s.id} service={s} categorie={categorieDe(s.category_id)} typeDemande={typeDemande} onOuvrir={() => ouvrirPrestation(s)} ouverte={ligneOuverte === s.id} onOuvrirLigne={() => setLigneOuverte(s.id)} onFermerLigne={fermerLigne} onSupprimer={() => supprimerDepuisLigne(s)} />
                  ))}
                </ul>
              </CarteListe>
            </Section>
          )}

          <div className="mt-[22px]" data-visite-cible="prestations">
            <CarteListe>
              <Ligne label={t('+ Ajouter une catégorie')} onClick={() => setFeuille({ quoi: 'categorie', categorie: null })} chevron={false} />
            </CarteListe>
          </div>
          {surPlaceAGauche && surPlace}

          </div>

          {/* Réglages communs à toutes les prestations : à côté de la liste sur ordinateur. */}
          <Reglages titre={grandEcran ? t('Réglages') : null}>
            {reglagesVehicule}
            {reglagesReservation(true)}
          {!surPlaceAGauche && surPlace}
          </Reglages>
        </div>
      )}

      {feuille?.quoi === 'prestation' && (
        <FeuillePrestationV2
          service={feuille.service}
          formulaireInitial={feuille.formulaire}
          categories={categories}
          services={services}
          availabilities={availabilities}
          onEnregistrer={enregistrerPrestation}
          typeDemande={typeDemande}
          devis={demandesDevis === null ? undefined : { allume: devis }}
          lieuxMixtes={lieuxMixtes}
          centresProposes={centresProposes}
          onSupprimer={feuille.service ? () => demanderSuppression({ quoi: 'prestation', service: feuille.service! }) : undefined}
          // Ouvert à toutes les offres (Alexandre, 2026-10-10) : une prestation déjà réservée ne
          // se supprime pas, la veille est le seul moyen de la retirer de la page de réservation.
          veille={feuille.service ? {
            enVeille: estEnVeille(feuille.service),
            enCours: veilleEnCours === feuille.service.id,
            refus: veilleRefus,
            onBasculer: () => void basculerVeille(feuille.service!),
          } : undefined}
          // Sous une confirmation, Échap et la poignée ne ferment que la confirmation.
          onClose={suppression ? () => {} : fermerFeuille}
        />
      )}
      {feuille?.quoi === 'categorie' && (
        <FeuilleCategorieV2
          categorie={feuille.categorie}
          services={services}
          onEnregistrer={enregistrerCategorie}
          onSupprimer={feuille.categorie
            ? () => demanderSuppression({
                quoi: 'categorie',
                categorie: feuille.categorie!,
                nbPrestations: services.filter(s => s.category_id === feuille.categorie!.id).length,
              })
            : undefined}
          onClose={suppression ? () => {} : fermerFeuille}
        />
      )}

      {feuille?.quoi === 'reglages' && (
        <Feuille
          titre={t('Réglages de réservation')}
          sousTitre={t('Ce que vos clients choisissent en réservant.')}
          deuxColonnes={grandEcran}
          onClose={fermerFeuille}
          pied={(
            <button type="button" onClick={fermerFeuille} className={`${BOUTON} w-full text-white`} style={{ background: 'var(--v2-color-accent)', ...PRESSION }}>
              {t('Terminé')}
            </button>
          )}
        >
          <div className={`pb-2 ${COLONNES}`}>
            <div>
              <p className={TITRE_GROUPE}>{t('Véhicule')}</p>
              <div className={GROUPE_REGLAGES}>{reglagesVehicule}</div>
            </div>
            <div className="mt-6 min-[880px]:mt-0">
              <p className={TITRE_GROUPE}>{t('Réservation')}</p>
              <div className={GROUPE_REGLAGES}>{reglagesReservation(false)}</div>
              <p className={`mt-6 ${TITRE_GROUPE}`}>{t('Sur place')}</p>
              <div className="[&>section]:!mt-0">{surPlace}</div>
            </div>
          </div>
        </Feuille>
      )}

      {feuille?.quoi === 'zone' && (
        <FeuilleZoneV2
          zone={zone}
          adresseDeBase={adresseDeBase}
          onEnregistrer={enregistrerZone}
          onClose={fermerFeuille}
        />
      )}

      {suppression?.quoi === 'prestation' && (
        <ConfirmationSuppression
          titre={`Supprimer “${suppression.service.name}” ?`}
          texte={t('Elle disparaît de votre page de réservation.')}
          enCours={suppressionEnCours}
          erreur={suppressionErreur}
          onConfirmer={confirmerSuppression}
          onClose={() => setSuppression(null)}
        />
      )}
      {suppression?.quoi === 'categorie' && (
        <ConfirmationSuppression
          titre={`Supprimer “${suppression.categorie.name}” ?`}
          texte={
            suppression.nbPrestations === 0
              ? t('Aucune prestation n’y est rattachée.')
              : t('Ses {nbPrestations} prestation{v1} resteront, sans catégorie.', { nbPrestations: suppression.nbPrestations, v1: suppression.nbPrestations > 1 ? 's' : '' })
          }
          remarque={
            suppression.nbPrestations === 0
              ? undefined
              : t('Leurs types resteront cochés, mais vos clients ne verront plus leurs noms : rattachez-les d’abord à une autre catégorie si vous voulez les garder lisibles.')
          }
          enCours={suppressionEnCours}
          erreur={suppressionErreur}
          onConfirmer={confirmerSuppression}
          onClose={() => setSuppression(null)}
        />
      )}
    </div>
  )

  if (!grandEcran) return contenu

  return (
    <div className="flex flex-col gap-5">
      <div className="w-full">
        <ListeReglagesV2 {...liste} servicesCount={services.length} selection="prestations" />
      </div>
      <div className={`min-w-0 flex-1 ${fondMasque ? FOND_MASQUE : ''}`}>{contenu}</div>
    </div>
  )
}

/** Les réglages communs : posés à la suite sur téléphone ; une seule carte titrée sur ordinateur. */
/** Réglages en un seul cadre, séparés par des filets (colonne de l'écran et fenêtre des réglages). */
const GROUPE_REGLAGES = 'divide-y divide-[color:var(--v2-filet)] overflow-hidden rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)] [&>section]:!mt-0 [&>section>div:first-child]:rounded-none [&>section>div:first-child]:border-0'
const TITRE_GROUPE = `mb-2 text-[13px] ${corpsFort} text-[color:var(--v2-color-gris)]`

function Reglages({ titre: intitule, children }: { titre: string | null; children: React.ReactNode }) {
  if (!intitule) return <>{children}</>
  return (
    // `#reglages` : la carte « Réglages de réservation » de Plus mène ici.
    <div id="reglages" className="min-w-0 scroll-mt-6 [&>section]:mt-0">
      <Section titre={intitule} action={<span className="h-11" aria-hidden />}>
        <div className={GROUPE_REGLAGES}>
          {children}
        </div>
      </Section>
    </div>
  )
}
