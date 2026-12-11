'use client'

import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { MutableRefObject, RefObject } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { CalendarX2, ChevronLeft, ChevronRight, Mail, Navigation, Phone, Plus, TriangleAlert, Users2, X } from 'lucide-react'
import MoisV2 from '@/components/dashboard/MoisV2'
import { effectiveDuration, addonsDuration, formatPrice } from '@/lib/pricing'
import { detailUtile, lignesDetailPrix, nomsPrestations } from '@/lib/detailRendezVous'
import { toDateStr } from '@/lib/dateUtils'
import { estJourneeEntiere, journeeBloquee, minutesDepuisMinuit, effectiveTeamSize } from '@/lib/slots'
import { rdvEnSurcapacite, type RdvSurcapacite } from '@/lib/surcapacite'
import { plageBloquee } from '@/lib/horaires'
import { dayKey, formatHeure, isSameDay, layoutDayBookings } from '@/lib/calendarLayout'
import { useFuseau } from '@/components/FuseauContext'
import { villeDepuisAdresse } from '@/lib/adresse'
import { doitDemanderConfirmation, montantPrevu, statutAffiche, type StatutAffiche } from '@/lib/cloture'
import { useTrajetsRdv } from '@/hooks/useTrajetsRdv'
import { useRendezVousFiche } from '@/hooks/useRendezVousFiche'
import { useRendezVousManuel } from '@/hooks/useRendezVousManuel'
import { useConges, rendezVousTouches, avisRendezVousTouches } from '@/hooks/useConges'
import { useGrandEcran } from '@/hooks/useGrandEcran'
import ConfirmerClotureV2 from '@/components/dashboard/ConfirmerClotureV2'
import LigneAcompteV2 from '@/components/dashboard/LigneAcompteV2'
import LigneRemiseV2 from '@/components/dashboard/LigneRemiseV2'
import LigneAttributionV2, { EVENEMENT_ATTRIBUTION } from '@/components/dashboard/LigneAttributionV2'
import AvancementRdvV2, { EVENEMENT_AVANCEMENT } from '@/components/dashboard/AvancementRdvV2'
import { ConfirmationSuppression } from '@/components/dashboard/PrestationsUiV2'
import { LaveursAgendaCtx, LegendeLaveursV2, type LaveursAgenda, PuceLaveur, laveurDuRdv, useMembresAgenda } from '@/components/dashboard/LaveursAgenda'
import { COULEUR_NON_ATTRIBUE } from '@/lib/couleursLaveurs'
import { useGlisserRendezVous } from '@/hooks/useGlisserRendezVous'
import { minutesDepuisMinuitDe } from '@/lib/glisserRdv'
import FiltreLaveurV2, { TOUS_LES_LAVEURS, NON_ATTRIBUE } from '@/components/dashboard/FiltreLaveurV2'
import LignePrestationsV2, { type PrestationProposee } from '@/components/dashboard/LignePrestationsV2'
import { Feuille, puce } from '@/components/dashboard/FeuilleV2'
import RendezVousManuelV2 from '@/components/dashboard/RendezVousManuelV2'
import { reprendrePlanification } from '@/lib/devisVersAgenda'
import ProposerCreneauV2, { type OrigineCreneau } from '@/components/dashboard/ProposerCreneauV2'
import FeuilleGoogleAgendaV2, { issueDepuisParametre } from '@/components/dashboard/FeuilleGoogleAgendaV2'
import { BandeauConge, CongesAVenir, FeuilleAjoutConge, FeuilleSuppressionConge } from '@/components/dashboard/CongesV2'
import type { Booking, CalendrierProps, Unavailability } from '@/components/dashboard/calendrierTypes'
import { JoursMasquesV2, CarteJourVerrouilleeV2 } from '@/components/dashboard/ReservationVerrouilleeV2'
import { useBloquerDefilement, useGlisserPourFermer } from '@/hooks/useFeuilleTactile'
import { annoncerApresRetour } from '@/lib/confirmationEnvoi'
import ChoixItineraireV2 from '@/components/dashboard/ChoixItineraireV2'
import { semainesDuMois, compterActifsParJour, pointsRendezVous } from '@/lib/vueMois'
import { adresseAvecLieu } from '@/lib/centreAuto'
import { openGmail, openWhatsapp } from '@/lib/contact'
import { useT , useLocale } from '@/components/i18n/I18nProvider'
import { trans } from '@/lib/i18n/trans'

// Agenda, présentation v2 — réservée à la PWA installée en mode standalone
// (voir CalendrierDashboard.tsx, le point de branchement ; décision
// d'Alexandre, 2026-09-22 : le site reste v1 sans exception). Passe 7 de la
// refonte 2026, sous-lot 3 sur 3 — voir le compte rendu de la passe pour le
// découpage complet.
//
// Planche `project/Agenda.dc.html` : une journée à la fois (bandeau de 7
// jours en haut, pas de bascule mois/semaine/jour comme en v1), une ligne de
// temps verticale, le temps de route estimé entre deux jobs, un résumé en
// bas de journée. Chaque carte de rendez-vous pointe vers `Fiche.dc.html`
// dans la maquette — le même artboard que la fiche client, réutilisé comme
// lien de prototype plutôt qu'un artboard dédié à la fiche de rendez-vous
// actionnable : aucune référence de maquette ne couvre les actions
// (statut/reprogrammation/note/facture) construites dans ce sous-lot. Elles
// suivent donc les conventions déjà établies ailleurs en v2 (feuille,
// boutons Appeler/Message de ClientProfileModalV2.tsx, « point plein + le
// mot » pour les statuts), pas une maquette précise à reproduire au pixel.
//
// Logique réutilisée telle quelle, jamais dupliquée : `cleStatut` vient de
// `@/lib/calendarLayout`. Le temps de route entre deux rendez-vous vient de
// `useTrajetsRdv` (trajet en voiture réel via Google). `Booking`/`CalendrierProps` viennent de
// CalendrierDashboardV1.tsx : une seule définition de la forme des données
// envoyées par `calendrier/page.tsx`. Les quatre actions de la fiche
// (changer de statut, reprogrammer, écrire une note, émettre une facture)
// viennent de `useRendezVousFiche` (`src/hooks/useRendezVousFiche.ts`),
// extrait de CalendrierDashboardV1.tsx pendant ce sous-lot pour que v1 ET v2
// la partagent au lieu d'en dupliquer ~400 lignes fortement couplées à la
// liste complète des rendez-vous et des congés — voir ce fichier pour le
// détail. `ConfirmerClotureV2.tsx` est la seule pièce dupliquée (présentation
// pure, même logique `doitDemanderConfirmation`), pour les mêmes raisons que
// `ClientProfileModalV1`/`V2` divergent sur les statuts : aucune source
// commune de styles entre les deux langages visuels.
//
// **Sous-lot 3 : rendez-vous manuel et congés.** Ni l'un ni l'autre n'est sur
// l'artboard `Agenda.dc.html` ; construits avec les conventions v2 déjà
// posées. La logique vient de `useRendezVousManuel` et `useConges`
// (`src/hooks/`), extraits de CalendrierDashboardV1.tsx comme
// `useRendezVousFiche` l'avait été au sous-lot 2 ; la présentation vit dans
// `FeuilleV2.tsx` (feuille du bas générique), `RendezVousManuelV2.tsx` et
// `CongesV2.tsx`.
//   - Entrée unique : un « + » en haut à droite, à côté du titre. Pas de
//     bouton flottant en bas : la barre de navigation du bas (BarreBasV2) et
//     le bouton WhatsApp l'occupent déjà, un troisième objet flottant y
//     serait touché par erreur. Le « + » ouvre une feuille à deux choix
//     (nouveau rendez-vous / bloquer une période) : un seul point d'entrée à
//     retenir, un tap de plus pour l'action la plus fréquente, mais rien à
//     deviner. Les deux actions se préremplissent avec le jour affiché.
//   - Congés : un bandeau en tête du jour concerné (avec Supprimer), un point
//     sous le jour dans le bandeau des 7 jours, et une liste « Congés à venir »
//     en bas d'écran pour tout voir sans feuilleter les semaines.
//
// **Depuis (ajout du 2026-09-24, hors sous-lot) :** un nom de ville par
// rendez-vous (`villeDepuisAdresse`, voir RendezVousCarte plus bas — `null`
// sans invention quand l'adresse ne le donne pas sans ambiguïté) et le bouton
// « Proposer » sur un créneau libre, décidé ce jour-là par Alexandre : il ouvre
// `ProposerCreneauV2.tsx`, une feuille qui liste les clients du laveur et part
// vers WhatsApp ou SMS avec un message déjà écrit — voir ce fichier pour le
// détail (aucune table, aucune route, rien envoyé automatiquement).
//
// **Vue du mois (ajout du 2026-09-24, demande d'Alexandre, modèle : le
// Calendrier d'Apple).** L'agenda garde son bandeau de 7 jours comme vue
// d'arrivée ; la vue « mois » (`MoisV2.tsx`, défilement continu de mois en mois)
// s'ouvre par-dessus, et toucher un jour y ramène l'agenda positionné sur cette
// date. Deux entrées visibles en haut : le titre du mois (« Septembre ») et un
// bouton grille à côté du « + ». Le lien `?rdv=` n'y touche pas : la vue mois ne
// s'ouvre que sur un geste, l'agenda reste toujours la page d'arrivée.
// L'agenda reste monté dessous (`inert` tant que la vue est ouverte) : rien de
// ce qu'il tient — jour affiché, trajets déjà calculés — n'est perdu ni
// recalculé au retour.

const police = '[font-family:var(--font-archivo)]'
const corps = `${police} [font-weight:var(--v2-type-corps-poids)] [font-stretch:var(--v2-type-corps-largeur)]`
const corpsFort = `${police} [font-weight:var(--v2-type-corps-fort-poids)] [font-stretch:var(--v2-type-corps-largeur)]`
const nom = `${police} [font-weight:var(--v2-type-nom-poids)] [font-stretch:var(--v2-type-nom-largeur)]`
const titre = `${police} [font-weight:var(--v2-type-titre-poids)] [font-stretch:var(--v2-type-titre-largeur)] tracking-[var(--v2-type-titre-tracking)]`

const JOURS_INITIALE = ['L', 'M', 'M', 'J', 'V', 'S', 'D']
const MOIS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre']

// Même convention que ClientProfileModalV2.tsx (planche Système : « les
// statuts sont un point plein + le mot, jamais une pastille pastel ») —
// Terminé en gris, pas en bleu comme l'ancienne fiche l'inventait. Dupliqué
// ici volontairement (présentation, pas calcul) : les deux écrans n'ont pas
// encore de source commune pour ce tableau de libellés/couleurs.
const STATUT: Record<StatutAffiche, { couleur: string; label: string }> = {
  pending: { couleur: 'var(--v2-color-ambre)', label: 'En attente' },
  confirmed: { couleur: 'var(--v2-color-vert)', label: 'Confirmé' },
  done: { couleur: 'var(--v2-color-gris)', label: 'Terminé' },
  cancelled: { couleur: 'var(--v2-color-rouge)', label: 'Annulé' },
  a_cloturer: { couleur: 'var(--v2-color-ambre)', label: 'À clôturer' },
}

// En dessous, un gain de temps n'est pas montré : la maquette ne montre
// qu'un seul créneau libre notable (2 h), pas les petits écarts entre deux
// jobs enchaînés.
const SEUIL_LIBRE_MIN = 30

function dureeLisible(min: number): string {
  if (min < 60) return `${min} min`
  const h = Math.floor(min / 60)
  const m = min % 60
  return m === 0 ? `${h} h` : `${h} h ${m}`
}

/** Montant réellement facturé pour ce rendez-vous — même logique que le
 *  modal de détail v1 (`booked_price` prime, remise smart slot déduite). */
function montant(b: Booking): number {
  const base = b.booked_price ?? b.services?.price ?? 0
  return b.is_smart_slot && Number(b.smart_discount) > 0 ? base - Number(b.smart_discount) : base
}

function prixAffiche(b: Booking): string {
  return b.is_smart_slot && Number(b.smart_discount) > 0 ? formatPrice(montant(b)) : `${montant(b)} €`
}

/** Catégorie · nom de la prestation — même repli que le modal de détail v1
 *  (`selected.services.service_categories?.name` puis `.name`), pas le
 *  véhicule/l'option que montre la maquette au cas par cas : les déduire
 *  demanderait une règle de mise en forme différente pour chaque type de
 *  prestation, non couverte par une fonction existante. */
// Icônes reprises telles quelles de la planche `project/Agenda.dc.html`
// (mêmes tracés, mêmes épaisseurs) — la couleur passe par le jeton v2 plutôt
// que par le gris codé en dur de la maquette, pour suivre le mode sombre.
function IconeRoute() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="shrink-0" aria-hidden>
      <circle cx="6" cy="18.5" r="2.5" />
      <circle cx="18" cy="5.5" r="2.5" />
      <path d="M8.5 18.5h7a3.5 3.5 0 0 0 0-7h-7a3.5 3.5 0 0 1 0-7h6" />
    </svg>
  )
}

/** Grille d'un mois (bouton d'entrée de la vue du mois) : un cadre, un bandeau
 *  en haut, deux colonnes et deux lignes. Se distingue de l'icône d'onglet
 *  « Agenda » de la barre du bas (calendrier à anneaux). */
function IconeMois() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="3.5" y="4" width="17" height="16.5" rx="2.5" />
      <path d="M3.5 9.5h17M9.2 9.5v11M14.8 9.5v11M3.5 15h17" />
    </svg>
  )
}

function IconeLieu() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="shrink-0" aria-hidden>
      <path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z" />
      <circle cx="12" cy="10" r="2.6" />
    </svg>
  )
}

/** Distance en kilomètres, à une décimale comme la maquette (« 9,2 km »). */
function km(valeur: number): string {
  return valeur.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
}

/** Modèle(s) de véhicule saisis par le client à la réservation, s'il y en a —
 *  même donnée que la fiche v1 et les emails (`vehicles_detail[].models`). */
function modeleVehicule(b: Booking): string | null {
  const modeles = (b.vehicles_detail ?? []).flatMap(v => (v.models ?? []).map(m => m.trim()).filter(Boolean))
  if (modeles.length === 0) return null
  return modeles.length === 1 ? modeles[0] : `${modeles[0]} +${modeles.length - 1}`
}

function lignePrestation(b: Booking): string {
  if (!b.services) return 'Prestation'
  // Plusieurs prestations réservées : toutes sont nommées, « Lavage extérieur + Lavage complet ».
  const nom = nomsPrestations(b).join(' + ')
  // Avec un modèle, il remplace la catégorie : « Lavage complet · Tiguan » dit
  // plus au laveur que « Voiture · Lavage complet » (planche Agenda).
  const modele = modeleVehicule(b)
  if (modele) return `${nom} · ${modele}`
  return b.services.service_categories?.name
    ? `${b.services.service_categories.name} · ${nom}`
    : nom
}

/** Détail du prix d'un rendez-vous : la prestation, celles ajoutées, les options, le déplacement. */
function DetailPrixV2({ b, className }: { b: Booking; className: string }) {
  const tr = useT()
  const lignes = lignesDetailPrix(b)
  if (!detailUtile(lignes)) return null
  return (
    <div className={className}>
      <p className={`text-[12px] ${corps} text-[color:var(--v2-color-gris)]`}>{tr('Détail du prix')}</p>
      {lignes.map(l => (
        <div key={l.cle} className={`flex items-center justify-between text-[13.5px] ${corps} text-[color:var(--v2-color-encre)]`}>
          <span>{l.libelle}</span>
          <span className="tabular-nums">{l.genre === 'principale' ? `${l.montant} €` : `+${l.montant} €`}</span>
        </div>
      ))}
    </div>
  )
}

/** D'où mesurer la distance des clients : le rendez-vous qui précède le trou, ou à défaut celui
 *  qui le suit (quand le précédent n'a ni coordonnées ni adresse). */
function origineDuTrou(precedent: Booking, suivant: Booking): OrigineCreneau {
  const position = (b: Booking) => (typeof b.lat === 'number' && typeof b.lng === 'number' ? { lat: b.lat, lng: b.lng } : null)
  const adresse = (b: Booking) => b.address?.trim() || null
  // Le précédent d'abord (ses coordonnées, sinon son adresse), puis le suivant.
  for (const [b, voisin] of [[precedent, 'précédent'], [suivant, 'suivant']] as const) {
    const p = position(b)
    if (p) return { position: p, adresse: adresse(b), voisin }
    const a = adresse(b)
    if (a) return { position: null, adresse: a, voisin }
  }
  return { position: null, adresse: null, voisin: 'précédent' }
}

type PrestationsFiche = {
  catalogue: PrestationProposee[]
  debutSuivant: string | null
  onMaj: (champs: Pick<Booking, 'booked_price' | 'vehicles_detail' | 'selected_addons' | 'ends_at'>) => void
}

/** Début du rendez-vous suivant le même jour, pour prévenir qu'une prestation ajoutée le fait
 *  déborder. Seulement pour un laveur seul : en équipe, un autre peut le prendre. */
function debutDuSuivant(b: Booking, tous: Booking[], teamSize: number): string | null {
  if (teamSize > 1) return null
  const debut = new Date(b.scheduled_at)
  const suivants = tous
    .filter(x => x.id !== b.id && x.status !== 'cancelled' && isSameDay(new Date(x.scheduled_at), debut) && new Date(x.scheduled_at).getTime() > debut.getTime())
    .sort((x, y) => new Date(x.scheduled_at).getTime() - new Date(y.scheduled_at).getTime())
  return suivants[0]?.scheduled_at ?? null
}

function finRendezVous(b: Booking): Date {
  const duree = effectiveDuration((b.services?.duration_minutes ?? 60) + addonsDuration(b.selected_addons), b.vehicle_count)
  return new Date(new Date(b.scheduled_at).getTime() + duree * 60_000)
}

type Trajet = { minutes: number; km: number } | null

// ── Passe bureau (2026-10-06) : la grille « semaine », écran 3 de la maquette bureau ──────────
//
// La grille a besoin d'une plage d'heures pour positionner les rendez-vous. Aucune des horaires
// d'ouverture (`availabilities`) n'est chargée par cet écran — ni par la v1, ni par la v2
// mobile — et en charger ici serait une requête nouvelle, hors du périmètre de cette passe (voir
// le rapport). La plage s'adapte donc seulement aux VRAIS rendez-vous de la semaine affichée,
// avec un plancher raisonnable (8h-19h, la plage déjà utilisée par la maquette) qu'elle élargit
// si besoin plutôt que de les couper.
const HEURE_MIN_DEFAUT = 8
const HEURE_MAX_DEFAUT = 19

function plageHeuresSemaine(joursActifs: Booking[][]): { debut: number; fin: number } {
  let debut = HEURE_MIN_DEFAUT
  let fin = HEURE_MAX_DEFAUT
  for (const jour of joursActifs) {
    for (const b of jour) {
      const d = new Date(b.scheduled_at)
      const h = d.getHours() + d.getMinutes() / 60
      if (h < debut) debut = Math.floor(h)
      const f = finRendezVous(b)
      const hf = f.getHours() + f.getMinutes() / 60
      if (hf > fin) fin = Math.ceil(hf)
    }
  }
  return { debut, fin: Math.max(fin, debut + 1) }
}

const CLE_VUE_JOUR_TEL = 'wb_agenda_vue_jour_tel'

/** Agenda d'un employé : consultation seule, sans prix. Lu par les fiches et les lignes plus bas,
 *  pour ne pas faire descendre une prop à travers chaque composant. Le serveur reste l'autorité :
 *  les routes de modification refusent un employé, et la page ne lui envoie ni prix ni e-mail client. */
const LectureSeuleCtx = createContext(false)

export default function CalendrierDashboardV2(props: CalendrierProps) {
  // Laveurs et couleurs de l'entreprise (offre Business, côté manager) : lus une fois, partagés par toutes les vues de l'agenda.
  const laveurs = useMembresAgenda(!props.lectureSeule)
  return (
    <LectureSeuleCtx.Provider value={!!props.lectureSeule}>
      <LaveursAgendaCtx.Provider value={laveurs}>
        <CalendrierInterne {...props} laveurs={laveurs} />
      </LaveursAgendaCtx.Provider>
    </LectureSeuleCtx.Provider>
  )
}

function CalendrierInterne({ laveurs = null, bookings: initialBookings, unavailabilities: initialUnavailabilities, teamSize, services, categories, washerId, centreAuto = null, facturationPrete, googleAgendaConnecte, joursMasques = [], masquees = [], offreDeblocage = 'Pro' }: CalendrierProps & { laveurs?: LaveursAgenda | null }) {
  const fuseau = useFuseau()
  const loc = useLocale()
  const tr = useT()
  const ro = useContext(LectureSeuleCtx)
  // Passe « bureau » (2026-10-06, Alexandre, 2026-10-03) : au-delà de `SEUIL_GRAND_ECRAN_PX`
  // (1024px, `grandEcran.ts`), même hook que ClientsViewV2.tsx/AccueilV2.tsx — pas un seuil
  // inventé en double. `false` au rendu serveur et jusqu'à l'hydratation : l'écran démarre donc
  // toujours en disposition téléphone, comme avant cette passe. `CalendrierDashboard.tsx` (le
  // point de branchement) a déjà décidé plus haut si cet écran v2 se montre du tout (PWA, ou
  // site + grand écran + `washer.beta_refonte`, voir `useDashboardV2.ts`) ; ici, la question est
  // seulement « ai-je la place pour une grille de semaine et un panneau de fiche à côté ».
  const grandEcran = useGrandEcran()
  // Trois onglets du châssis bureau (planche Agenda/Agenda-semaine/Agenda-mois), distincts de
  // `vue` plus bas (qui reste la mécanique mobile — bandeau de 7 jours / couche plein écran du
  // mois — inchangée). Seulement lu quand `grandEcran` est vrai.
  const [vueBureau, setVueBureau] = useState<'jour' | 'semaine' | 'mois'>('jour')
  const [today] = useState(() => new Date())
  const [dayDate, setDayDate] = useState(() => new Date(today.getFullYear(), today.getMonth(), today.getDate()))
  const [bookings, setBookings] = useState(initialBookings)
  // Filtre « Laveur » (offre Business) : n'agit que sur l'affichage des jours, jamais sur les vérifications de disponibilité.
  // `?laveur=<id>` (lien depuis « Mes laveurs ») : l'agenda s'ouvre déjà filtré sur ce laveur.
  const laveurUrl = useSearchParams().get('laveur')
  const [laveurFiltre, setLaveurFiltre] = useState(laveurUrl ?? TOUS_LES_LAVEURS)
  useEffect(() => {
    function surAttribution(e: Event) {
      const { id, membreId } = (e as CustomEvent<{ id: string; membreId: string | null }>).detail
      setBookings(prev => prev.map(b => (b.id === id ? { ...b, assigned_member_id: membreId } : b)))
    }
    function surAvancement(e: Event) {
      const { id, champs } = (e as CustomEvent<{ id: string; champs: Partial<Booking> }>).detail
      setBookings(prev => prev.map(b => (b.id === id ? { ...b, ...champs } : b)))
    }
    window.addEventListener(EVENEMENT_ATTRIBUTION, surAttribution)
    window.addEventListener(EVENEMENT_AVANCEMENT, surAvancement)
    return () => {
      window.removeEventListener(EVENEMENT_ATTRIBUTION, surAttribution)
      window.removeEventListener(EVENEMENT_AVANCEMENT, surAvancement)
    }
  }, [])
  // Vue du jour sur téléphone : la liste, ou la grille des heures (où l'on déplace un rendez-vous en le faisant glisser).
  // Le choix est retenu d'une visite à l'autre.
  const [vueJourTel, setVueJourTel] = useState<'liste' | 'grille'>('liste')
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- lecture initiale du stockage du navigateur
    try { if (localStorage.getItem(CLE_VUE_JOUR_TEL) === 'grille') setVueJourTel('grille') } catch { /* liste par défaut */ }
  }, [])
  function choisirVueJourTel(v: 'liste' | 'grille') {
    setVueJourTel(v)
    try { localStorage.setItem(CLE_VUE_JOUR_TEL, v) } catch { /* rien à faire */ }
  }
  const [menuAjout, setMenuAjout] = useState(false)
  // Vue d'arrivée = le bandeau de 7 jours (« semaine ») ; « mois » = la couche
  // plein écran de `MoisV2.tsx`.
  const [vue, setVue] = useState<'semaine' | 'mois'>('semaine')
  // Vrai pendant le zoom de la vue du mois vers le jour choisi : l'agenda s'avance.
  const [arrivee, setArrivee] = useState(false)
  // Créneau libre en cours de proposition à un client — voir ProposerCreneauV2.tsx.
  const [creneauPropose, setCreneauPropose] = useState<{ debut: Date; fin: Date; ville: string | null; origine: OrigineCreneau } | null>(null)

  // Congés — partagés avec CalendrierDashboardV1.tsx via `useConges`. Ils
  // possèdent l'état `unavails`, lu ensuite par les deux autres hooks pour
  // le calcul de capacité.
  const {
    unavails,
    addModal, setAddModal,
    delModal, setDelModal,
    uSaving, uErreur,
    getUnavail, openAddModal, isFullyUnavailable, saveUnavail, deleteUnavail,
  } = useConges({ initialUnavailabilities, teamSize })

  // Rendez-vous manuel — partagé avec CalendrierDashboardV1.tsx via
  // `useRendezVousManuel`. `onCree` place l'agenda sur le jour du rendez-vous
  // qu'on vient de créer : sans ça, créer un rendez-vous pour un autre jour
  // que celui affiché ne montrerait rien de changé.
  const {
    manualModal, setManualModal,
    manualSaving, manualErr,
    feasibilityWarn, setFeasibilityWarn,
    setOverrideFeasibility,
    openManualModal, openManualFromDevis, updateManual, submitManualBooking,
    serviceTypes,
  } = useRendezVousManuel({
    bookings, setBookings, unavailabilities: unavails, teamSize, services, categories, washerId, centreAuto,
    onCree: b => {
      const d = new Date(b.scheduled_at)
      setDayDate(new Date(d.getFullYear(), d.getMonth(), d.getDate()))
    },
  })

  // Fiche de rendez-vous actionnable (statut, reprogrammation, note,
  // facture) — partagée avec CalendrierDashboardV1.tsx, voir le grand
  // commentaire en tête de fichier et `useRendezVousFiche`.
  const {
    selected, setSelected, openBooking,
    updating, majPrix, majAcompte, majPrestations,
    editNotes, setEditNotes, notesSaving, saveNotes,
    rescheduling, setRescheduling, startReschedule, deplacerRendezVous,
    editDate, setEditDate, editTime, setEditTime, rescheduleSaving, rescheduleErr, saveReschedule,
    updateStatus,
    clotureDemandee, setClotureDemandee,
    factureEnCours, factureMsg, emettreFactureManuelle,
  } = useRendezVousFiche({ bookings, setBookings, unavailabilities: unavails, teamSize })

  // Ajout / retrait de prestation dans la fiche ouverte (LignePrestationsV2).
  const prestationsFiche: PrestationsFiche | null = selected
    ? { catalogue: services, debutSuivant: debutDuSuivant(selected, bookings, teamSize), onMaj: champs => majPrestations(selected.id, champs) }
    : null

  // Arrivée depuis une notification : `?rdv=<id>` ouvre la fiche tout de
  // suite, positionnée sur le bon jour — même besoin que
  // CalendrierDashboardV1.tsx (voir son commentaire sur ce même mécanisme),
  // mais propre à cet écran : l'agenda v2 n'affiche qu'un seul jour à la
  // fois, pas de mois/semaine à recaler. Contrairement à v1 (préservé à
  // l'identique, y compris son comportement existant sur ce point precis),
  // on appelle `openBooking` plutôt que d'écrire directement `setSelected` :
  // la note existante est donc bien pré-remplie dans le champ éditable dès
  // l'arrivée par ce lien — ce code est nouveau, sans contrainte de
  // non-régression, alors autant qu'il n'ait pas ce défaut.
  const searchParams = useSearchParams()
  const rdvParam = searchParams.get('rdv')
  // Retour de Google (`?google=ok|erreur|sans-jeton`) : la feuille s'ouvre d'elle-même
  // pour dire ce qui s'est passé.
  const issueGoogle = issueDepuisParametre(searchParams.get('google'))
  // `?google=ouvrir` : on arrive d'un raccourci de la configuration, la feuille s'ouvre
  // directement sur l'état de la connexion (Alexandre, 2026-09-27). Les autres valeurs sont
  // les issues du retour OAuth, qui portent en plus un message.
  const [feuilleGoogle, setFeuilleGoogle] = useState(
    issueGoogle !== null || searchParams.get('google') === 'ouvrir',
  )
  // `?nouveau=rdv` : le « + » de la barre du bas (ChoixNouveauV2.tsx). La saisie s'ouvre, et le
  // paramètre est retiré aussitôt pour que le toucher suivant soit bien une nouvelle navigation.
  const router = useRouter()
  const nouveauRdv = searchParams.get('nouveau') === 'rdv'
  useEffect(() => {
    if (!nouveauRdv || ro) return
    openManualModal(dayDate)
    router.replace('/dashboard/calendrier', { scroll: false })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- à l'arrivée du paramètre seulement
  }, [nouveauRdv])
  // `?nouveau=devis` : on arrive d'un devis accepté (« Planifier dans l'agenda »). Le formulaire
  // s'ouvre rempli avec ce que le devis sait ; le jour et l'heure restent à choisir.
  const depuisDevis = searchParams.get('nouveau') === 'devis'
  useEffect(() => {
    if (!depuisDevis || ro) return
    const p = reprendrePlanification()
    if (p) openManualFromDevis(p)
    router.replace('/dashboard/calendrier', { scroll: false })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- à l'arrivée du paramètre seulement
  }, [depuisDevis])
  const rdvApplique = useRef(false)

  useEffect(() => {
    if (rdvApplique.current || !rdvParam) return
    const rdv = bookings.find(b => b.id === rdvParam)
    if (!rdv) return
    rdvApplique.current = true
    const d = new Date(rdv.scheduled_at)
    // eslint-disable-next-line react-hooks/set-state-in-effect -- navigation vers le rendez-vous du lien ?rdv= une fois chargé
    setDayDate(new Date(d.getFullYear(), d.getMonth(), d.getDate()))
    openBooking(rdv)
  }, [rdvParam, bookings, openBooking])

  // Le bandeau de 7 jours est CENTRÉ sur le jour affiché (demande d'Alexandre, 2026-09-26) :
  // le jour choisi est toujours celui du milieu, trois jours avant, trois après. Toucher un
  // autre jour recentre le bandeau sur lui, avec un glissement (voir plus bas). Partagé par le
  // bandeau mobile ET par celui de l'onglet « Jour » bureau (`BandeauSemaineBureauV2`) depuis le
  // 2026-10-09 — avant cette date, le bureau recevait `semaineBureau` par erreur (une vraie
  // semaine lundi → dimanche), ce qui décentrait le jour choisi dès qu'il n'était pas un lundi.
  const weekDays = useMemo(
    () => Array.from({ length: 7 }, (_, i) => { const d = new Date(dayDate); d.setDate(d.getDate() + i - 3); return d }),
    [dayDate],
  )
  // Sur ORDINATEUR, la semaine est une vraie semaine : lundi → dimanche, celle qui contient
  // le jour affiché. La règle du « jour au milieu » ci-dessus vaut pour le bandeau du
  // téléphone, où elle sert à choisir un jour du bout du pouce ; une grille hebdomadaire,
  // elle, se lit comme un calendrier — et c’est ce que montre la maquette (écran 3), en
  // accord avec les sept points d’« Aujourd’hui » (semaineAccueil.ts, lundi → dimanche).
  // Sans ça, les deux écrans ne disaient pas la même chose par « cette semaine ».
  const semaineBureau = useMemo(() => {
    const lundi = new Date(dayDate)
    // getDay() : 0 = dimanche. On recule jusqu’au lundi qui précède (dimanche recule de 6).
    lundi.setDate(lundi.getDate() - ((lundi.getDay() + 6) % 7))
    return Array.from({ length: 7 }, (_, i) => { const d = new Date(lundi); d.setDate(d.getDate() + i); return d })
  }, [dayDate])
  const bandeauRef = useRef<HTMLDivElement>(null)
  // Décalage (en jours) du jour touché par rapport au milieu, posé au clic/toucher : lu par
  // l'effet qui suit le changement de jour pour faire glisser le bandeau. Partagé par le bandeau
  // mobile (`bandeauRef` posé sur son conteneur) et celui du bureau (`BandeauSemaineBureauV2`,
  // qui reçoit la même paire de refs) — jamais les deux montés en même temps (téléphone/bureau
  // sont deux retours distincts de ce composant), donc une seule paire de refs suffit. Côté
  // bureau, les flèches ‹ › de l'en-tête posent aussi ce décalage (en jours entiers, ±1 ou ±7)
  // avant de déplacer `dayDate` : c'est exactement le même geste qu'un clic sur un jour du
  // bandeau, vu du décalage qu'il produit.
  const decalageBandeau = useRef(0)
  useLayoutEffect(() => {
    const k = decalageBandeau.current
    decalageBandeau.current = 0
    const boutons = bandeauRef.current?.querySelectorAll<HTMLElement>('button')
    if (!k || !boutons || boutons.length < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const pas = boutons[1].getBoundingClientRect().left - boutons[0].getBoundingClientRect().left
    boutons.forEach(b => b.animate(
      [{ transform: `translateX(${k * pas}px)` }, { transform: 'translateX(0)' }],
      { duration: 280, easing: 'cubic-bezier(.23, 1, .32, 1)' },
    ))
  }, [dayDate])

  // Rendez-vous qui dépassent la capacité du moment (ex. deux simultanés alors qu'un laveur a été désactivé) : signalés,
  // jamais déplacés ni supprimés. Calculé sur TOUS les rendez-vous, pas seulement ceux que le filtre « Laveur » affiche.
  const enSurcapacite = useMemo(
    () => rdvEnSurcapacite(bookings as unknown as RdvSurcapacite[], jour => effectiveTeamSize(teamSize, unavails, jour)),
    [bookings, teamSize, unavails],
  )

  const byDate = useMemo(() => {
    const m = new Map<string, Booking[]>()
    const affiches = laveurFiltre === TOUS_LES_LAVEURS
      ? bookings
      : bookings.filter(b => (laveurFiltre === NON_ATTRIBUE ? !b.assigned_member_id : b.assigned_member_id === laveurFiltre))
    affiches.forEach(b => {
      const k = dayKey(new Date(b.scheduled_at))
      if (!m.has(k)) m.set(k, [])
      m.get(k)!.push(b)
    })
    return m
  }, [bookings, laveurFiltre])

  const jourBrut = useMemo(
    () => [...(byDate.get(dayKey(dayDate)) ?? [])].sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at)),
    [byDate, dayDate],
  )
  const jour = jourBrut
  const masqueesDuJour = useMemo(
    () => masquees.filter(m => dayKey(new Date(m.scheduled_at)) === dayKey(dayDate)),
    [masquees, dayDate],
  )
  // Un rendez-vous annulé n'occupe plus de temps : il reste visible dans la
  // liste (jamais escamoté), mais n'entre dans aucun calcul de trajet, de
  // créneau libre ou de total.
  const actifs = useMemo(() => jour.filter(b => b.status !== 'cancelled'), [jour])

  // Trajet en voiture réel (Google, via `/api/trajet`) entre rendez-vous
  // consécutifs : pour le seul jour affiché, et rien n'est demandé sous deux
  // rendez-vous non annulés — chaque appel Google est facturé. Sans réponse de
  // Google, aucun trajet n'est affiché (pas de repli à vol d'oiseau : il
  // sous-estimait le temps de route de moitié).
  const trajets = useTrajetsRdv(actifs)
  const trajetEntre = (a: Booking, b: Booking): Trajet => trajets.get(`${a.id}>${b.id}`) ?? null

  const totalRoute = useMemo(() => {
    let somme = 0
    let connu = false
    for (let i = 0; i < actifs.length - 1; i++) {
      const t = trajets.get(`${actifs[i].id}>${actifs[i + 1].id}`)
      if (t) { somme += t.minutes; connu = true }
    }
    return connu ? somme : null
  }, [actifs, trajets])
  const totalPrix = useMemo(() => actifs.reduce((s, b) => s + montant(b), 0), [actifs])

  const blocagesDuJour = unavails
    .filter(u => u.start_date <= toDateStr(dayDate) && toDateStr(dayDate) <= u.end_date)
    .sort((a, b) => Number(!estJourneeEntiere(a)) - Number(!estJourneeEntiere(b)) || (a.start_time ?? '').localeCompare(b.start_time ?? ''))
  const auJourdhui = toDateStr(today)
  const congesAVenir = useMemo(
    () => unavails.filter(u => u.end_date >= auJourdhui).sort((a, b) => a.start_date.localeCompare(b.start_date)),
    [unavails, auJourdhui],
  )

  function allerSemaine(delta: number) {
    setDayDate(d => { const n = new Date(d); n.setDate(n.getDate() + delta * 7); return n })
  }

  // Flèches ‹ › bureau de l'en-tête (demande d'Alexandre, 2026-10-09) : un pas qui suit l'onglet
  // actif — un jour en « Jour », une semaine en « Semaine ». Pas de cas « mois » ici : l'onglet
  // Mois a déjà ses propres flèches, posées directement à côté du nom du mois dans
  // `MoisBureauV2` (convention d'agenda : on navigue depuis l'en-tête de la grille qu'on regarde,
  // pas depuis un en-tête général qui n'a plus de rapport avec elle) — en ajouter une seconde
  // paire ici ferait doublon. `decalageBandeau` est posé pour que le bandeau de l'onglet Jour
  // glisse visuellement du même nombre de jours que le clic flèche en représente, comme un clic
  // direct sur un jour du bandeau (voir son commentaire plus haut).
  function naviguerBureau(delta: number) {
    const jours = vueBureau === 'semaine' ? delta * 7 : delta
    decalageBandeau.current = jours
    setDayDate(d => { const n = new Date(d); n.setDate(n.getDate() + jours); return n })
  }

  const estAujourdhui = dayDate.getFullYear() === today.getFullYear() && dayDate.getMonth() === today.getMonth() && dayDate.getDate() === today.getDate()
  const sousTitre = estAujourdhui
    ? tr('Aujourd’hui · {v0}', { v0: dayDate.toLocaleDateString(loc, { day: 'numeric' }) })
    : dayDate.toLocaleDateString(loc, { weekday: 'long', day: 'numeric' })

  // ── Passe bureau (2026-10-06) ───────────────────────────────────────────────────────────────
  //
  // Un retour séparé, AVANT le retour mobile ci-dessous (inchangé, jamais touché par cette
  // passe) — même schéma que ClientsViewV2.tsx/AccueilV2.tsx : toutes les données et actions
  // (bookings, byDate, jour, actifs, trajets, congés, les quatre hooks) sont déjà calculées
  // plus haut et partagées entre les deux branches ; seule la présentation change. Trois
  // onglets (planches Agenda / Agenda-semaine / Agenda-mois) plutôt qu'un bandeau de 7 jours +
  // une couche plein écran : le grand écran a la place de montrer une semaine entière d'un
  // coup, ce qu'un pouce ne permet pas (voir le rapport de la passe).
  if (grandEcran) {
    const nbRdvSemaine = semaineBureau.reduce(
      (s, d) => s + (byDate.get(dayKey(d)) ?? []).filter(b => b.status !== 'cancelled').length,
      0,
    )
    const sousTitreBureau = vueBureau === 'jour'
      ? tr('{length} rendez-vous {v1}{v2}', { length: actifs.length, v1: estAujourdhui ? tr('aujourd’hui') : dayDate.toLocaleDateString(loc, { weekday: 'long', day: 'numeric' }), v2: totalRoute !== null ? ` · ~${totalRoute} min de route` : '' })
      : vueBureau === 'semaine'
        ? tr('{v0} – {v1} · {nbRdvSemaine} rendez-vous cette semaine', { v0: semaineBureau[0].toLocaleDateString(loc, { day: 'numeric', month: 'short' }), v1: semaineBureau[6].toLocaleDateString(loc, { day: 'numeric', month: 'short' }), nbRdvSemaine })
        : tr('{v0} {v1} · {v2} sélectionné · {length} rendez-vous{v4}', { v0: MOIS[dayDate.getMonth()], v1: dayDate.getFullYear(), v2: dayDate.toLocaleDateString(loc, { weekday: 'long', day: 'numeric' }), length: actifs.length, v4: totalRoute !== null ? ` · ~${totalRoute} min de route` : '' })

    return (
      <>
      <div className={`space-y-5 pb-6 bg-[color:var(--v2-color-fond)] text-[color:var(--v2-color-encre)] ${police}`}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className={`text-[22px] ${titre}`}>{tr('Agenda')}</h1>
            <p className={`mt-1 text-[13px] ${corps} text-[color:var(--v2-color-gris)] tabular-nums`}>{sousTitreBureau}</p>
            {!ro && <FiltreLaveurV2 valeur={laveurFiltre} onChange={setLaveurFiltre} membres={laveurs?.membres} />}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {/* Flèches ‹ › + « Aujourd'hui » : seulement en Jour/Semaine (l'onglet Mois a les
                siennes, voir `naviguerBureau`). Dans l'en-tête plutôt qu'autour du bandeau/de la
                grille : la grille « Semaine » a 7 colonnes qui ont besoin de chaque pixel de
                largeur, un ‹ › de chaque côté le leur aurait pris. Remplace le lien « Revenir à
                aujourd'hui » qui vivait sous le bandeau de l'onglet Jour — même action, pas de
                doublon. */}
            {vueBureau !== 'mois' && (
              <div className="flex items-center gap-0.5 rounded-[var(--v2-radius-pilule)] border border-[color:var(--v2-filet-fort)] p-1">
                <button
                  type="button"
                  onClick={() => naviguerBureau(-1)}
                  aria-label={vueBureau === 'semaine' ? tr('Semaine précédente') : tr('Jour précédent')}
                  className="flex h-9 w-9 items-center justify-center rounded-full text-[color:var(--v2-color-gris)] transition-colors hover:text-[color:var(--v2-color-encre)]"
                >
                  <ChevronLeft size={16} strokeWidth={2} />
                </button>
                {!estAujourdhui && (
                  <button
                    type="button"
                    onClick={() => setDayDate(new Date(today.getFullYear(), today.getMonth(), today.getDate()))}
                    className={`h-9 rounded-[var(--v2-radius-pilule)] px-2.5 text-[12.5px] ${corpsFort}`}
                    style={{ color: 'var(--v2-color-accent)' }}
                  >
                    {tr('Aujourd’hui')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => naviguerBureau(1)}
                  aria-label={vueBureau === 'semaine' ? tr('Semaine suivante') : tr('Jour suivant')}
                  className="flex h-9 w-9 items-center justify-center rounded-full text-[color:var(--v2-color-gris)] transition-colors hover:text-[color:var(--v2-color-encre)]"
                >
                  <ChevronRight size={16} strokeWidth={2} />
                </button>
              </div>
            )}
            <div className="flex items-center gap-1 rounded-[var(--v2-radius-pilule)] border border-[color:var(--v2-filet-fort)] p-1">
              {([['jour', 'Jour'], ['semaine', 'Semaine'], ['mois', 'Mois']] as const).map(([v, libelle]) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setVueBureau(v)}
                  aria-pressed={vueBureau === v}
                  className={`h-9 rounded-[var(--v2-radius-pilule)] px-3.5 text-[13px] ${corpsFort} transition-colors ${
                    vueBureau === v ? 'bg-[color:var(--v2-color-encre)] text-[color:var(--v2-color-surface)]' : 'text-[color:var(--v2-color-gris)]'
                  }`}
                >
                  {libelle}
                </button>
              ))}
            </div>
            {!ro && (
              <button
                type="button"
                onClick={() => setMenuAjout(true)}
                aria-haspopup="dialog"
                className={`flex h-9 items-center gap-1.5 rounded-[var(--v2-radius-pilule)] px-4 text-[13.5px] ${corpsFort} text-white transition-transform active:scale-[.97]`}
                style={{ background: 'var(--v2-color-accent)', transitionDuration: 'var(--v2-duration-press)', transitionTimingFunction: 'var(--v2-ease-out)' }}
              >
                <Plus size={16} strokeWidth={2.25} aria-hidden />
                {tr('Ajouter')}
              </button>
            )}
          </div>
        </div>

        <JoursMasquesV2 dates={joursMasques} />

        {vueBureau === 'jour' && (
          <>
            <BandeauSemaineBureauV2
              weekDays={weekDays}
              dayDate={dayDate}
              today={today}
              getUnavail={getUnavail}
              onChoisir={d => { if (isSameDay(d, dayDate)) setSelected(null); setDayDate(d) }}
              bandeauRef={bandeauRef}
              decalageBandeau={decalageBandeau}
            />

            {blocagesDuJour.map(u => (
              <BandeauConge
                key={u.id}
                conge={u}
                teamSize={teamSize}
                complet={isFullyUnavailable(u)}
                onSupprimer={() => setDelModal(u)}
              />
            ))}

            {/* Patron liste/fiche à côté, déjà livré par ClientsViewV2.tsx — repris tel quel
                plutôt que d'en inventer un autre (demande explicite de cette passe) : une
                colonne de 340px pour les créneaux de la journée, le reste pour la fiche du
                rendez-vous choisi, en permanence. */}
            <div className="flex gap-4" style={{ height: 'max(460px, calc(100vh - 300px))' }}>
              <div className="flex h-full w-[340px] shrink-0 flex-col overflow-hidden rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)]">
                <div className="flex-1 overflow-y-auto">
                  {jour.length === 0 && masqueesDuJour.length === 0 ? (
                    <div className="flex h-full flex-col items-center justify-center gap-3 px-5 text-center">
                      <CalendarX2 size={22} strokeWidth={1.8} className="text-[color:var(--v2-color-gris)]" aria-hidden />
                      <div>
                        <p className={`text-[14px] ${corpsFort}`}>{tr('Aucun rendez-vous ce jour')}</p>
                        <p className={`mt-1 text-[12.5px] ${corps} text-[color:var(--v2-color-gris)]`}>
                          {ro ? tr('Les rendez-vous qui vous sont attribués apparaissent ici.') : tr('Vos créneaux restent réservables sur votre page.')}
                        </p>
                      </div>
                      {!ro && (
                        <button
                          type="button"
                          onClick={() => openManualModal(dayDate)}
                          className={`flex h-10 items-center gap-1.5 rounded-[var(--v2-radius-pilule)] px-4 text-[13px] ${corpsFort} text-white transition-transform active:scale-[.97]`}
                          style={{ background: 'var(--v2-color-accent)', transitionDuration: 'var(--v2-duration-press)', transitionTimingFunction: 'var(--v2-ease-out)' }}
                        >
                          <Plus size={15} strokeWidth={2.25} aria-hidden />
                          {tr('Nouveau rendez-vous')}
                        </button>
                      )}
                    </div>
                  ) : (
                    <ul className="divide-y divide-[color:var(--v2-filet)]">
                      {jour.map(b => {
                        const cancelled = b.status === 'cancelled'
                        const indexActif = actifs.indexOf(b)
                        const suivant = !cancelled && indexActif >= 0 ? actifs[indexActif + 1] : undefined
                        const gapMin = suivant ? Math.round((new Date(suivant.scheduled_at).getTime() - finRendezVous(b).getTime()) / 60_000) : null
                        const trajet = suivant ? trajetEntre(b, suivant) : null
                        const villeTrou = villeDepuisAdresse(b.address)
                        return (
                          <li key={b.id}>
                            <LigneRdvBureauV2
                              booking={b}
                              conflit={enSurcapacite.has(b.id)}
                              estompe={cancelled}
                              selectionnee={selected?.id === b.id}
                              onOuvrir={() => openBooking(b)}
                            />
                            {!ro && gapMin !== null && gapMin >= SEUIL_LIBRE_MIN && suivant && (
                              <div className="flex items-center justify-between gap-2 border-t border-dashed border-[color:var(--v2-filet-fort)] px-3.5 py-2">
                                <span className={`text-[12px] ${corpsFort} text-[color:var(--v2-color-gris)]`}>{tr('{dureeLisible} de libre{v1}', { dureeLisible: dureeLisible(gapMin), v1: villeTrou ? ` à ${villeTrou}` : '' })}</span>
                                <button
                                  type="button"
                                  onClick={() => setCreneauPropose({ debut: finRendezVous(b), fin: new Date(suivant.scheduled_at), ville: villeTrou, origine: origineDuTrou(b, suivant) })}
                                  aria-label={tr('Proposer ce créneau libre de {dureeLisible} à un client', { dureeLisible: dureeLisible(gapMin) })}
                                  className={`text-[12px] ${corpsFort}`}
                                  style={{ color: 'var(--v2-color-accent)' }}
                                >
                                  {tr('Proposer')}
                                </button>
                              </div>
                            )}
                            {suivant && trajet && (
                              <div className={`flex items-center gap-1.5 border-t border-[color:var(--v2-filet)] px-3.5 py-1.5 text-[11.5px] ${corps} text-[color:var(--v2-color-gris)]`}>{trans(tr, '{e0}{e1} min de route · {e2} km', { e0: <IconeRoute />, e1: trajet.minutes, e2: km(trajet.km) })}</div>
                            )}
                          </li>
                        )
                      })}
                      {masqueesDuJour.map(m => (
                        <li key={m.id}><CarteJourVerrouilleeV2 reservation={m} offre={offreDeblocage} /></li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              <div className="h-full min-w-0 flex-1 overflow-hidden rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)]">
                {selected ? (
                  <FicheRdvBureauV2
                    booking={selected}
                    onRetourJour={() => setSelected(null)}
                    updating={updating}
                    editNotes={editNotes}
                    setEditNotes={setEditNotes}
                    notesSaving={notesSaving}
                    saveNotes={saveNotes}
                    rescheduling={rescheduling}
                    setRescheduling={setRescheduling}
                    startReschedule={startReschedule}
                    editDate={editDate}
                    setEditDate={setEditDate}
                    editTime={editTime}
                    setEditTime={setEditTime}
                    rescheduleSaving={rescheduleSaving}
                    rescheduleErr={rescheduleErr}
                    saveReschedule={saveReschedule}
                    updateStatus={updateStatus}
                    clotureDemandee={clotureDemandee}
                    setClotureDemandee={setClotureDemandee}
                    facturationPrete={facturationPrete}
                    factureEnCours={factureEnCours}
                    factureMsg={factureMsg}
                    emettreFactureManuelle={emettreFactureManuelle}
                    majPrix={majPrix}
                    majAcompte={majAcompte}
                    prestations={prestationsFiche}
                  />
                ) : jour.length > 0 ? (
                  // Aucune fiche ouverte : la journée en grille horaire (rendez-vous simultanés côte à côte).
                  <GrilleSemaineV2
                    unJour
                    conflits={enSurcapacite}
                    weekDays={[dayDate]}
                    byDate={byDate}
                    getUnavail={getUnavail}
                    isFullyUnavailable={isFullyUnavailable}
                    unavails={unavails}
                    dayDate={dayDate}
                    today={today}
                    trajetEntre={trajetEntre}
                    onOuvrirJour={() => {}}
                    onOuvrirRdv={(b, d) => { setDayDate(d); openBooking(b) }}
                    onDeplacer={ro ? undefined : deplacerRendezVous}
                  />
                ) : (
                  <div className="flex h-full flex-col items-center justify-center gap-2.5 px-6 text-center">
                    <Users2 size={22} strokeWidth={1.8} className="text-[color:var(--v2-color-gris)]" aria-hidden />
                    <p className={`text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>
                      {jour.length === 0 ? (ro ? tr('Choisissez un autre jour.') : tr('Créez un rendez-vous, ou choisissez un autre jour.')) : tr('Sélectionnez un rendez-vous pour voir sa fiche.')}
                    </p>
                  </div>
                )}
              </div>
            </div>

            {actifs.length > 0 && (
              <div className="flex items-center justify-between border-t border-[color:var(--v2-filet)] pt-3.5">
                <span className={`text-[13.5px] ${corps} text-[color:var(--v2-color-gris)] tabular-nums`}>
                  {actifs.length} rendez-vous{totalRoute !== null ? tr(' · {totalRoute} min de route', { totalRoute }) : ''}
                </span>
                {!ro && <span className={`text-[14px] ${corpsFort} tabular-nums`}>{totalPrix} €</span>}
              </div>
            )}

            {!ro && <CongesAVenir
              conges={congesAVenir}
              teamSize={teamSize}
              estComplet={isFullyUnavailable}
              onOuvrir={setDelModal}
            />}

            {!ro && <button
              type="button"
              onClick={() => setFeuilleGoogle(true)}
              aria-haspopup="dialog"
              className="flex min-h-14 w-full items-center gap-3 rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)] px-4 py-2.5 text-left"
            >
              <span className="min-w-0 flex-1">
                <span className={`block text-[15px] ${corpsFort}`}>{tr('Google Agenda')}</span>
                <span className="mt-0.5 flex items-center gap-2">
                  <span
                    className="h-[7px] w-[7px] shrink-0 rounded-full"
                    style={{ background: googleAgendaConnecte ? 'var(--v2-color-vert)' : 'var(--v2-color-ambre)' }}
                    aria-hidden
                  />
                  <span className={`text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>
                    {googleAgendaConnecte ? tr('Connecté · vos rendez-vous s’y ajoutent') : tr('Pas connecté')}
                  </span>
                </span>
              </span>
              <ChevronRight size={18} strokeWidth={2} className="shrink-0 text-[color:var(--v2-color-gris)]" aria-hidden />
            </button>}
          </>
        )}

        {vueBureau === 'semaine' && (
          <GrilleSemaineV2
            conflits={enSurcapacite}
            weekDays={semaineBureau}
            byDate={byDate}
            getUnavail={getUnavail}
            isFullyUnavailable={isFullyUnavailable}
            unavails={unavails}
            dayDate={dayDate}
            today={today}
            trajetEntre={trajetEntre}
            onOuvrirJour={d => { setDayDate(d); setVueBureau('jour') }}
            onOuvrirRdv={(b, d) => { setDayDate(d); setVueBureau('jour'); openBooking(b) }}
            onDeplacer={ro ? undefined : deplacerRendezVous}
          />
        )}

        {vueBureau === 'mois' && (
          <MoisBureauV2
            dayDate={dayDate}
            today={today}
            byDate={byDate}
            getUnavail={getUnavail}
            isFullyUnavailable={isFullyUnavailable}
            jour={jour}
            actifs={actifs}
            totalPrix={totalPrix}
            totalRoute={totalRoute}
            onChoisirJour={setDayDate}
            onChangerMois={delta => setDayDate(d => new Date(d.getFullYear(), d.getMonth() + delta, 1))}
            onOuvrirRdv={b => { setVueBureau('jour'); openBooking(b) }}
          />
        )}
      </div>

      <LegendeLaveursV2 className="px-1 pb-4" />

      {feuilleGoogle && !ro && (
        <FeuilleGoogleAgendaV2
          connecte={googleAgendaConnecte}
          issue={issueGoogle}
          onClose={() => {
            setFeuilleGoogle(false)
            if (issueGoogle) window.history.replaceState(null, '', '/dashboard/calendrier')
          }}
        />
      )}

      {menuAjout && (
        <Feuille titre={tr('Ajouter')} onClose={() => setMenuAjout(false)}>
          <ul>
            <li>
              <button
                type="button"
                onClick={() => { setMenuAjout(false); openManualModal(dayDate) }}
                className="flex min-h-14 w-full flex-col items-start justify-center py-2.5 text-left"
              >
                <span className={`text-[16px] ${nom}`}>{tr('Nouveau rendez-vous')}</span>
                <span className={`text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>{tr('Un client qui a appelé ou écrit')}</span>
              </button>
            </li>
            <li className="border-t border-[color:var(--v2-filet)]">
              <button
                type="button"
                onClick={() => { setMenuAjout(false); openAddModal(dayDate) }}
                className="flex min-h-14 w-full flex-col items-start justify-center py-2.5 text-left"
              >
                <span className={`text-[16px] ${nom}`}>{tr('Bloquer une période')}</span>
                <span className={`text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>{tr('Congés, formation, jour férié')}</span>
              </button>
            </li>
          </ul>
        </Feuille>
      )}

      {manualModal && (
        <RendezVousManuelV2
          form={manualModal}
          setForm={setManualModal}
          centreAuto={centreAuto}
          services={services}
          serviceTypes={serviceTypes}
          updateManual={updateManual}
          saving={manualSaving}
          err={manualErr}
          feasibilityWarn={feasibilityWarn}
          onAnnulerAvertissement={() => { setFeasibilityWarn(null); setOverrideFeasibility(false) }}
          onConfirmerQuandMeme={() => { setOverrideFeasibility(true); submitManualBooking(true) }}
          onSubmit={() => submitManualBooking()}
          onClose={() => setManualModal(null)}
        />
      )}

      {addModal && (
        <FeuilleAjoutConge
          form={addModal}
          setForm={setAddModal}
          teamSize={teamSize}
          saving={uSaving}
          erreur={uErreur}
          avis={avisRendezVousTouches(rendezVousTouches(addModal, bookings), addModal.journee)}
          onSave={saveUnavail}
          onClose={() => setAddModal(null)}
        />
      )}

      {delModal && (
        <FeuilleSuppressionConge
          conge={delModal}
          teamSize={teamSize}
          complet={isFullyUnavailable(delModal)}
          saving={uSaving}
          onDelete={deleteUnavail}
          onClose={() => setDelModal(null)}
        />
      )}

      {creneauPropose && (
        <ProposerCreneauV2
          bookings={bookings}
          debut={creneauPropose.debut}
          fin={creneauPropose.fin}
          ville={creneauPropose.ville}
          origine={creneauPropose.origine}
          onClose={() => setCreneauPropose(null)}
        />
      )}
      </>
    )
  }

  return (
    <>
    <div
      inert={vue === 'mois'}
      className={`${arrivee ? 'wb-agenda-arrivee ' : ''}max-w-3xl mx-auto space-y-5 -mx-3 sm:-mx-4 -mt-6 px-3 sm:px-4 pt-6 pb-6 bg-[color:var(--v2-color-fond)] text-[color:var(--v2-color-encre)] ${police}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          {/* Le titre du mois ouvre la vue du mois : ce qu'on lit est aussi ce
              qu'on touche (comme « ‹ Septembre » sur iPhone). Le bouton grille
              à droite est l'entrée visible ; celle-ci est le raccourci pour qui
              touche le mot. `-my-2 py-2` : cible de 44 px sans agrandir la
              ligne. */}
          <h1 className={`text-[21px] ${titre} capitalize`}>
            <button type="button" onClick={() => setVue('mois')} aria-label={tr('{v0} : ouvrir la vue du mois', { v0: MOIS[dayDate.getMonth()] })} className="-my-2 block py-2 text-left">
              {MOIS[dayDate.getMonth()]}
            </button>
          </h1>
          <p className={`text-[13px] ${corps} text-[color:var(--v2-color-gris)] mt-1 capitalize`}>{sousTitre}</p>
          {!ro && <FiltreLaveurV2 valeur={laveurFiltre} onChange={setLaveurFiltre} membres={laveurs?.membres} />}
        </div>
        <div className="-mt-1 flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setVue('mois')}
            aria-label={tr('Voir le mois')}
            aria-haspopup="dialog"
            className="flex h-11 w-11 items-center justify-center rounded-full border border-[color:var(--v2-filet-fort)] bg-[color:var(--v2-color-surface)] text-[color:var(--v2-color-encre)] transition-transform active:scale-[.97]"
            style={{ transitionDuration: 'var(--v2-duration-press)', transitionTimingFunction: 'var(--v2-ease-out)' }}
          >
            <IconeMois />
          </button>
          {!ro && (
            <button
              type="button"
              onClick={() => setMenuAjout(true)}
              aria-label={tr('Ajouter un rendez-vous ou bloquer une période')}
              aria-haspopup="dialog"
              className="flex h-11 w-11 items-center justify-center rounded-full text-white transition-transform active:scale-[.97]"
              style={{ background: 'var(--v2-color-accent)', transitionDuration: 'var(--v2-duration-press)', transitionTimingFunction: 'var(--v2-ease-out)' }}
            >
              <Plus size={22} strokeWidth={2.25} />
            </button>
          )}
        </div>
      </div>

      <JoursMasquesV2 dates={joursMasques} />

      {/* Les sept jours tiennent TOUJOURS dans la largeur : à taille fixe (44 px), seuls six
          rentraient sur un téléphone et le septième était coupé. Ils se partagent la place,
          sans dépasser 44 px sur les écrans plus larges ; le bandeau mord un peu sur la marge
          de la page (`-mx-2`) pour leur en laisser davantage. */}
      <div data-bandeau-semaine className="-mx-2 flex items-center gap-0.5">
        <button
          type="button"
          onClick={() => allerSemaine(-1)}
          aria-label={tr('Semaine précédente')}
          className="shrink-0 flex h-11 w-7 items-center justify-center text-[color:var(--v2-color-gris)] hover:text-[color:var(--v2-color-encre)]"
        >
          <ChevronLeft size={18} strokeWidth={2} />
        </button>
        <div ref={bandeauRef} className="flex min-w-0 flex-1 justify-between gap-0.5 overflow-hidden">
          {weekDays.map((d, i) => {
            const actif = d.getFullYear() === dayDate.getFullYear() && d.getMonth() === dayDate.getMonth() && d.getDate() === dayDate.getDate()
            const estJourReel = d.getFullYear() === today.getFullYear() && d.getMonth() === today.getMonth() && d.getDate() === today.getDate()
            const enConge = journeeBloquee(getUnavail(d))
            return (
              <button
                key={dayKey(d)}
                type="button"
                onClick={() => { decalageBandeau.current = i - 3; setDayDate(d) }}
                aria-current={actif ? 'date' : undefined}
                aria-label={d.toLocaleDateString(loc, { weekday: 'long', day: 'numeric', month: 'long' }) + (enConge ? ', indisponible' : '')}
                className={`relative flex h-14 min-w-0 max-w-11 flex-1 flex-col items-center justify-center gap-0.5 rounded-[var(--v2-radius-bouton)] ${
                  actif ? 'bg-[color:var(--v2-color-encre)] text-[color:var(--v2-color-surface)]' : 'text-[color:var(--v2-color-encre)]'
                }`}
              >
                <span className={`text-[11px] ${corps} opacity-70`}>{JOURS_INITIALE[(d.getDay() + 6) % 7]}</span>
                <span className={`text-[16px] ${corpsFort} tabular-nums ${!actif && estJourReel ? 'text-[color:var(--v2-color-accent)]' : ''}`}>
                  {d.getDate()}
                </span>
                {enConge && (
                  <span
                    aria-hidden
                    className="absolute bottom-[3px] h-[5px] w-[5px] rounded-full"
                    style={{ background: actif ? 'var(--v2-color-surface)' : 'var(--v2-color-ambre)' }}
                  />
                )}
              </button>
            )
          })}
        </div>
        <button
          type="button"
          onClick={() => allerSemaine(1)}
          aria-label={tr('Semaine suivante')}
          className="shrink-0 flex h-11 w-7 items-center justify-center text-[color:var(--v2-color-gris)] hover:text-[color:var(--v2-color-encre)]"
        >
          <ChevronRight size={18} strokeWidth={2} />
        </button>
      </div>

      {!estAujourdhui && (
        <button
          type="button"
          onClick={() => setDayDate(new Date(today.getFullYear(), today.getMonth(), today.getDate()))}
          className={`text-[13px] ${corpsFort} text-[color:var(--v2-color-accent)]`}
        >
          {tr('Revenir à aujourd’hui')}
        </button>
      )}

      {blocagesDuJour.map(u => (
        <BandeauConge
          key={u.id}
          conge={u}
          teamSize={teamSize}
          complet={isFullyUnavailable(u)}
          onSupprimer={() => setDelModal(u)}
        />
      ))}

      {jour.length > 0 && (
        <div role="radiogroup" aria-label={tr('Affichage de la journée')} className="flex gap-2">
          {(['liste', 'grille'] as const).map(v => (
            <button
              key={v}
              type="button"
              role="radio"
              aria-checked={vueJourTel === v}
              onClick={() => choisirVueJourTel(v)}
              className={puce(vueJourTel === v)}
            >
              {v === 'liste' ? tr('Liste') : tr('Grille des heures')}
            </button>
          ))}
        </div>
      )}

      {jour.length === 0 && masqueesDuJour.length === 0 ? (
        <p className={`text-[13.5px] ${corps} text-[color:var(--v2-color-gris)] text-center py-10`}>
          {tr('Aucun rendez-vous ce jour.')}
        </p>
      ) : vueJourTel === 'grille' && jour.length > 0 ? (
        <>
          {!ro && (
            <p className={`text-[12.5px] ${corps} text-[color:var(--v2-color-gris)]`}>
              {tr('Maintenez un rendez-vous, puis faites-le glisser vers le haut ou le bas pour changer son heure.')}
            </p>
          )}
          <div className="overflow-hidden rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)]">
            <GrilleSemaineV2
              unJour
              conflits={enSurcapacite}
              weekDays={[dayDate]}
              byDate={byDate}
              getUnavail={getUnavail}
              isFullyUnavailable={isFullyUnavailable}
              unavails={unavails}
              dayDate={dayDate}
              today={today}
              trajetEntre={trajetEntre}
              onOuvrirJour={() => {}}
              onOuvrirRdv={(b, d) => { setDayDate(d); openBooking(b) }}
              onDeplacer={ro ? undefined : deplacerRendezVous}
            />
          </div>
          {masqueesDuJour.map(m => (
            <CarteJourVerrouilleeV2 key={m.id} reservation={m} offre={offreDeblocage} />
          ))}
        </>
      ) : (
        <div className="flex flex-col">
          {jour.map(b => {
            const cancelled = b.status === 'cancelled'
            const indexActif = actifs.indexOf(b)
            const suivant = !cancelled && indexActif >= 0 ? actifs[indexActif + 1] : undefined
            const gapMin = suivant ? Math.round((new Date(suivant.scheduled_at).getTime() - finRendezVous(b).getTime()) / 60_000) : null
            const trajet = suivant ? trajetEntre(b, suivant) : null
            // Ville du rendez-vous qui PRÉCÈDE le trou (celui-ci, `b`) — c'est
            // là que le laveur se trouve pendant ce temps libre, pas la ville
            // du rendez-vous suivant. `null` sans invention si l'adresse ne la
            // donne pas sans ambiguïté (voir `villeDepuisAdresse`).
            const villeTrou = villeDepuisAdresse(b.address)
            return (
              <div key={b.id}>
                <RendezVousCarte booking={b} onOuvrir={() => openBooking(b)} estompe={cancelled} conflit={enSurcapacite.has(b.id)} />
                {!ro && gapMin !== null && gapMin >= SEUIL_LIBRE_MIN && suivant && (
                  <div className="flex items-center gap-3 py-1.5">
                    <span className={`w-10 shrink-0 text-right text-[12px] ${corps} text-[color:var(--v2-color-gris)] tabular-nums`}>
                      {formatHeure(finRendezVous(b), fuseau)}
                    </span>
                    <span className="flex flex-1 items-center justify-between gap-2 rounded-[var(--v2-radius-carte)] border border-dashed border-[color:var(--v2-filet-fort)] px-3.5 py-2.5">
                      <span className={`text-[13px] ${corpsFort} text-[color:var(--v2-color-gris)]`}>{tr('{dureeLisible} de libre{v1}', { dureeLisible: dureeLisible(gapMin), v1: villeTrou ? ` à ${villeTrou}` : '' })}</span>
                      <button
                        type="button"
                        onClick={() => setCreneauPropose({ debut: finRendezVous(b), fin: new Date(suivant.scheduled_at), ville: villeTrou, origine: origineDuTrou(b, suivant) })}
                        aria-label={tr('Proposer ce créneau libre de {dureeLisible} à un client', { dureeLisible: dureeLisible(gapMin) })}
                        className={`-my-2.5 -mr-1.5 flex h-11 shrink-0 items-center px-2.5 text-[13px] ${corpsFort}`}
                        style={{ color: 'var(--v2-color-accent)' }}
                      >
                        {tr('Proposer')}
                      </button>
                    </span>
                  </div>
                )}
                {suivant && (
                  <div className="flex items-center gap-3 py-1">
                    <span className="w-10 shrink-0" />
                    <span
                      aria-hidden
                      className="h-[18px] w-px"
                      style={{
                        background: 'repeating-linear-gradient(to bottom, var(--v2-filet-fort) 0 4px, transparent 4px 8px)',
                        marginLeft: 20,
                      }}
                    />
                    {trajet && (
                      <span className={`flex items-center gap-1.5 text-[12px] ${corps} text-[color:var(--v2-color-gris)]`}>{trans(tr, '{e0}{e1} min de route · {e2} km', { e0: <IconeRoute />, e1: trajet.minutes, e2: km(trajet.km) })}</span>
                    )}
                  </div>
                )}
              </div>
            )
          })}
          {masqueesDuJour.map(m => (
            <CarteJourVerrouilleeV2 key={m.id} reservation={m} offre={offreDeblocage} />
          ))}
        </div>
      )}

      {actifs.length > 0 && (
        <div className="flex items-center justify-between border-t border-[color:var(--v2-filet)] pt-3.5">
          <span className={`text-[13.5px] ${corps} text-[color:var(--v2-color-gris)] tabular-nums`}>
            {actifs.length} rendez-vous{totalRoute !== null ? tr(' · {totalRoute} min de route', { totalRoute }) : ''}
          </span>
          {!ro && <span className={`text-[14px] ${corpsFort} tabular-nums`}>{totalPrix} €</span>}
        </div>
      )}

      <LegendeLaveursV2 className="px-1" />

      {!ro && <CongesAVenir
        conges={congesAVenir}
        teamSize={teamSize}
        estComplet={isFullyUnavailable}
        onOuvrir={setDelModal}
      />}

      {!ro && <button
        type="button"
        onClick={() => setFeuilleGoogle(true)}
        aria-haspopup="dialog"
        className="flex min-h-14 w-full items-center gap-3 rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)] px-4 py-2.5 text-left"
      >
        <span className="min-w-0 flex-1">
          <span className={`block text-[15px] ${corpsFort}`}>{tr('Google Agenda')}</span>
          <span className="mt-0.5 flex items-center gap-2">
            <span
              className="h-[7px] w-[7px] shrink-0 rounded-full"
              style={{ background: googleAgendaConnecte ? 'var(--v2-color-vert)' : 'var(--v2-color-ambre)' }}
              aria-hidden
            />
            <span className={`text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>
              {googleAgendaConnecte ? tr('Connecté · vos rendez-vous s’y ajoutent') : tr('Pas connecté')}
            </span>
          </span>
        </span>
        <ChevronRight size={18} strokeWidth={2} className="shrink-0 text-[color:var(--v2-color-gris)]" aria-hidden />
      </button>}

      {feuilleGoogle && !ro && (
        <FeuilleGoogleAgendaV2
          connecte={googleAgendaConnecte}
          issue={issueGoogle}
          onClose={() => {
            setFeuilleGoogle(false)
            if (issueGoogle) window.history.replaceState(null, '', '/dashboard/calendrier')
          }}
        />
      )}

      {menuAjout && (
        <Feuille titre={tr('Ajouter')} onClose={() => setMenuAjout(false)}>
          <ul>
            <li>
              <button
                type="button"
                onClick={() => { setMenuAjout(false); openManualModal(dayDate) }}
                className="flex min-h-14 w-full flex-col items-start justify-center py-2.5 text-left"
              >
                <span className={`text-[16px] ${nom}`}>{tr('Nouveau rendez-vous')}</span>
                <span className={`text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>{tr('Un client qui a appelé ou écrit')}</span>
              </button>
            </li>
            <li className="border-t border-[color:var(--v2-filet)]">
              <button
                type="button"
                onClick={() => { setMenuAjout(false); openAddModal(dayDate) }}
                className="flex min-h-14 w-full flex-col items-start justify-center py-2.5 text-left"
              >
                <span className={`text-[16px] ${nom}`}>{tr('Bloquer une période')}</span>
                <span className={`text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>{tr('Congés, formation, jour férié')}</span>
              </button>
            </li>
          </ul>
        </Feuille>
      )}

      {manualModal && (
        <RendezVousManuelV2
          form={manualModal}
          setForm={setManualModal}
          centreAuto={centreAuto}
          services={services}
          serviceTypes={serviceTypes}
          updateManual={updateManual}
          saving={manualSaving}
          err={manualErr}
          feasibilityWarn={feasibilityWarn}
          onAnnulerAvertissement={() => { setFeasibilityWarn(null); setOverrideFeasibility(false) }}
          onConfirmerQuandMeme={() => { setOverrideFeasibility(true); submitManualBooking(true) }}
          onSubmit={() => submitManualBooking()}
          onClose={() => setManualModal(null)}
        />
      )}

      {addModal && (
        <FeuilleAjoutConge
          form={addModal}
          setForm={setAddModal}
          teamSize={teamSize}
          saving={uSaving}
          erreur={uErreur}
          avis={avisRendezVousTouches(rendezVousTouches(addModal, bookings), addModal.journee)}
          onSave={saveUnavail}
          onClose={() => setAddModal(null)}
        />
      )}

      {delModal && (
        <FeuilleSuppressionConge
          conge={delModal}
          teamSize={teamSize}
          complet={isFullyUnavailable(delModal)}
          saving={uSaving}
          onDelete={deleteUnavail}
          onClose={() => setDelModal(null)}
        />
      )}

      {creneauPropose && (
        <ProposerCreneauV2
          bookings={bookings}
          debut={creneauPropose.debut}
          fin={creneauPropose.fin}
          ville={creneauPropose.ville}
          origine={creneauPropose.origine}
          onClose={() => setCreneauPropose(null)}
        />
      )}

      {selected && (
        <DetailRendezVous
          booking={selected}
          onClose={() => setSelected(null)}
          updating={updating}
          editNotes={editNotes}
          setEditNotes={setEditNotes}
          notesSaving={notesSaving}
          saveNotes={saveNotes}
          rescheduling={rescheduling}
          setRescheduling={setRescheduling}
          startReschedule={startReschedule}
          editDate={editDate}
          setEditDate={setEditDate}
          editTime={editTime}
          setEditTime={setEditTime}
          rescheduleSaving={rescheduleSaving}
          rescheduleErr={rescheduleErr}
          saveReschedule={saveReschedule}
          updateStatus={updateStatus}
          clotureDemandee={clotureDemandee}
          setClotureDemandee={setClotureDemandee}
          facturationPrete={facturationPrete}
          factureEnCours={factureEnCours}
          factureMsg={factureMsg}
          emettreFactureManuelle={emettreFactureManuelle}
          majPrix={majPrix}
          majAcompte={majAcompte}
          prestations={prestationsFiche}
        />
      )}
    </div>

    {vue === 'mois' && (
      <MoisV2
        jourAffiche={dayDate}
        aujourdhui={today}
        byDate={byDate}
        getUnavail={getUnavail}
        getBandeauCentre={() => {
          const b = document.querySelector('[data-bandeau-semaine]')?.getBoundingClientRect()
          return b ? b.top + b.height / 2 : null
        }}
        onFermer={() => { setVue('semaine'); setArrivee(false) }}
        onChoisir={d => {
          setArrivee(true)
          // La vue du mois se ferme d'elle-même une fois son zoom terminé (`onFermer`) :
          // ici on cale seulement le jour, que le zoom laisse apparaître dessous.
          setDayDate(new Date(d.getFullYear(), d.getMonth(), d.getDate()))
          // L'agenda a pu être défilé vers le bas (liste, congés à venir)
          // avant l'ouverture du mois : on le ramène en haut pour que le jour
          // choisi et son bandeau soient ce qu'on voit.
          window.scrollTo({ top: 0 })
        }}
      />
    )}
    </>
  )
}

function RendezVousCarte({ booking: b, onOuvrir, estompe, conflit = false }: { booking: Booking; onOuvrir: () => void; estompe: boolean; conflit?: boolean }) {
  const fuseau = useFuseau()
  const tr = useT()
  const ro = useContext(LectureSeuleCtx)
  const statut = STATUT[statutAffiche(b)]
  const ville = b.lieu === 'centre' ? 'Centre auto' : villeDepuisAdresse(b.address)
  return (
    <div className="flex items-start gap-3">
      <div className="w-10 shrink-0 flex flex-col items-end pt-3 gap-0.5">
        <span className={`text-[14px] ${corpsFort} tabular-nums`}>{formatHeure(new Date(b.scheduled_at), fuseau)}</span>
        <span className={`text-[11px] ${corps} text-[color:var(--v2-color-gris)] tabular-nums`}>{formatHeure(finRendezVous(b), fuseau)}</span>
      </div>
      <span
        aria-hidden
        className="w-[3px] self-stretch my-1.5 rounded-full"
        style={{ background: statut.couleur }}
      />
      <button
        type="button"
        onClick={onOuvrir}
        aria-label={tr('Voir le rendez-vous de {client_name}', { client_name: b.client_name })}
        className={`flex-1 min-w-0 rounded-[var(--v2-radius-carte)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)] px-3.5 py-3 text-left flex flex-col gap-1 ${estompe ? 'opacity-50' : ''}`}
      >
        <span className="flex items-center justify-between gap-2">
          <span className={`text-[15px] ${nom} truncate`}>{b.client_name}</span>
          {!ro && <span className={`shrink-0 text-[14.5px] ${corpsFort} tabular-nums`}>{prixAffiche(b)}</span>}
        </span>
        <span className={`text-[13px] ${corps} text-[color:var(--v2-color-gris)] truncate`}>{lignePrestation(b)}</span>
        <PuceLaveur rdv={b} />
        {conflit && <RepereChevauchement />}
        <span className="flex items-center justify-between gap-2 pt-0.5">
          {/* La ville ne s'affiche que si l'adresse la donne sans ambiguïté
              (voir `villeDepuisAdresse`) : sinon, rien plutôt qu'un lieu faux. */}
          {ville
            ? (
              <span className={`flex min-w-0 items-center gap-1.5 text-[12.5px] ${corps} text-[color:var(--v2-color-gris)]`}>
                <IconeLieu />
                <span className="truncate">{ville}</span>
              </span>
            )
            : <span />}
          <span className="flex shrink-0 items-center gap-1.5">
            <span className="h-[7px] w-[7px] shrink-0 rounded-full" style={{ background: statut.couleur }} aria-hidden />
            <span className={`text-[12.5px] ${corpsFort}`} style={{ color: statut.couleur }}>{tr(statut.label)}</span>
          </span>
        </span>
      </button>
    </div>
  )
}

// Fiche de rendez-vous ACTIONNABLE — statut, reprogrammation, note, facture
// (sous-lot 2 de la passe 7 ; sous-lot 1 l'avait laissée en lecture seule).
// Même mécanique d'accessibilité que ClientProfileModalV2.tsx (feuille qui
// monte du bas, Échap, piège de focus, retour du focus, masque le bouton
// WhatsApp flottant).
const SELECTEUR_FOCUSABLE = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'

/** Annuler un rendez-vous est définitif (l'API refuse de revenir en arrière) : on le demande
 *  avant, un toucher de travers sur le terrain ne doit pas le faire perdre. */
function ConfirmerAnnulationRdv({ nom, enCours, onConfirmer, onClose }: { nom: string; enCours: boolean; onConfirmer: () => void; onClose: () => void }) {
  const tr = useT()
  return (
    <ConfirmationSuppression
      titre={tr('Annuler ce rendez-vous ?')}
      texte={tr('Le rendez-vous de {client_name} sera annulé définitivement.', { client_name: nom })}
      remarque={tr('Votre client n’est pas prévenu automatiquement.')}
      enCours={enCours}
      erreur={null}
      libelleRetour={tr('Non, le garder')}
      libelleAction={tr('Oui, annuler')}
      libelleEnCours={tr('Annulation…')}
      onConfirmer={onConfirmer}
      onClose={onClose}
    />
  )
}

function DetailRendezVous({
  booking: b,
  onClose,
  updating,
  editNotes, setEditNotes, notesSaving, saveNotes,
  rescheduling, setRescheduling, startReschedule,
  editDate, setEditDate, editTime, setEditTime, rescheduleSaving, rescheduleErr, saveReschedule,
  updateStatus,
  clotureDemandee, setClotureDemandee,
  facturationPrete,
  factureEnCours, factureMsg, emettreFactureManuelle,
  majPrix,
  majAcompte,
  prestations,
}: {
  booking: Booking
  onClose: () => void
  updating: boolean
  editNotes: string
  setEditNotes: (v: string) => void
  notesSaving: boolean
  saveNotes: () => void
  rescheduling: boolean
  setRescheduling: (v: boolean) => void
  startReschedule: (b: Booking) => void
  editDate: string
  setEditDate: (v: string) => void
  editTime: string
  setEditTime: (v: string) => void
  rescheduleSaving: boolean
  rescheduleErr: string | null
  saveReschedule: () => void
  updateStatus: (id: string, status: string, closedLate?: boolean, montantEncaisse?: number) => void
  clotureDemandee: boolean
  setClotureDemandee: (v: boolean) => void
  facturationPrete: boolean
  factureEnCours: boolean
  factureMsg: { id: string; texte: string; completer: boolean } | null
  emettreFactureManuelle: (id: string) => void
  majPrix: (id: string, champs: { booked_price: number; remise_laveur: number }) => void
  majAcompte: (id: string, champs: { status: 'pending' | 'cancelled' | 'confirmed' | 'done'; acompte_echeance: string | null }) => void
  prestations: PrestationsFiche | null
}) {
  const fuseau = useFuseau()
  const loc = useLocale()
  const tr = useT()
  const ro = useContext(LectureSeuleCtx)
  const [visible, setVisible] = useState(false)
  // Même choix d'application (Plans, Waze, Google Maps) que le héros d'Aujourd'hui et la fiche
  // bureau — il manquait ici, sur téléphone, où l'itinéraire sert le plus (audit du 2026-10-10).
  const [choixItineraire, setChoixItineraire] = useState(false)
  const [annulation, setAnnulation] = useState(false)
  const adresse = b.address?.trim()
  const closeRef = useRef<HTMLButtonElement>(null)
  const feuilleRef = useRef<HTMLDivElement>(null)
  useBloquerDefilement()
  const glisser = useGlisserPourFermer(onClose)
  const focusPrecedent = useRef<HTMLElement | null>(null)
  const statut = STATUT[statutAffiche(b)]

  useEffect(() => {
    const id = requestAnimationFrame(() => setVisible(true))
    return () => cancelAnimationFrame(id)
  }, [])

  useEffect(() => {
    focusPrecedent.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    return () => { if (focusPrecedent.current?.isConnected) focusPrecedent.current.focus() }
  }, [])

  useEffect(() => { closeRef.current?.focus() }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // La confirmation d'annulation, posée par-dessus, gère elle-même le clavier.
      if (annulation) return
      if (e.key === 'Escape') { onClose(); return }
      if (e.key !== 'Tab' || !feuilleRef.current) return
      const items = feuilleRef.current.querySelectorAll<HTMLElement>(SELECTEUR_FOCUSABLE)
      if (items.length === 0) return
      const premier = items[0]
      const dernier = items[items.length - 1]
      if (e.shiftKey && document.activeElement === premier) { e.preventDefault(); dernier.focus() }
      else if (!e.shiftKey && document.activeElement === dernier) { e.preventDefault(); premier.focus() }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose, annulation])

  const prix = montant(b)
  const remise = b.is_smart_slot && Number(b.smart_discount) > 0
  // Mêmes conditions que CalendrierDashboardV1.tsx : un rendez-vous
  // annulé ou déjà terminé ne se reprogramme plus et ne change plus de
  // statut. Jamais pour un employé : il consulte, le manager modifie.
  const modifiable = !ro && b.status !== 'cancelled' && b.status !== 'done'
  // Fini ou annulé : on n'a plus de route à faire, l'itinéraire s'efface au profit de la facture.
  const fini = b.status === 'cancelled' || b.status === 'done'

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label={tr('Rendez-vous de {client_name}', { client_name: b.client_name })}>
      <button
        aria-hidden
        tabIndex={-1}
        onClick={onClose}
        className={`absolute inset-0 touch-none bg-[color:var(--v2-color-encre)]/40 backdrop-blur-[2px] transition-opacity motion-reduce:transition-none ${visible ? 'opacity-100' : 'opacity-0'}`}
        style={{ transitionDuration: 'var(--v2-duration-sheet)', transitionTimingFunction: 'var(--v2-ease-sheet)' }}
      />
      <div
        ref={feuilleRef}
        className={`relative flex w-full max-h-[88dvh] flex-col overflow-hidden bg-[color:var(--v2-color-surface)] text-[color:var(--v2-color-encre)] ${police} rounded-t-[var(--v2-radius-feuille)] transition-transform motion-reduce:transition-none sm:max-w-md sm:rounded-[var(--v2-radius-surface)] sm:transition-[transform,opacity] ${
          visible ? 'translate-y-0 sm:scale-100 sm:opacity-100' : 'translate-y-full sm:translate-y-0 sm:scale-95 sm:opacity-0'
        }`}
        style={{ transitionDuration: 'var(--v2-duration-sheet)', transitionTimingFunction: 'var(--v2-ease-sheet)', ...glisser.styleFeuille }}
      >
        {/* Bande du haut (poignée + titre) : zone de tirage pour fermer la feuille. */}
        <div className="shrink-0" {...glisser.poignee}>
<div className="flex justify-center pt-2.5 pb-3 sm:hidden" aria-hidden>
          <span className="h-1 w-9 rounded-full bg-[color:var(--v2-filet-fort)]" />
        </div>

        <div className="flex items-start gap-3 px-5 pt-1 sm:pt-5">
          <div className="min-w-0 flex-1">
            <span className="flex items-center gap-1.5 mb-1.5">
              <span className="h-[7px] w-[7px] shrink-0 rounded-full" style={{ background: statut.couleur }} aria-hidden />
              <span className={`text-[12.5px] ${corpsFort}`} style={{ color: statut.couleur }}>{tr(statut.label)}</span>
            </span>
            <h2 className={`truncate text-[22px] ${titre}`}>{b.client_name}</h2>

            {rescheduling ? (
              <div className="mt-2 space-y-2">
                <div className="flex gap-2">
                  <input
                    type="date"
                    value={editDate}
                    onChange={e => setEditDate(e.target.value)}
                    aria-label={tr('Date du rendez-vous')}
                    className={`flex-1 h-11 px-3 rounded-[var(--v2-radius-bouton)] border border-[color:var(--v2-filet-fort)] bg-[color:var(--v2-color-surface)] text-[16px] ${corps} text-[color:var(--v2-color-encre)] focus:outline-none focus:ring-2 focus:ring-[color:var(--v2-color-accent)]/40`}
                  />
                  <input
                    type="time"
                    value={editTime}
                    onChange={e => setEditTime(e.target.value)}
                    aria-label={tr('Heure du rendez-vous')}
                    className={`w-28 h-11 px-3 rounded-[var(--v2-radius-bouton)] border border-[color:var(--v2-filet-fort)] bg-[color:var(--v2-color-surface)] text-[16px] ${corps} text-[color:var(--v2-color-encre)] focus:outline-none focus:ring-2 focus:ring-[color:var(--v2-color-accent)]/40`}
                  />
                </div>
                {rescheduleErr && (
                  <p className={`text-[12.5px] ${corps}`} style={{ color: 'var(--v2-color-rouge)' }}>{rescheduleErr}</p>
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={saveReschedule}
                    disabled={rescheduleSaving}
                    className={`flex-1 h-10 rounded-[var(--v2-radius-bouton)] text-[13.5px] ${corpsFort} text-white disabled:opacity-50 transition-transform active:scale-[.97]`}
                    style={{ background: 'var(--v2-color-accent)', transitionDuration: 'var(--v2-duration-press)', transitionTimingFunction: 'var(--v2-ease-out)' }}
                  >
                    {rescheduleSaving ? tr('Enregistrement…') : tr('Enregistrer')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setRescheduling(false)}
                    className={`px-4 h-10 rounded-[var(--v2-radius-bouton)] border border-[color:var(--v2-filet-fort)] text-[13.5px] ${corpsFort} text-[color:var(--v2-color-gris)]`}
                  >
                    {tr('Annuler')}
                  </button>
                </div>
              </div>
            ) : (
              <p className={`mt-1 flex items-center justify-between gap-2 text-[13.5px] ${corps} text-[color:var(--v2-color-gris)]`}>
                <span>
                  {new Date(b.scheduled_at).toLocaleDateString(loc, { weekday: 'long', day: 'numeric', month: 'long' })} · {formatHeure(new Date(b.scheduled_at), fuseau)}–{formatHeure(finRendezVous(b), fuseau)}
                </span>
                {modifiable && (
                  <button
                    type="button"
                    onClick={() => startReschedule(b)}
                    className={`shrink-0 text-[12.5px] ${corpsFort}`}
                    style={{ color: 'var(--v2-color-accent)' }}
                  >
                    {tr('Modifier')}
                  </button>
                )}
              </p>
            )}
          </div>
          <button
            ref={closeRef}
            onClick={onClose}
            aria-label={tr('Fermer')}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[color:var(--v2-color-gris)] transition-colors hover:bg-[color:var(--v2-filet)] hover:text-[color:var(--v2-color-encre)]"
          >
            <X size={20} strokeWidth={2} />
          </button>
        </div>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain px-5 pt-4" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 20px)' }}>
          <div className={`flex items-center justify-between gap-3 rounded-[var(--v2-radius-carte)] border border-[color:var(--v2-filet)] px-3.5 py-3`}>
            <span className={`min-w-0 text-[14px] ${corps}`}>{lignePrestation(b)}</span>
            {!ro && (
              <span className={`shrink-0 whitespace-nowrap text-[15px] ${corpsFort} tabular-nums`}>
                {remise ? formatPrice(prix) : `${prix} €`}
              </span>
            )}
          </div>

          <AvancementRdvV2 key={b.id} rdv={b} employe={ro} />

          {!ro && (
            <>
              <DetailPrixV2 b={b} className="mt-3 space-y-1.5 px-1" />

              {prestations && <LignePrestationsV2 key={b.id} rdv={b} catalogue={prestations.catalogue} debutSuivant={prestations.debutSuivant} onMaj={prestations.onMaj} />}

              <LigneRemiseV2 rdv={b} onMaj={champs => majPrix(b.id, champs)} />
              <LigneAttributionV2 rdvId={b.id} />

              <LigneAcompteV2 rdv={b} modifiable={b.status !== 'cancelled'} onProlonge={champs => majAcompte(b.id, champs)} />
            </>
          )}

          <p className={`mt-4 text-[13.5px] ${corps} text-[color:var(--v2-color-encre)]`}>{adresseAvecLieu(b.address, b.lieu)}</p>
          {adresse && (fini ? (
            <button
              type="button"
              onClick={() => setChoixItineraire(true)}
              aria-haspopup="dialog"
              className={`mt-1 flex h-9 items-center gap-1.5 text-[13.5px] ${corpsFort} text-[color:var(--v2-color-accent)]`}
            >
              <Navigation size={14} strokeWidth={2} aria-hidden />
              {tr('Itinéraire')}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setChoixItineraire(true)}
              className={`mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-[var(--v2-radius-bouton)] text-[15px] ${corpsFort} transition-transform active:scale-[.97]`}
              style={{ background: 'var(--v2-color-accent)', color: 'var(--v2-color-sur-accent)', transitionDuration: 'var(--v2-duration-press)', transitionTimingFunction: 'var(--v2-ease-out)' }}
            >
              <Navigation size={16} strokeWidth={2} aria-hidden />
              {tr('Itinéraire')}
            </button>
          ))}

          {/* Facture : émise au passage en « Terminé », ou à la demande */}
          {!ro && b.status === 'done' && (
            <div className="mt-3">
              {b.facture_numero ? (
                <a
                  href={`/api/bookings/${b.id}/pdf`}
                  className={`flex h-11 items-center justify-center rounded-[var(--v2-radius-bouton)] text-[15px] ${corpsFort} transition-transform active:scale-[.97]`}
                  style={{ background: 'var(--v2-color-accent)', color: 'var(--v2-color-sur-accent)', transitionDuration: 'var(--v2-duration-press)', transitionTimingFunction: 'var(--v2-ease-out)' }}
                >{tr('Télécharger la facture {facture_numero}', { facture_numero: b.facture_numero })}</a>
              ) : (
                <button
                  type="button"
                  onClick={() => emettreFactureManuelle(b.id)}
                  disabled={factureEnCours}
                  className={`flex h-11 w-full items-center justify-center rounded-[var(--v2-radius-bouton)] text-[15px] ${corpsFort} disabled:opacity-50 transition-transform active:scale-[.97]`}
                  style={{ background: 'var(--v2-color-accent)', color: 'var(--v2-color-sur-accent)', transitionDuration: 'var(--v2-duration-press)', transitionTimingFunction: 'var(--v2-ease-out)' }}
                >
                  {factureEnCours ? tr('Émission…') : tr('Émettre la facture')}
                </button>
              )}
              {factureMsg?.id === b.id && (
                <p className={`mt-1.5 text-[12.5px] ${corps}`} style={{ color: 'var(--v2-color-ambre)' }}>
                  {factureMsg.texte}{' '}
                  {factureMsg.completer && (
                    <a href="/dashboard/parametres/profil#facturation" className={`${corpsFort} underline`}>
                      {tr('Compléter mes informations')}
                    </a>
                  )}
                </p>
              )}
            </div>
          )}

          {ro ? (
            editNotes.trim() && (
              <div className="mt-4">
                <p className={`mb-1.5 text-[12px] ${corps} text-[color:var(--v2-color-gris)]`}>{tr('Notes')}</p>
                <p className={`whitespace-pre-wrap rounded-[var(--v2-radius-carte)] border border-[color:var(--v2-filet)] px-3.5 py-2.5 text-[14px] ${corps}`}>{editNotes}</p>
              </div>
            )
          ) : (
          <div className="mt-4">
            <label htmlFor="rdv-notes" className={`mb-1.5 block text-[12px] ${corps} text-[color:var(--v2-color-gris)]`}>
              {tr('Notes internes')}
            </label>
            <textarea
              id="rdv-notes"
              value={editNotes}
              onChange={e => setEditNotes(e.target.value)}
              onBlur={saveNotes}
              placeholder={tr('Code portail, instructions particulières…')}
              rows={2}
              className={`w-full rounded-[var(--v2-radius-carte)] border border-[color:var(--v2-filet-fort)] bg-[color:var(--v2-color-surface)] px-3.5 py-2.5 text-[15px] ${corps} text-[color:var(--v2-color-encre)] placeholder:text-[color:var(--v2-color-gris)] focus:outline-none focus:ring-2 focus:ring-[color:var(--v2-color-accent)]/40 resize-none`}
            />
            {notesSaving && (
              <p className={`mt-1 text-[11.5px] ${corps} text-[color:var(--v2-color-gris)]`}>{tr('Enregistrement…')}</p>
            )}
          </div>
          )}

          {modifiable && (
            <div className="mt-5 flex gap-2.5">
              {b.status === 'pending' && (
                <button
                  type="button"
                  onClick={() => updateStatus(b.id, 'confirmed')}
                  disabled={updating}
                  className={`flex h-11 flex-1 items-center justify-center rounded-[var(--v2-radius-bouton)] border text-[15px] ${corpsFort} disabled:opacity-50 transition-transform active:scale-[.97]`}
                  style={{ borderColor: 'var(--v2-color-vert)', color: 'var(--v2-color-vert)', transitionDuration: 'var(--v2-duration-press)', transitionTimingFunction: 'var(--v2-ease-out)' }}
                >
                  {tr('Confirmer')}
                </button>
              )}
              {/* Aussi sur un rendez-vous resté « en attente », même repli
                  qu'en v1 : certains laveurs vont chez le client sans avoir
                  confirmé dans l'app. */}
              <button
                type="button"
                onClick={() => setClotureDemandee(true)}
                disabled={updating}
                className={`flex h-11 flex-1 items-center justify-center rounded-[var(--v2-radius-bouton)] border text-[15px] ${corpsFort} disabled:opacity-50 transition-transform active:scale-[.97]`}
                style={{ borderColor: 'var(--v2-color-accent)', color: 'var(--v2-color-accent)', transitionDuration: 'var(--v2-duration-press)', transitionTimingFunction: 'var(--v2-ease-out)' }}
              >
                {b.status === 'pending' ? tr('Terminé') : tr('Marquer terminé')}
              </button>
              <button
                type="button"
                onClick={() => setAnnulation(true)}
                disabled={updating}
                className={`flex h-11 flex-1 items-center justify-center rounded-[var(--v2-radius-bouton)] border text-[15px] ${corpsFort} disabled:opacity-50 transition-transform active:scale-[.97]`}
                style={{ borderColor: 'var(--v2-color-rouge)', color: 'var(--v2-color-rouge)', transitionDuration: 'var(--v2-duration-press)', transitionTimingFunction: 'var(--v2-ease-out)' }}
              >
                {tr('Annuler')}
              </button>
            </div>
          )}

          {clotureDemandee && (
            <ConfirmerClotureV2
              clientName={b.client_name}
              quand={`${new Date(b.scheduled_at).toLocaleDateString(loc, { weekday: 'long', day: 'numeric', month: 'long' })} à ${formatHeure(new Date(b.scheduled_at), fuseau)}`}
              professionnel={!!b.is_professional}
              facturationPrete={facturationPrete}
              montantPrevu={montantPrevu(b)}
              passe={doitDemanderConfirmation(b, new Date())}
              onFait={montant => {
                setClotureDemandee(false)
                updateStatus(b.id, 'done', doitDemanderConfirmation(b, new Date()) ? true : undefined, montant)
              }}
              onPasFait={() => { setClotureDemandee(false); updateStatus(b.id, 'cancelled') }}
              onClose={() => setClotureDemandee(false)}
            />
          )}

          {!ro && b.client_email?.trim() && <div className={`mt-5 space-y-1.5 text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>
            <a href={`mailto:${b.client_email}`} className="flex items-center gap-2 transition-colors hover:text-[color:var(--v2-color-encre)]">
              <Mail size={14} className="shrink-0" aria-hidden />
              <span className="truncate">{b.client_email}</span>
            </a>
            {/* Gmail prérempli (prestation, date, adresse), repris de l'ancien agenda. */}
            <button type="button" onClick={() => openGmail(b)} className={`${corpsFort} text-[color:var(--v2-color-accent)] hover:underline`}>
              {tr('Écrire sur Gmail (message prérempli)')}
            </button>
          </div>}

          {b.client_phone && (
            <div className="mt-5 flex gap-2.5">
              <a
                href={`tel:${b.client_phone}`}
                className={`flex h-11 flex-1 items-center justify-center gap-2 rounded-[var(--v2-radius-bouton)] border border-[color:var(--v2-filet-fort)] bg-[color:var(--v2-color-surface)] text-[15px] ${corpsFort} text-[color:var(--v2-color-encre)] transition-transform active:scale-[.97]`}
                style={{ transitionDuration: 'var(--v2-duration-press)', transitionTimingFunction: 'var(--v2-ease-out)' }}
              >
                <Phone size={16} strokeWidth={2} aria-hidden />
                {tr('Appeler')}
              </a>
              <a
                href={`sms:${b.client_phone}`}
                onClick={() => annoncerApresRetour({ titre: tr('Message envoyé'), detail: `À ${b.client_name}` })}
                className={`flex h-11 flex-1 items-center justify-center rounded-[var(--v2-radius-bouton)] border border-[color:var(--v2-filet-fort)] bg-[color:var(--v2-color-surface)] text-[15px] ${corpsFort} text-[color:var(--v2-color-encre)] transition-transform active:scale-[.97]`}
                style={{ transitionDuration: 'var(--v2-duration-press)', transitionTimingFunction: 'var(--v2-ease-out)' }}
              >
                {tr('Message')}
              </a>
              {/* WhatsApp prérempli (prestation, date, adresse), repris de l'ancien agenda. */}
              <button
                type="button"
                onClick={() => openWhatsapp(b)}
                className={`flex h-11 flex-1 items-center justify-center rounded-[var(--v2-radius-bouton)] border border-[color:var(--v2-filet-fort)] bg-[color:var(--v2-color-surface)] text-[15px] ${corpsFort} text-[color:var(--v2-color-encre)] transition-transform active:scale-[.97]`}
                style={{ transitionDuration: 'var(--v2-duration-press)', transitionTimingFunction: 'var(--v2-ease-out)' }}
              >
                {tr('WhatsApp')}
              </button>
            </div>
          )}
        </div>
      </div>
      {annulation && (
        <ConfirmerAnnulationRdv
          nom={b.client_name}
          enCours={updating}
          onConfirmer={() => { setAnnulation(false); updateStatus(b.id, 'cancelled') }}
          onClose={() => setAnnulation(false)}
        />
      )}
      {choixItineraire && adresse && (
        <ChoixItineraireV2 adresse={adresse} onClose={() => setChoixItineraire(false)} />
      )}
    </div>
  )
}

// ── Composants de la passe bureau (2026-10-06) ──────────────────────────────────────────────
//
// Jamais utilisés en dehors de `grandEcran` (voir plus haut) : écrits à part plutôt
// qu'en modifiant `RendezVousCarte`/`DetailRendezVous` ci-dessus, pour ne prendre AUCUN risque
// sur la présentation mobile déjà livrée — elle reste touchée nulle part dans cette passe. La
// LOGIQUE (les actions passées en props : `updateStatus`, `saveNotes`, `saveReschedule`,
// `emettreFactureManuelle`...) vient des mêmes hooks que la version mobile, jamais recalculée
// ici : seule la présentation diffère.

/** Bandeau de 7 jours du haut de l'onglet « Jour » bureau — même donnée que le bandeau mobile
 *  (`weekDays`, centré sur `dayDate`) ET la même animation de glissement au clic (corrigé le
 *  2026-10-09 : avant cette date il recevait `semaineBureau`, une vraie semaine lundi → dimanche,
 *  qui ne recentrait pas le jour choisi — voir le commentaire sur `weekDays` plus haut). L'idée
 *  reçue qui excluait l'animation ici (« pas de sens à la souris, la rangée a toute la place »)
 *  ne tient plus : puisque le bandeau se recentre à chaque clic, le jour touché change bel et
 *  bien de position sous le curseur — exactement le cas que l'animation sert à expliquer côté
 *  mobile. `bandeauRef`/`decalageBandeau` viennent du parent : CE composant et le bandeau mobile
 *  ne sont jamais montés en même temps (deux retours distincts du même écran), une seule paire de
 *  refs leur suffit. */
function BandeauSemaineBureauV2({
  weekDays, dayDate, today, getUnavail, onChoisir, bandeauRef, decalageBandeau,
}: {
  weekDays: Date[]
  dayDate: Date
  today: Date
  getUnavail: (d: Date) => Unavailability | null
  onChoisir: (d: Date) => void
  bandeauRef: RefObject<HTMLDivElement | null>
  decalageBandeau: MutableRefObject<number>
}) {
  const loc = useLocale()
  return (
    <div ref={bandeauRef} className="flex items-center gap-1.5 rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)] p-1.5">
      {weekDays.map((d, i) => {
        const actif = isSameDay(d, dayDate)
        const estJourReel = isSameDay(d, today)
        const enConge = journeeBloquee(getUnavail(d))
        return (
          <button
            key={dayKey(d)}
            type="button"
            onClick={() => { decalageBandeau.current = i - 3; onChoisir(d) }}
            aria-current={actif ? 'date' : undefined}
            aria-label={d.toLocaleDateString(loc, { weekday: 'long', day: 'numeric', month: 'long' }) + (enConge ? ', indisponible' : '')}
            className={`relative flex h-14 flex-1 flex-col items-center justify-center gap-0.5 rounded-[var(--v2-radius-bouton)] transition-colors motion-reduce:transition-none ${
              actif ? 'bg-[color:var(--v2-color-encre)] text-[color:var(--v2-color-surface)]' : 'text-[color:var(--v2-color-encre)] hover:bg-[color:var(--v2-filet)]'
            }`}
          >
            <span className={`text-[11px] ${corps} capitalize opacity-70`}>{d.toLocaleDateString(loc, { weekday: 'short' })}</span>
            <span className={`text-[16px] ${corpsFort} tabular-nums ${!actif && estJourReel ? 'text-[color:var(--v2-color-accent)]' : ''}`}>
              {d.getDate()}
            </span>
            {enConge && (
              <span
                aria-hidden
                className="absolute bottom-[5px] h-[5px] w-[5px] rounded-full"
                style={{ background: actif ? 'var(--v2-color-surface)' : 'var(--v2-color-ambre)' }}
              />
            )}
          </button>
        )
      })}
    </div>
  )
}

/** Ligne d'un rendez-vous dans le panneau de gauche bureau (planche Agenda, `.client-row`) —
 *  même donnée que `RendezVousCarte` (nom, prestation, prix, statut), présentation en ligne de
 *  liste plutôt qu'en carte : c'est le même patron que `LigneClient` de ClientsViewV2.tsx. */
/** Petit repère rouge sous un rendez-vous qui dépasse la capacité du moment. */
function RepereChevauchement({ className = '' }: { className?: string }) {
  const tr = useT()
  return (
    <span
      className={`flex items-center gap-1 text-[11.5px] ${corpsFort} ${className}`}
      style={{ color: 'var(--v2-color-rouge)' }}
      title={tr('Plus de rendez-vous en même temps que de laveurs disponibles')}
    >
      <TriangleAlert size={12} strokeWidth={2.2} aria-hidden />
      {tr('Chevauchement')}
    </span>
  )
}

function LigneRdvBureauV2({
  booking: b, estompe, selectionnee, onOuvrir, conflit = false,
}: {
  booking: Booking
  estompe: boolean
  selectionnee: boolean
  onOuvrir: () => void
  /** Dépasse la capacité du moment (plus de rendez-vous simultanés que de laveurs). */
  conflit?: boolean
}) {
  const fuseau = useFuseau()
  const tr = useT()
  const ro = useContext(LectureSeuleCtx)
  const statut = STATUT[statutAffiche(b)]
  return (
    <button
      type="button"
      onClick={onOuvrir}
      aria-label={tr('Voir le rendez-vous de {client_name}', { client_name: b.client_name })}
      aria-current={selectionnee ? 'true' : undefined}
      className={`flex w-full items-center gap-3 px-3.5 py-3 text-left transition-colors focus:outline-none focus-visible:bg-[color:var(--v2-filet)] ${
        selectionnee ? 'bg-[color:var(--v2-filet)]' : 'hover:bg-[color:var(--v2-filet)]'
      } ${estompe ? 'opacity-50' : ''}`}
    >
      <span className={`w-11 shrink-0 text-[13px] ${corpsFort} text-[color:var(--v2-color-gris)] tabular-nums`}>
        {formatHeure(new Date(b.scheduled_at), fuseau)}
      </span>
      <span className="min-w-0 flex-1">
        <span className={`block text-[14.5px] ${nom} truncate`}>{b.client_name}</span>
        <span className={`block text-[12.5px] ${corps} text-[color:var(--v2-color-gris)] truncate`}>{lignePrestation(b)}</span>
        <PuceLaveur rdv={b} className="mt-0.5" />
        {conflit && <RepereChevauchement className="mt-0.5" />}
      </span>
      <span className="flex shrink-0 flex-col items-end gap-0.5">
        {!ro && <span className={`text-[13px] ${corpsFort} tabular-nums`}>{prixAffiche(b)}</span>}
        <span className={`text-[11px] ${corpsFort}`} style={{ color: statut.couleur }}>{tr(statut.label)}</span>
      </span>
    </button>
  )
}

/** Fiche de rendez-vous du panneau de droite bureau — mêmes ACTIONS que `DetailRendezVous` plus
 *  haut (passées en props depuis les mêmes hooks, jamais recalculées), présentation à part :
 *  posée à demeure à côté de la liste au lieu d'une feuille qui monte du bas (pas de fond, pas
 *  de piège de focus, pas de geste de fermeture — rien de tout ça n'a de sens pour un panneau
 *  permanent, même raisonnement que `ClientProfileModalV2.tsx` en mode `panneau`). Les pilules de
 *  statut remplacent les trois boutons mobiles : même action (`updateStatus`,
 *  `doitDemanderConfirmation`), present différemment — jamais de retour vers « En attente », qui
 *  n'a pas d'action dans le produit. Le bouton « Itinéraire » réutilise le choix
 *  Plans/Waze/Google Maps déjà construit pour l'accueil (`ChoixItineraireV2`/`applicationsItineraire`),
 *  pas une nouvelle logique : la maquette (planche Agenda) le montre, l'accueil l'a déjà, la
 *  fiche de rendez-vous mobile ne l'avait pas encore — ajouté ICI seulement, jamais sur la
 *  feuille mobile (`DetailRendezVous`, intouchée par cette passe). */
function FicheRdvBureauV2({
  booking: b,
  onRetourJour,
  updating,
  editNotes, setEditNotes, notesSaving, saveNotes,
  rescheduling, setRescheduling, startReschedule,
  editDate, setEditDate, editTime, setEditTime, rescheduleSaving, rescheduleErr, saveReschedule,
  updateStatus,
  clotureDemandee, setClotureDemandee,
  facturationPrete,
  factureEnCours, factureMsg, emettreFactureManuelle,
  majPrix,
  majAcompte,
  prestations,
}: {
  booking: Booking
  /** Referme la fiche pour revenir à la grille de la journée. */
  onRetourJour: () => void
  updating: boolean
  editNotes: string
  setEditNotes: (v: string) => void
  notesSaving: boolean
  saveNotes: () => void
  rescheduling: boolean
  setRescheduling: (v: boolean) => void
  startReschedule: (b: Booking) => void
  editDate: string
  setEditDate: (v: string) => void
  editTime: string
  setEditTime: (v: string) => void
  rescheduleSaving: boolean
  rescheduleErr: string | null
  saveReschedule: () => void
  updateStatus: (id: string, status: string, closedLate?: boolean, montantEncaisse?: number) => void
  clotureDemandee: boolean
  setClotureDemandee: (v: boolean) => void
  facturationPrete: boolean
  factureEnCours: boolean
  factureMsg: { id: string; texte: string; completer: boolean } | null
  emettreFactureManuelle: (id: string) => void
  majPrix: (id: string, champs: { booked_price: number; remise_laveur: number }) => void
  majAcompte: (id: string, champs: { status: 'pending' | 'cancelled' | 'confirmed' | 'done'; acompte_echeance: string | null }) => void
  prestations: PrestationsFiche | null
}) {
  const fuseau = useFuseau()
  const loc = useLocale()
  const tr = useT()
  const ro = useContext(LectureSeuleCtx)
  const [choixItineraire, setChoixItineraire] = useState(false)
  const prix = montant(b)
  const remise = b.is_smart_slot && Number(b.smart_discount) > 0
  const modifiable = !ro && b.status !== 'cancelled' && b.status !== 'done'
  const [annulationDe, setAnnulationDe] = useState<string | null>(null)
  const fini = b.status === 'cancelled' || b.status === 'done'
  const adresse = b.address?.trim()

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="shrink-0 border-b border-[color:var(--v2-filet)] px-5 pt-4 pb-4">
        <button
          type="button"
          onClick={onRetourJour}
          className={`-ml-1 mb-2 inline-flex items-center gap-0.5 rounded-[var(--v2-radius-bouton)] px-1 py-1 text-[13px] ${corpsFort} text-[color:var(--v2-color-gris)] transition-colors hover:text-[color:var(--v2-color-encre)]`}
        >
          <ChevronLeft size={16} strokeWidth={2} aria-hidden />
          {tr('Vue du jour')}
        </button>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h2 className={`truncate text-[21px] ${titre}`}>{b.client_name}</h2>
            {rescheduling ? (
              <div className="mt-2 space-y-2">
                <div className="flex gap-2">
                  <input
                    type="date"
                    value={editDate}
                    onChange={e => setEditDate(e.target.value)}
                    aria-label={tr('Date du rendez-vous')}
                    className={`h-10 flex-1 rounded-[var(--v2-radius-bouton)] border border-[color:var(--v2-filet-fort)] bg-[color:var(--v2-color-surface)] px-3 text-[14px] ${corps} text-[color:var(--v2-color-encre)] focus:outline-none focus:ring-2 focus:ring-[color:var(--v2-color-accent)]/40`}
                  />
                  <input
                    type="time"
                    value={editTime}
                    onChange={e => setEditTime(e.target.value)}
                    aria-label={tr('Heure du rendez-vous')}
                    className={`h-10 w-28 rounded-[var(--v2-radius-bouton)] border border-[color:var(--v2-filet-fort)] bg-[color:var(--v2-color-surface)] px-3 text-[14px] ${corps} text-[color:var(--v2-color-encre)] focus:outline-none focus:ring-2 focus:ring-[color:var(--v2-color-accent)]/40`}
                  />
                </div>
                {rescheduleErr && (
                  <p className={`text-[12.5px] ${corps}`} style={{ color: 'var(--v2-color-rouge)' }}>{rescheduleErr}</p>
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={saveReschedule}
                    disabled={rescheduleSaving}
                    className={`h-9 flex-1 rounded-[var(--v2-radius-bouton)] text-[13px] ${corpsFort} text-white disabled:opacity-50 transition-transform active:scale-[.97]`}
                    style={{ background: 'var(--v2-color-accent)', transitionDuration: 'var(--v2-duration-press)', transitionTimingFunction: 'var(--v2-ease-out)' }}
                  >
                    {rescheduleSaving ? tr('Enregistrement…') : tr('Enregistrer')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setRescheduling(false)}
                    className={`h-9 rounded-[var(--v2-radius-bouton)] border border-[color:var(--v2-filet-fort)] px-3 text-[13px] ${corpsFort} text-[color:var(--v2-color-gris)]`}
                  >
                    {tr('Annuler')}
                  </button>
                </div>
              </div>
            ) : (
              <p className={`mt-1 flex items-center gap-2 text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>
                <span>
                  {new Date(b.scheduled_at).toLocaleDateString(loc, { weekday: 'long', day: 'numeric', month: 'long' })} · {formatHeure(new Date(b.scheduled_at), fuseau)}–{formatHeure(finRendezVous(b), fuseau)} · {lignePrestation(b)}{ro ? '' : ` · ${remise ? formatPrice(prix) : `${prix} €`}`}
                </span>
                {modifiable && (
                  <button
                    type="button"
                    onClick={() => startReschedule(b)}
                    className={`shrink-0 text-[12.5px] ${corpsFort}`}
                    style={{ color: 'var(--v2-color-accent)' }}
                  >
                    {tr('Modifier')}
                  </button>
                )}
              </p>
            )}
          </div>
          <span className={`shrink-0 text-[28px] ${titre} tabular-nums`}>{formatHeure(new Date(b.scheduled_at), fuseau)}</span>
        </div>

        {/* Statuts en pilules (planche Système : « point plein + le mot ») — lecture directe du
            statut réel, jamais de retour vers « En attente » (aucune action ne l'autorise). */}
        <div className="mt-4 flex gap-2">
          {([['pending', 'En attente'], ['confirmed', tr('Confirmé')], ['done', tr('Terminé')], ['cancelled', tr('Annulé')]] as const).filter(([valeur]) => !ro || b.status === valeur).map(([valeur, libelle]) => {
            const actif = b.status === valeur
            const peutCliquer = modifiable && (valeur === 'done' || valeur === 'cancelled' || (valeur === 'confirmed' && b.status === 'pending'))
            return (
              <button
                key={valeur}
                type="button"
                disabled={updating || (!peutCliquer && !actif)}
                onClick={() => {
                  if (!peutCliquer) return
                  if (valeur === 'done') {
                    // Toujours par la fenêtre : c'est là que se donne le montant encaissé.
                    setClotureDemandee(true)
                  } else if (valeur === 'cancelled') {
                    setAnnulationDe(b.id)
                  } else {
                    updateStatus(b.id, valeur)
                  }
                }}
                className={`h-9 rounded-[var(--v2-radius-pilule)] border px-3.5 text-[12.5px] ${corpsFort} transition-colors disabled:opacity-40 motion-reduce:transition-none ${
                  actif ? 'border-transparent' : 'border-[color:var(--v2-filet-fort)] text-[color:var(--v2-color-gris)]'
                }`}
                style={actif ? { background: 'var(--v2-color-encre)', color: 'var(--v2-color-surface)' } : undefined}
              >
                {libelle}
              </button>
            )
          })}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-4">
        {adresse && <p className={`text-[13.5px] ${corps} text-[color:var(--v2-color-encre)]`}>{adresseAvecLieu(adresse, b.lieu)}</p>}

        {(adresse || b.client_phone) && (
          <div className="mt-3 flex gap-2.5">
            {adresse && (
              <button
                type="button"
                onClick={() => setChoixItineraire(true)}
                aria-haspopup="dialog"
                className={`flex h-10 flex-1 items-center justify-center gap-2 rounded-[var(--v2-radius-bouton)] text-[13.5px] ${corpsFort} ${fini ? 'border border-[color:var(--v2-filet-fort)] bg-[color:var(--v2-color-surface)] text-[color:var(--v2-color-encre)]' : 'text-white'} transition-transform active:scale-[.97]`}
                style={{ background: fini ? undefined : 'var(--v2-color-accent)', transitionDuration: 'var(--v2-duration-press)', transitionTimingFunction: 'var(--v2-ease-out)' }}
              >
                <Navigation size={15} strokeWidth={2} aria-hidden />
                {tr('Itinéraire')}
              </button>
            )}
            {b.client_phone && (
              <a
                href={`tel:${b.client_phone}`}
                className={`flex h-10 flex-1 items-center justify-center gap-2 rounded-[var(--v2-radius-bouton)] border border-[color:var(--v2-filet-fort)] bg-[color:var(--v2-color-surface)] text-[13.5px] ${corpsFort} text-[color:var(--v2-color-encre)] transition-transform active:scale-[.97]`}
                style={{ transitionDuration: 'var(--v2-duration-press)', transitionTimingFunction: 'var(--v2-ease-out)' }}
              >
                <Phone size={14} strokeWidth={2} aria-hidden />
                {tr('Appeler')}
              </a>
            )}
            {b.client_phone && (
              <a
                href={`sms:${b.client_phone}`}
                onClick={() => annoncerApresRetour({ titre: tr('Message envoyé'), detail: `À ${b.client_name}` })}
                className={`flex h-10 flex-1 items-center justify-center rounded-[var(--v2-radius-bouton)] border border-[color:var(--v2-filet-fort)] bg-[color:var(--v2-color-surface)] text-[13.5px] ${corpsFort} text-[color:var(--v2-color-encre)] transition-transform active:scale-[.97]`}
                style={{ transitionDuration: 'var(--v2-duration-press)', transitionTimingFunction: 'var(--v2-ease-out)' }}
              >
                {tr('Message')}
              </a>
            )}
            {/* WhatsApp prérempli (prestation, date, adresse), repris de l'ancien agenda. */}
            {b.client_phone && (
              <button
                type="button"
                onClick={() => openWhatsapp(b)}
                className={`flex h-10 flex-1 items-center justify-center rounded-[var(--v2-radius-bouton)] border border-[color:var(--v2-filet-fort)] bg-[color:var(--v2-color-surface)] text-[13.5px] ${corpsFort} text-[color:var(--v2-color-encre)] transition-transform active:scale-[.97]`}
                style={{ transitionDuration: 'var(--v2-duration-press)', transitionTimingFunction: 'var(--v2-ease-out)' }}
              >
                {tr('WhatsApp')}
              </button>
            )}
          </div>
        )}

        {!ro && b.status === 'done' && (
          <div className="mt-3">
            {b.facture_numero ? (
              <a
                href={`/api/bookings/${b.id}/pdf`}
                className={`flex h-10 items-center justify-center rounded-[var(--v2-radius-bouton)] text-[13.5px] ${corpsFort} transition-transform active:scale-[.97]`}
                style={{ background: 'var(--v2-color-accent)', color: 'var(--v2-color-sur-accent)', transitionDuration: 'var(--v2-duration-press)', transitionTimingFunction: 'var(--v2-ease-out)' }}
              >{tr('Télécharger la facture {facture_numero}', { facture_numero: b.facture_numero })}</a>
            ) : (
              <button
                type="button"
                onClick={() => emettreFactureManuelle(b.id)}
                disabled={factureEnCours}
                className={`flex h-10 w-full items-center justify-center rounded-[var(--v2-radius-bouton)] text-[13.5px] ${corpsFort} disabled:opacity-50 transition-transform active:scale-[.97]`}
                style={{ background: 'var(--v2-color-accent)', color: 'var(--v2-color-sur-accent)', transitionDuration: 'var(--v2-duration-press)', transitionTimingFunction: 'var(--v2-ease-out)' }}
              >
                {factureEnCours ? tr('Émission…') : tr('Émettre la facture')}
              </button>
            )}
            {factureMsg?.id === b.id && (
              <p className={`mt-1.5 text-[12.5px] ${corps}`} style={{ color: 'var(--v2-color-ambre)' }}>
                {factureMsg.texte}{' '}
                {factureMsg.completer && (
                  <a href="/dashboard/parametres/profil#facturation" className={`${corpsFort} underline`}>
                    {tr('Compléter mes informations')}
                  </a>
                )}
              </p>
            )}
          </div>
        )}

        {annulationDe === b.id && (
          <ConfirmerAnnulationRdv
            nom={b.client_name}
            enCours={updating}
            onConfirmer={() => { setAnnulationDe(null); updateStatus(b.id, 'cancelled') }}
            onClose={() => setAnnulationDe(null)}
          />
        )}

        {choixItineraire && adresse && (
          <ChoixItineraireV2 adresse={adresse} onClose={() => setChoixItineraire(false)} />
        )}

        {/* Même détail que la feuille du téléphone (`DetailRendezVous`) : sans lui, le laveur voyait
            un total sans savoir d'où venaient les options et les frais de déplacement. */}
        <AvancementRdvV2 key={b.id} rdv={b} employe={ro} />

        {!ro && (
          <>
            <DetailPrixV2 b={b} className="mt-4 space-y-1.5" />

            {prestations && <LignePrestationsV2 key={b.id} rdv={b} catalogue={prestations.catalogue} debutSuivant={prestations.debutSuivant} onMaj={prestations.onMaj} />}

            <LigneRemiseV2 rdv={b} onMaj={champs => majPrix(b.id, champs)} />
            <LigneAttributionV2 rdvId={b.id} />

            <LigneAcompteV2 rdv={b} modifiable={b.status !== 'cancelled'} onProlonge={champs => majAcompte(b.id, champs)} />
          </>
        )}

        {ro ? (
          editNotes.trim() && (
            <div className="mt-4">
              <p className={`mb-1.5 text-[12px] ${corps} text-[color:var(--v2-color-gris)]`}>{tr('Notes')}</p>
              <p className={`whitespace-pre-wrap rounded-[var(--v2-radius-carte)] border border-[color:var(--v2-filet)] px-3.5 py-2.5 text-[14px] ${corps}`}>{editNotes}</p>
            </div>
          )
        ) : (
        <div className="mt-4">
          <label htmlFor="rdv-notes-bureau" className={`mb-1.5 block text-[12px] ${corps} text-[color:var(--v2-color-gris)]`}>
            {tr('Notes internes')}
          </label>
          <textarea
            id="rdv-notes-bureau"
            value={editNotes}
            onChange={e => setEditNotes(e.target.value)}
            onBlur={saveNotes}
            placeholder={tr('Code portail, instructions particulières…')}
            rows={3}
            className={`w-full resize-none rounded-[var(--v2-radius-carte)] border border-[color:var(--v2-filet-fort)] bg-[color:var(--v2-color-surface)] px-3.5 py-2.5 text-[14px] ${corps} text-[color:var(--v2-color-encre)] placeholder:text-[color:var(--v2-color-gris)] focus:outline-none focus:ring-2 focus:ring-[color:var(--v2-color-accent)]/40`}
          />
          {notesSaving && (
            <p className={`mt-1 text-[11.5px] ${corps} text-[color:var(--v2-color-gris)]`}>{tr('Enregistrement…')}</p>
          )}
        </div>
        )}

        {clotureDemandee && (
          <div className="mt-4">
            <ConfirmerClotureV2
              clientName={b.client_name}
              quand={`${new Date(b.scheduled_at).toLocaleDateString(loc, { weekday: 'long', day: 'numeric', month: 'long' })} à ${formatHeure(new Date(b.scheduled_at), fuseau)}`}
              professionnel={!!b.is_professional}
              facturationPrete={facturationPrete}
              montantPrevu={montantPrevu(b)}
              passe={doitDemanderConfirmation(b, new Date())}
              onFait={montant => {
                setClotureDemandee(false)
                updateStatus(b.id, 'done', doitDemanderConfirmation(b, new Date()) ? true : undefined, montant)
              }}
              onPasFait={() => { setClotureDemandee(false); updateStatus(b.id, 'cancelled') }}
              onClose={() => setClotureDemandee(false)}
            />
          </div>
        )}

        {!ro && b.client_email?.trim() && (
          <div className={`mt-4 flex items-center justify-between gap-3 text-[12.5px] ${corps} text-[color:var(--v2-color-gris)]`}>
            <span className="truncate">{b.client_email}</span>
            {/* Gmail prérempli (prestation, date, adresse), repris de l'ancien agenda. */}
            <button type="button" onClick={() => openGmail(b)} className={`shrink-0 ${corpsFort} text-[color:var(--v2-color-accent)] hover:underline`}>
              {tr('Écrire sur Gmail (message prérempli)')}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

/** Grille de 7 colonnes de l'onglet « Semaine » bureau (planche Agenda-semaine) — occupe la
 *  hauteur restante (pourcentages dans une colonne `flex-1`), jamais figée en pixels comme le
 *  cadre à 912px de la maquette (voir le rapport). La plage d'heures vient de
 *  `plageHeuresSemaine` (les vrais rendez-vous de la semaine affichée, aucune horaire
 *  d'ouverture chargée). Un jour entièrement indisponible (`isFullyUnavailable`) s'affiche
 *  « Fermé » ; un congé partiel (équipe > 1) reste ouvert, marqué d'un point ambre sous sa date —
 *  les deux viennent de `useConges`, rien n'est inventé. Le temps de route n'est affiché que
 *  pour la colonne du jour SÉLECTIONNÉ (`dayDate`) : lui seul a déjà ses trajets chargés
 *  (`trajetEntre`, partagé avec l'onglet Jour) — en demander pour les six autres colonnes aurait
 *  multiplié par sept les appels à `/api/trajet` (Google Distance Matrix, facturé) à chaque
 *  ouverture de cet onglet, pour un gain que l'onglet Jour donne déjà sur le jour qui compte. */
function GrilleSemaineV2({
  weekDays, byDate, getUnavail, isFullyUnavailable, unavails, dayDate, today, trajetEntre,
  onOuvrirJour, onOuvrirRdv, onDeplacer, unJour = false, conflits,
}: {
  weekDays: Date[]
  byDate: Map<string, Booking[]>
  getUnavail: (d: Date) => Unavailability | null
  isFullyUnavailable: (u: Unavailability) => boolean
  /** Pour dessiner les plages horaires bloquées (8h–12h « Autre activité »). */
  unavails: Unavailability[]
  dayDate: Date
  today: Date
  trajetEntre: (a: Booking, b: Booking) => Trajet
  onOuvrirJour: (d: Date) => void
  onOuvrirRdv: (b: Booking, d: Date) => void
  /** Déplace un rendez-vous à un nouveau début (appui long puis glissement vers le haut ou le bas). Absent : agenda
   *  en lecture seule, le geste est désactivé. Rend `null` si c'est fait, sinon le message d'erreur. */
  onDeplacer?: (b: Booking, debut: Date) => Promise<string | null>
  /** Une seule journée, dans le panneau de droite de la vue Jour quand aucune fiche n'est ouverte :
   *  prend la hauteur du panneau, sans cadre propre, et détaille chaque rendez-vous. */
  unJour?: boolean
  /** Rendez-vous qui dépassent la capacité du moment : contour rouge sur la grille. */
  conflits?: Set<string>
}) {
  const fuseau = useFuseau()
  const loc = useLocale()
  const tr = useT()
  const laveurs = useContext(LaveursAgendaCtx)
  const glisser = useGlisserRendezVous(onDeplacer, d => tr('Rendez-vous déplacé à {heure}', { heure: formatHeure(d, fuseau) }))
  const joursActifs = useMemo(
    () => weekDays.map(d => (byDate.get(dayKey(d)) ?? []).filter(b => b.status !== 'cancelled').sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at))),
    [weekDays, byDate],
  )
  // Rendez-vous simultanés (plusieurs laveurs, offre Business) : placés côte à côte, pas empilés.
  const placesParJour = useMemo(() => joursActifs.map(j => layoutDayBookings(j)), [joursActifs])
  const { debut, fin } = useMemo(() => plageHeuresSemaine(joursActifs), [joursActifs])
  const heures = useMemo(() => Array.from({ length: fin - debut }, (_, i) => debut + i), [debut, fin])
  const pct = (h: number) => ((h - debut) / (fin - debut)) * 100
  // Une journée seule : 64 px par heure (un rendez-vous de 45 min reste lisible), la grille défile si besoin.
  const hauteurMini = unJour ? { minHeight: 52 + heures.length * 64 } : undefined

  return (
    <>
    <div
      className={unJour
        ? 'flex h-full min-h-0 flex-1 overflow-y-auto bg-[color:var(--v2-color-surface)]'
        : 'flex min-h-0 flex-1 overflow-hidden rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)]'}
      style={unJour ? undefined : { height: 'max(460px, calc(100vh - 300px))' }}
    >
      <div className="flex w-12 shrink-0 flex-col border-r border-[color:var(--v2-filet)]" style={hauteurMini}>
        <div className="h-[52px] shrink-0 border-b border-[color:var(--v2-filet)]" />
        <div className="relative flex-1">
          {heures.map(h => (
            <span
              key={h}
              aria-hidden
              className={`absolute right-2 -translate-y-1/2 text-[11px] ${corps} text-[color:var(--v2-color-gris)] tabular-nums`}
              style={{ top: `${pct(h)}%` }}
            >
              {h}h
            </span>
          ))}
        </div>
      </div>
      <div className="grid flex-1 divide-x divide-[color:var(--v2-filet)]" style={{ gridTemplateColumns: `repeat(${weekDays.length}, minmax(0, 1fr))` }}>
        {weekDays.map((d, i) => {
          const placesJour = placesParJour[i]
          const estAffiche = isSameDay(d, dayDate)
          const estAujourdhui = isSameDay(d, today)
          const conge = getUnavail(d)
          const ferme = conge ? isFullyUnavailable(conge) : false
          return (
            <div key={dayKey(d)} className="flex flex-col" style={hauteurMini}>
              <button
                type="button"
                onClick={() => onOuvrirJour(d)}
                aria-current={estAffiche ? 'date' : undefined}
                className={`flex h-[52px] shrink-0 flex-col items-center justify-center gap-0.5 border-b border-[color:var(--v2-filet)] transition-colors motion-reduce:transition-none ${
                  estAffiche ? 'bg-[color:var(--v2-filet)]' : 'hover:bg-[color:var(--v2-filet)]'
                }`}
              >
                <span className={`text-[11px] ${corps} capitalize text-[color:var(--v2-color-gris)]`}>
                  {d.toLocaleDateString(loc, { weekday: 'short' })}
                </span>
                <span className={`flex items-center gap-1 text-[14px] ${corpsFort} tabular-nums ${!estAffiche && estAujourdhui ? 'text-[color:var(--v2-color-accent)]' : ''}`}>
                  {d.getDate()}
                  {conge && !ferme && (
                    <span aria-hidden className="h-[5px] w-[5px] rounded-full" style={{ background: 'var(--v2-color-ambre)' }} />
                  )}
                </span>
              </button>
              <div
                className="relative flex-1"
                data-grille-colonne
                style={ferme ? { background: 'color-mix(in srgb, var(--v2-color-ambre) 7%, transparent)' } : undefined}
              >
                {heures.map(h => (
                  <div key={h} aria-hidden className="absolute inset-x-0 border-t border-[color:var(--v2-filet)]" style={{ top: `${pct(h)}%` }} />
                ))}
                {!ferme && unavails
                  .filter(u => !estJourneeEntiere(u) && u.start_date <= toDateStr(d) && toDateStr(d) <= u.end_date)
                  .map(u => {
                    const top = Math.max(0, pct(minutesDepuisMinuit(u.start_time!) / 60))
                    const bas = Math.min(100, pct(minutesDepuisMinuit(u.end_time!) / 60))
                    if (bas <= top) return null
                    return (
                      <span
                        key={u.id}
                        className={`absolute inset-x-0 overflow-hidden px-1.5 py-1 text-[10px] ${corpsFort} text-[color:var(--v2-color-gris)]`}
                        style={{ top: `${top}%`, height: `${bas - top}%`, background: 'color-mix(in srgb, var(--v2-color-ambre) 10%, transparent)' }}
                      >
                        <span className="block truncate">{u.label ?? 'Indisponible'}</span>
                        <span className="block truncate tabular-nums">{plageBloquee(u)}</span>
                      </span>
                    )
                  })}
                {ferme ? (
                  <span className={`absolute inset-0 flex items-center justify-center text-[11px] ${corpsFort} text-[color:var(--v2-color-gris)]`}>
                    {tr('Fermé')}
                  </span>
                ) : (
                  placesJour.map((b, idx, tous) => {
                    const deb = new Date(b.scheduled_at)
                    const finB = finRendezVous(b)
                    const dureeMin = Math.round((finB.getTime() - deb.getTime()) / 60_000)
                    // Détaché par l'appui long : le rendez-vous suit le doigt (aperçu), avec la même durée.
                    const detache = glisser.glisse?.id === b.id ? glisser.glisse : null
                    const h0 = detache ? detache.debutMin / 60 : deb.getHours() + deb.getMinutes() / 60
                    const hf = detache ? h0 + dureeMin / 60 : finB.getHours() + finB.getMinutes() / 60
                    const top = pct(h0)
                    const hauteur = Math.max(pct(hf) - top, 5)
                    const poignees = onDeplacer
                      ? glisser.poignees({
                          booking: b, jour: d, debutMin: minutesDepuisMinuitDe(deb), dureeMin,
                          plageDebutMin: debut * 60, plageFinMin: fin * 60, ouvrir: () => onOuvrirRdv(b, d),
                        })
                      : null
                    const statut = STATUT[statutAffiche(b)]
                    // Offre Business avec laveurs : le rendez-vous prend la couleur de son laveur (blanc si personne ne l'a reçu).
                    const laveur = laveurDuRdv(laveurs, b.assigned_member_id, tr('Non attribué'))
                    // Le trajet n'a de sens qu'entre deux rendez-vous qui se suivent, pas entre deux simultanés.
                    const suivantBrut = estAffiche ? tous[idx + 1] : undefined
                    const suivant = suivantBrut && new Date(suivantBrut.scheduled_at).getTime() >= finB.getTime() ? suivantBrut : undefined
                    const trajet = suivant ? trajetEntre(b, suivant) : null
                    const largeur = 100 / b.totalCols
                    return (
                      <span
                        key={b.id}
                        className={`absolute ${detache ? 'z-20' : ''}`}
                        style={{ top: `${top}%`, height: `${hauteur}%`, left: `calc(${b.col * largeur}% + 2px)`, width: `calc(${largeur}% - 4px)` }}
                      >
                        {detache && (
                          <span
                            aria-live="polite"
                            className={`absolute -top-6 left-0 z-30 whitespace-nowrap rounded-[6px] px-2 py-0.5 text-[11.5px] tabular-nums shadow-md ${corpsFort}`}
                            style={{ background: 'var(--v2-color-encre)', color: 'var(--v2-color-surface)' }}
                          >
                            {formatHeure(new Date(2000, 0, 1, 0, detache.debutMin))} – {formatHeure(new Date(2000, 0, 1, 0, detache.debutMin + dureeMin))}
                          </span>
                        )}
                        <button
                          type="button"
                          {...(poignees ?? { onClick: () => onOuvrirRdv(b, d) })}
                          aria-label={`${formatHeure(deb, fuseau)} ${b.client_name}, ${lignePrestation(b)}${laveur ? `, ${laveur.nom}` : ''}`}
                          title={laveur ? laveur.nom : undefined}
                          className={`flex h-full w-full flex-col overflow-hidden rounded-[6px] px-1.5 py-1 text-left motion-reduce:transition-none ${
                            poignees ? 'select-none [-webkit-touch-callout:none]' : ''
                          } ${detache ? 'cursor-grabbing shadow-[0_8px_22px_rgba(22,22,26,.28)] ring-2 ring-[color:var(--v2-color-accent)]' : 'transition-transform active:scale-[.98]'}`}
                          style={laveur ? {
                            // Non attribué : blanc franc, texte sombre quel que soit le thème ; sinon la couleur du laveur.
                            background: laveur.attribue ? `color-mix(in srgb, ${laveur.couleur} 24%, var(--v2-color-surface))` : COULEUR_NON_ATTRIBUE,
                            color: laveur.attribue ? undefined : '#16161a',
                            borderLeft: `3px solid ${laveur.attribue ? laveur.couleur : 'var(--v2-filet-fort)'}`,
                            boxShadow: laveur.attribue ? undefined : 'inset 0 0 0 1px var(--v2-filet)',
                            outline: conflits?.has(b.id) ? '1.5px solid var(--v2-color-rouge)' : undefined,
                            outlineOffset: '-1.5px',
                          } : {
                            background: `color-mix(in srgb, ${statut.couleur} 16%, var(--v2-color-surface))`,
                            borderLeft: `2.5px solid ${statut.couleur}`,
                            outline: conflits?.has(b.id) ? '1.5px solid var(--v2-color-rouge)' : undefined,
                            outlineOffset: '-1.5px',
                          }}
                        >
                          <span className={`flex items-center gap-1 ${unJour ? 'text-[12.5px]' : 'text-[10.5px]'} ${corpsFort}`}>
                            {conflits?.has(b.id) && <TriangleAlert size={unJour ? 13 : 10} strokeWidth={2.4} aria-label={tr('Chevauchement')} style={{ color: 'var(--v2-color-rouge)' }} className="shrink-0" />}
                            <span className="truncate">{formatHeure(deb, fuseau)} {b.client_name}</span>
                            {/* Le nom du laveur reste sur la première ligne : un rendez-vous de 45 min n'a la place que pour deux lignes. */}
                            {laveur && unJour && (
                              <span className={`ml-auto max-w-[45%] shrink-0 truncate text-[11.5px] ${corpsFort}`} style={{ color: laveur.attribue ? 'var(--v2-color-encre)' : '#52525b' }}>
                                {laveur.nom}
                              </span>
                            )}
                            {laveur && (
                              <span aria-hidden className={`${unJour ? '' : 'ml-auto'} h-[7px] w-[7px] shrink-0 rounded-full`} style={{ background: statut.couleur }} title={tr(statut.label)} />
                            )}
                          </span>
                          {unJour && (
                            <span className={`mt-0.5 block truncate text-[11.5px] ${corps}`} style={{ color: laveur && !laveur.attribue ? '#52525b' : 'var(--v2-color-gris)' }}>{lignePrestation(b)}</span>
                          )}
                        </button>
                        {trajet && (
                          <span
                            aria-hidden
                            className={`absolute left-1 top-full z-10 mt-0.5 whitespace-nowrap rounded-[4px] bg-[color:var(--v2-color-surface)] px-1 text-[9.5px] ${corpsFort} text-[color:var(--v2-color-gris)] shadow-sm`}
                          >{tr('{minutes} min', { minutes: trajet.minutes })}</span>
                        )}
                      </span>
                    )
                  })
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
    {glisser.retour && (
      <div
        role={glisser.retour.type === 'erreur' ? 'alert' : 'status'}
        className={`fixed inset-x-3 bottom-24 z-50 mx-auto flex max-w-md items-center gap-3 rounded-[var(--v2-radius-carte)] px-4 py-3 text-[13.5px] shadow-lg ${corpsFort}`}
        style={{ background: glisser.retour.type === 'erreur' ? 'var(--v2-color-rouge)' : 'var(--v2-color-encre)', color: glisser.retour.type === 'erreur' ? '#fff' : 'var(--v2-color-surface)' }}
      >
        <span className="min-w-0 flex-1">{tr(glisser.retour.texte)}</span>
        {glisser.retour.annuler && (
          <button type="button" onClick={glisser.retour.annuler} className="shrink-0 underline">{tr('Annuler')}</button>
        )}
        <button type="button" onClick={glisser.fermerRetour} aria-label={tr('Fermer')} className="shrink-0 p-1 opacity-80 hover:opacity-100">
          <X size={16} strokeWidth={2.2} aria-hidden />
        </button>
      </div>
    )}
    </>
  )
}

/** Vue du mois bureau (planche Agenda-mois) — grille statique du mois de `dayDate` + une
 *  colonne latérale qui montre le jour sélectionné, à la façon de l'écran « Clients » (liste à
 *  gauche, détail à droite). Volontairement DIFFÉRENTE de `MoisV2.tsx` (la couche plein écran à
 *  défilement continu de la PWA) : ce n'est pas le même geste — à la souris, naviguer mois par
 *  mois avec deux flèches est la convention, pas un défilement vertical sans fin fait pour un
 *  pouce. `semainesDuMois`/`compterActifsParJour`/`pointsRendezVous` viennent de `lib/vueMois.ts`,
 *  réutilisés tels quels (même calcul que la PWA, seul l'habillage change). */
function MoisBureauV2({
  dayDate, today, byDate, getUnavail, isFullyUnavailable, jour, actifs, totalPrix, totalRoute,
  onChoisirJour, onChangerMois, onOuvrirRdv,
}: {
  dayDate: Date
  today: Date
  byDate: Map<string, Booking[]>
  getUnavail: (d: Date) => Unavailability | null
  isFullyUnavailable: (u: Unavailability) => boolean
  jour: Booking[]
  actifs: Booking[]
  totalPrix: number
  totalRoute: number | null
  onChoisirJour: (d: Date) => void
  onChangerMois: (delta: number) => void
  onOuvrirRdv: (b: Booking) => void
}) {
  const loc = useLocale()
  const tr = useT()
  const ro = useContext(LectureSeuleCtx)
  const annee = dayDate.getFullYear()
  const mois = dayDate.getMonth()
  const semaines = useMemo(() => semainesDuMois(annee, mois), [annee, mois])
  const compte = useMemo(() => compterActifsParJour(byDate), [byDate])

  return (
    <div className="grid grid-cols-[1fr_320px] items-start gap-4">
      <div className="flex flex-col overflow-hidden rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)]">
        <div className="flex items-center justify-between border-b border-[color:var(--v2-filet)] px-4 py-3">
          <button
            type="button"
            onClick={() => onChangerMois(-1)}
            aria-label={tr('Mois précédent')}
            className="flex h-9 w-9 items-center justify-center text-[color:var(--v2-color-gris)] transition-colors hover:text-[color:var(--v2-color-encre)]"
          >
            <ChevronLeft size={18} strokeWidth={2} />
          </button>
          <span className={`text-[15px] ${corpsFort} capitalize`}>{MOIS[mois]} {annee}</span>
          <button
            type="button"
            onClick={() => onChangerMois(1)}
            aria-label={tr('Mois suivant')}
            className="flex h-9 w-9 items-center justify-center text-[color:var(--v2-color-gris)] transition-colors hover:text-[color:var(--v2-color-encre)]"
          >
            <ChevronRight size={18} strokeWidth={2} />
          </button>
        </div>
        <div className="grid grid-cols-7 border-b border-[color:var(--v2-filet)] text-center">
          {['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'].map(j => (
            <span key={j} className={`py-2 text-[11px] ${corps} text-[color:var(--v2-color-gris)]`}>{j}</span>
          ))}
        </div>
        <div>
          {semaines.map((semaine, i) => (
            <div key={i} className="grid grid-cols-7 border-b border-[color:var(--v2-filet)] last:border-b-0">
              {semaine.map((j, c) => {
                if (!j) {
                  return <span key={c} aria-hidden className="min-h-[72px] border-r border-[color:var(--v2-filet)] last:border-r-0" />
                }
                const conge = getUnavail(j)
                const ferme = conge ? isFullyUnavailable(conge) : false
                const { points, plus } = pointsRendezVous(compte.get(dayKey(j)) ?? 0)
                const estAffiche = isSameDay(j, dayDate)
                const estAujourdhui = isSameDay(j, today)
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => onChoisirJour(j)}
                    aria-current={estAffiche ? 'date' : undefined}
                    aria-label={j.toLocaleDateString(loc, { weekday: 'long', day: 'numeric', month: 'long' }) + (ferme ? tr(', fermé') : conge ? tr(', congé partiel') : '')}
                    className="flex min-h-[72px] flex-col items-center gap-1 border-r border-[color:var(--v2-filet)] py-2 text-center transition-colors last:border-r-0 hover:bg-[color:var(--v2-filet)] motion-reduce:transition-none"
                    style={ferme ? { background: 'color-mix(in srgb, var(--v2-color-ambre) 6%, transparent)' } : undefined}
                  >
                    <span
                      className={`flex h-7 w-7 items-center justify-center rounded-full text-[13px] ${corpsFort} tabular-nums`}
                      style={estAujourdhui
                        ? { background: 'var(--v2-color-accent)', color: 'var(--v2-color-sur-accent)' }
                        : estAffiche
                          ? { background: 'var(--v2-color-encre)', color: 'var(--v2-color-surface)' }
                          : undefined}
                    >
                      {j.getDate()}
                    </span>
                    <span className="flex h-2 items-center gap-[3px]" aria-hidden>
                      {Array.from({ length: points }, (_, k) => (
                        <span key={k} className="h-[5px] w-[5px] rounded-full bg-[color:var(--v2-color-encre)]" />
                      ))}
                      {plus && <span className={`text-[9px] ${corpsFort} text-[color:var(--v2-color-gris)]`}>+</span>}
                      {/* Point ambre du congé, SÉPARÉ des points de rendez-vous (même erreur à ne
                          pas refaire que la première version de cet écran, voir le rapport de la
                          passe) — sinon un jour en congé SANS rendez-vous (congé partiel un jour
                          calme) n'affichait aucun point du tout. Même convention que
                          `MoisV2.tsx` (mobile), `CaseJour`. */}
                      {conge && <span className="h-[5px] w-[5px] rounded-full" style={{ background: 'var(--v2-color-ambre)' }} />}
                    </span>
                    {!ro && estAffiche && actifs.length > 0 && (
                      <span className={`text-[10px] ${corps} text-[color:var(--v2-color-gris)] tabular-nums`}>{totalPrix} €</span>
                    )}
                  </button>
                )
              })}
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-col overflow-hidden rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)]">
        <div className="shrink-0 border-b border-[color:var(--v2-filet)] px-4 py-3">
          <p className={`text-[15px] ${corpsFort} capitalize`}>
            {dayDate.toLocaleDateString(loc, { weekday: 'long', day: 'numeric', month: 'long' })}
          </p>
          <p className={`mt-0.5 text-[12px] ${corps} text-[color:var(--v2-color-gris)] tabular-nums`}>
            {actifs.length} rendez-vous{actifs.length > 0 && !ro ? ` · ${totalPrix} €` : ''}{totalRoute !== null ? tr(' · ~{totalRoute} min de route', { totalRoute }) : ''}
          </p>
        </div>
        <div className="flex-1 overflow-y-auto">
          {jour.length === 0 ? (
            <p className={`px-4 py-6 text-center text-[12.5px] ${corps} text-[color:var(--v2-color-gris)]`}>
              {tr('Aucun rendez-vous ce jour.')}
            </p>
          ) : (
            <ul className="divide-y divide-[color:var(--v2-filet)]">
              {jour.map(b => (
                <li key={b.id}>
                  <LigneRdvBureauV2 booking={b} estompe={b.status === 'cancelled'} selectionnee={false} onOuvrir={() => onOuvrirRdv(b)} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  )
}
