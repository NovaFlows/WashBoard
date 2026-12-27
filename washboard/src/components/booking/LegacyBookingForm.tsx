'use client'

import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import type { Service, ServiceCategory, Availability, BookingFormData } from '@/types'
import { dureeTotale, formatPrice, prixOptions } from '@/lib/pricing'
import { resumeCreneau, resumePrestation } from '@/lib/bookingSummary'
import type { CodePaysChamp } from '@/lib/phoneChamp'
import { limitesCombinees, prestationsChoisies } from '@/lib/plusieursPrestations'
import { trackFunnelStep, type FunnelStep, resolveCampagne, resolveCreation } from '@/lib/funnelTracking'
import { accordPourServeur, evenementPixel } from '@/lib/metaPixel'
import { formulairePrerempli, signalerReservation, trouverPrestation } from '@/lib/integrationSite'
import StepService from './StepService'
import { useDemanderDevis } from './OngletsReservation'
import { separerSurDevis } from '@/lib/surDevis'
import { estAuCentre } from '@/lib/lieuAdapte'
import StepOptions from './StepOptions'
import StepSlot from './LegacyStepSlot'
import StepContact from './StepContact'
import ChampCodePromo from './ChampCodePromo'
import { promotionEffective, type CodeApplique } from '@/lib/codesPromo'
import { useDemandeEnCours } from '@/hooks/useDemandeEnCours'
import { useVerificationRobot } from './useVerificationRobot'
import StepConfirmation from './LegacyStepConfirmation'
import { remisePromotion, type PromotionPublique } from '@/lib/promotion'
import { conditionsAcompte, montantAcompte, moyensPaiement, type AcomptePublic } from '@/lib/acompte'
import type { AcompteDu } from './EncartAcompte'
import type { FideliteDue } from './CarteApresReservation'
import EncartFidelite, { useApercuFidelite } from './EncartFidelite'
import type { CentreAutoPublic } from '@/lib/centreAuto'
import { useT } from '@/components/i18n/I18nProvider'

// Mappe le step réel du formulaire sur le nom d'étape suivi côté analytics
// (voir migration 003 booking_funnel_events).
const FUNNEL_STEP_NAMES: Record<number, FunnelStep> = {
  1: 'prestation',
  2: 'options',
  3: 'creneau',
  4: 'coordonnees',
  5: 'confirmation',
}

type ExistingBooking = { scheduled_at: string; vehicle_count: number | null; selected_addons?: { duration_minutes?: number }[] | null; services: { duration_minutes: number } | null }
type Unavailability  = { id: string; start_date: string; end_date: string; team_members_off?: number | null; start_time?: string | null; end_time?: string | null }

type Props = {
  // Volontairement PAS le `Washer` complet.
  //
  // Next.js sérialise dans le HTML toutes les props qui franchissent la
  // frontière serveur→client, utilisées ou non. Passer l'objet entier publiait
  // donc `google_refresh_token`, `stripe_customer_id` et `user_id` dans le
  // code source de chaque page de réservation — lisible par un simple
  // « Afficher le code source » (constaté le 2026-09-05 : le
  // `stripe_customer_id` y était en clair).
  //
  // Ce type liste ce dont le formulaire a réellement besoin, et rien d'autre.
  // Y ajouter un champ doit rester un geste conscient.
  washer: WasherPublic
  services: Service[]
  categories: ServiceCategory[]
  availabilities: Availability[]
  /** Disponibilités fournies directement, au lieu d'être chargées depuis la
   *  base : réservé aux démonstrations et aux captures, qui tournent sur un
   *  laveur fictif absent de la base. En production, on ne les passe pas. */
  disponibilites?: Disponibilites
  accent?: string
  /** Promotion en cours, s'il y en a une (lib/promotion.ts). */
  promotion?: PromotionPublique | null
  /** Acompte demandé par le laveur, s'il en demande un (lib/acompte.ts). */
  acompte?: AcomptePublic | null
  /** Le laveur propose une carte de fidélité (lib/fidelite.ts, EncartFidelite). */
  fideliteProposee?: boolean
  /** Centre auto du laveur (lib/centreAuto.ts) ; absent = à domicile seulement. */
  centreAuto?: CentreAutoPublic | null
  /** Prestation demandée par l'adresse (`?prestation=`), identifiant ou nom : elle arrive déjà cochée (lib/integrationSite.ts). */
  prestationDemandee?: string | null
}

/** Rendez-vous à venir et congés, chargés à la demande.
 *
 *  Ils arrivaient autrefois en props, lus par la page à chaque visite. Comme
 *  ils ne servent qu'à l'étape des créneaux et que la plupart des visiteurs
 *  n'y arrivent jamais, ils sont désormais demandés au premier geste du
 *  visiteur — donc bien avant qu'il en ait besoin, et jamais pour quelqu'un
 *  qui ne fait que passer. */
type Disponibilites = { bookings: ExistingBooking[]; unavailabilities: Unavailability[] }

/** Les seuls champs du laveur qui ont le droit d'atteindre le navigateur. */
export type WasherPublic = {
  id: string
  name: string
  /** Seul le fait qu'une adresse de départ existe sert ici : l'adresse elle-même reste côté serveur. */
  adresse_de_base_renseignee: boolean
  team_size: number | null
  travel_fee_mode: 'base' | 'previous'
  travel_fee_tiers: { max_minutes?: number; max_km?: number; fee: number }[] | null
  /** Le laveur accepte-t-il qu'on réserve pour aujourd'hui ? Sans ce champ,
   *  StepSlot retombe sur son défaut (à partir de demain) — jamais sur
   *  « oui » par erreur. */
  reservation_jour_meme?: boolean
  /** Fuseau du laveur (lib/fuseaux.ts) ; absent = Paris. */
  fuseau?: string
  /** Le véhicule choisi apparaît en 3D (réglage du laveur, affiché par défaut). */
  silhouettes_vehicules?: boolean
  /** Le véhicule choisi apparaît dans ses vraies couleurs (sinon grisé). */
  silhouettes_couleur?: boolean
  /** Le laveur (offre Pro) garde les coordonnées des demandes non terminées : annoncé au visiteur, envoyé au serveur. */
  suivi_demandes?: boolean
  /** Le laveur a au moins un code promo en cours : on montre « J'ai un code promo » (lib/codesPromo.ts). */
  codes_promo?: boolean
  /** Indicatif proposé au client : le pays du laveur, calculé côté serveur (son numéro ne part pas au navigateur). */
  indicatif_defaut?: CodePaysChamp
  /** Le client peut cumuler plusieurs prestations (lib/plusieursPrestations.ts). */
  plusieurs_prestations?: boolean
  /** Réglage du laveur : « Trouvez votre voiture » (marque puis modèle). Éteint par défaut. */
  recherche_voiture?: boolean
  /** À prévoir sur place (prise électrique, point d'eau). */
  besoin_prise?: boolean
  besoin_eau?: boolean
  /** Page « proposition » : construite pour un laveur qui n'a pas encore de
   *  compte, pour qu'il voie son outil avant de s'inscrire. Elle se parcourt
   *  entièrement mais ne prend aucune réservation — publier un lien réservable
   *  au nom de quelqu'un qui n'a rien demandé l'engagerait sur des rendez-vous
   *  qu'il n'a jamais acceptés. */
  is_preview?: boolean
  /** Informations de facturation complètes : un booléen, jamais le SIRET ni
   *  l'adresse eux-mêmes, qui n'ont rien à faire dans la page publique. */
  facturation_prete?: boolean
  /** Le laveur peut recevoir des clients PROFESSIONNELS : fiche société,
   *  facture, suivi. L'offre gratuite ne l'a pas, l'onglet ne s'affiche donc
   *  pas — plutôt que de le montrer barré, ce qui ferait porter au CLIENT le
   *  refus d'une limite qui n'est pas la sienne. */
  clients_pro?: boolean
  /** Un récapitulatif à relire avant de confirmer (lib/recapReservation.ts). */
  // (les autres champs de `Washer` n'ont rien a faire dans le navigateur)
}

export type FormState = Partial<BookingFormData>

// step 1 = Prestation, 2 = Options (si dispo), 3 = Créneau, 4 = Coordonnées, 5 = Confirmation
export default function LegacyBookingForm({ washer, services: catalogue, categories, availabilities, disponibilites, accent = '#2563eb', promotion = null, acompte = null, fideliteProposee = false, centreAuto = null, prestationDemandee = null }: Props) {
  const tr = useT()
  // Laveur qui propose le devis en ligne : ce qui n'a pas de prix ne se réserve pas, un bouton mène à l'onglet devis (voir BookingForm).
  const demanderDevis = useDemanderDevis()
  const { reservables: services, surDevis } = useMemo(
    () => demanderDevis ? separerSurDevis(catalogue) : { reservables: catalogue, surDevis: [] },
    [catalogue, demanderDevis],
  )
  const [step, setStep] = useState(1)
  const [form, setForm] = useState<FormState>(() => formulairePrerempli(trouverPrestation(services, prestationDemandee), categories))
  // Code promo accepté par le serveur et téléphone tapé (le code ne sert qu'une fois par numéro).
  const [codeApplique, setCodeApplique] = useState<CodeApplique | null>(null)
  const [telephoneSaisi, setTelephoneSaisi] = useState('')
  const [bookingId, setBookingId] = useState<string | null>(null)
  const [jeton, setJeton] = useState<string | null>(null)
  const [acompteDu, setAcompteDu] = useState<AcompteDu | null>(null)
  const [fideliteDue, setFideliteDue] = useState<FideliteDue | null>(null)
  // Total estimé, pour annoncer l'acompte avant la réservation : même calcul que le
  // récapitulatif final (promotion et créneau avantageux déduits, déplacement compris).
  // La promotion en cours ou le code tapé, selon la plus avantageuse (lib/codesPromo.ts) : jamais les deux.
  const promotionAppliquee = promotionEffective(promotion, codeApplique, form.service_id, form.booked_price ?? 0)
  const remisePromo = remisePromotion(promotionAppliquee, form.service_id, form.booked_price ?? 0)
  const optionsEstimees = (form.selected_addons ?? []).reduce((t, a) => t + Number(a.price ?? 0), 0)
  const prixOptionsApresPromo = Math.max(0, optionsEstimees - Math.max(0, remisePromo - Math.max(0, (form.booked_price ?? 0) - optionsEstimees)))
  const prixPrestation = Math.max(0, (form.booked_price ?? 0) - optionsEstimees - remisePromo)
  const deplacement = form.travel_fee ?? 0
  // Carte de fidélité : cherchée à partir des coordonnées tapées (voir BookingForm).
  const { apercu: apercuFidelite, verifier: verifierFidelite } = useApercuFidelite(washer.id, fideliteProposee)
  const garderDemande = useDemandeEnCours(washer.id, washer.suivi_demandes === true, { service_id: form.service_id, scheduled_at: form.scheduled_at, adresse: form.address })
  const surCoordonnees = useCallback((email: string, telephone: string, nom: string) => {
    garderDemande(email, telephone, nom)
    setTelephoneSaisi(telephone)
    return verifierFidelite(email, telephone, { prestation: prixPrestation, options: prixOptionsApresPromo, deplacement })
  }, [garderDemande, verifierFidelite, prixPrestation, prixOptionsApresPromo, deplacement])
  const remiseFidelite = form.service_id && apercuFidelite && apercuFidelite.disponibles > 0 ? apercuFidelite.remise : 0
  const avantFidelite = (form.booked_price ?? 0) - remisePromo + deplacement - (form.is_smart_slot ? Number(form.smart_discount ?? 0) : 0)
  const totalEstime = Math.max(0, avantFidelite - remiseFidelite)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const robot = useVerificationRobot()
  const [dispos, setDispos] = useState<Disponibilites | null>(disponibilites ?? null)
  const [disposEnEchec, setDisposEnEchec] = useState(false)
  const disposDemandees = useRef(!!disponibilites)

  /** Une seule fois par page, sauf après un échec où l'on autorise un nouvel
   *  essai. Ne jamais retomber sur des listes vides : le formulaire afficherait
   *  tous les créneaux libres et ignorerait les congés. */
  const chargerDispos = useCallback(() => {
    if (disposDemandees.current) return
    disposDemandees.current = true
    setDisposEnEchec(false)
    fetch(`/api/booking-availability?washer_id=${washer.id}`)
      .then(r => r.ok ? r.json() : Promise.reject(new Error(String(r.status))))
      .then((d: Partial<Disponibilites>) => setDispos({
        bookings: d.bookings ?? [],
        unavailabilities: d.unavailabilities ?? [],
      }))
      .catch(() => { disposDemandees.current = false; setDisposEnEchec(true) })
  }, [washer.id])

  // Filet : si le visiteur arrive à l'étape des créneaux sans avoir déclenché
  // le chargement (clavier, lecteur d'écran, navigation inattendue), on le
  // lance ici plutôt que de le laisser devant un écran qui n'avance pas.
  useEffect(() => { if (step >= 2) chargerDispos() }, [step, chargerDispos])

  const selectedService = services.find(s => s.id === form.service_id)
  // Lieu, centres et heures : ceux de TOUTES les prestations choisies, pas seulement de la première.
  const limitesPrestations = limitesCombinees(
    prestationsChoisies(form.service_id, form.vehicles_detail).flatMap(id => services.find(s => s.id === id) ?? []),
  )
  const hasAddons = (selectedService?.addons ?? []).length > 0

  // Un événement par étape franchie, y compris à l'arrivée sur la page
  // (step === 1 dès le montage). Ne bloque jamais le parcours si ça échoue.
  useEffect(() => {
    trackFunnelStep(washer.id, FUNNEL_STEP_NAMES[step])
  }, [step, washer.id])

  // ── Pixel Meta : « réservation commencée » ────────────────────────────────
  //
  // À la DEUXIÈME étape, pas à l'arrivée sur la page. Arriver n'est pas
  // commencer : le PageView couvre déjà la visite, et envoyer
  // InitiateCheckout dès le montage rendrait les deux événements identiques —
  // Meta optimiserait alors pour des gens qui ouvrent la page et repartent.
  //
  // `evenementPixel` ne fait rien s'il n'y a pas de Pixel chargé, c'est-à-dire
  // si le laveur n'en a pas déclaré ou si le visiteur a refusé. Ce composant
  // n'a donc rien à vérifier.
  const checkoutEnvoye = useRef(false)
  useEffect(() => {
    if (step < 2 || checkoutEnvoye.current) return
    checkoutEnvoye.current = true
    evenementPixel('InitiateCheckout')
  }, [step])

  // Stepper : 4 étapes si options dispo, 3 sinon
  const STEPS = hasAddons
    ? ['Prestation', 'Options', tr('Créneau'), tr('Coordonnées')]
    : ['Prestation', tr('Créneau'), tr('Coordonnées')]

  // Mappe le step réel sur la position dans le stepper
  function stepperPos(s: number): number {
    if (hasAddons) return s
    if (s === 1) return 1
    if (s === 3) return 2
    if (s === 4) return 3
    return s
  }

  const sp = stepperPos(step)

  /** L'inverse de `stepperPos` : d'une position affichée vers l'étape réelle.
   *  Sert aux libellés cliquables de la barre d'étapes. */
  function stepDepuisPos(pos: number): number {
    if (hasAddons) return pos
    if (pos === 2) return 3
    if (pos === 3) return 4
    return pos
  }

  function updateForm(data: Partial<BookingFormData>) {
    setForm(prev => ({ ...prev, ...data }))
  }

  async function submitBooking(contactData: Pick<BookingFormData, 'client_name' | 'client_email' | 'client_phone'> & { notes?: string; hp?: string; acompte_accepte?: boolean }) {
    setLoading(true)
    setError(null)
    if (contactData.notes) updateForm({ notes: contactData.notes })
    const payload = {
      ...form,
      ...contactData,
      washer_id:      washer.id,
      is_smart_slot:  form.is_smart_slot ?? false,
      smart_discount: form.smart_discount ?? 0,
      // Le serveur contrôle le code et recalcule le prix ; il refuse un code qui ne vaut pas.
      ...(codeApplique ? { code_promo: codeApplique.code } : {}),
      // L'origine est figée ICI, au moment de la réservation, et jamais
      // recalculée ensuite. C'est ce qui permet de dire plus tard combien
      // d'argent une campagne a rapporté — les événements de visite, eux, ne
      // portent aucun prix et sont purgés à treize mois.
      utm_campaign:   resolveCampagne(typeof window === 'undefined' ? '' : window.location.search),
      utm_content:    resolveCreation(typeof window === 'undefined' ? '' : window.location.search),
    }
    try {
      // API Conversions de Meta : seulement si le visiteur l'a accepté. Même numéro côté pixel, plus bas.
      const accordMeta = accordPourServeur()
      Object.assign(payload, await robot.preuves(), accordMeta ? { meta_accord: accordMeta } : {})
      const res = await fetch('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error ?? tr('Erreur lors de la réservation'))
      setBookingId(json.data.id)
      setJeton(json.data.jeton ?? null)
      // Montant recalculé par le serveur, jamais repris du formulaire.
      setAcompteDu(json.data.acompte ?? null)
      setFideliteDue(json.data.fidelite ?? null)
      setStep(5)

      // ── Pixel Meta : « réservation confirmée » ──────────────────────────
      //
      // Le montant vient de la RÉPONSE du serveur, jamais du formulaire : le
      // prix envoyé par le client est délibérément ignoré à l'enregistrement
      // (voir api/bookings), et remonter à Meta un montant que WashBoard n'a
      // pas retenu fausserait l'optimisation du laveur sur toutes ses
      // campagnes.
      //
      // Appelé APRÈS l'affichage de la confirmation : un échec de mesure ne
      // doit jamais retarder ce que le client attend.
      const montant = Number(json.data?.booked_price)
      signalerReservation({ id: json.data.id, prestation: selectedService?.name ?? null, debut: form.scheduled_at ?? null, montant: Number.isFinite(montant) ? montant : null })
      evenementPixel('Schedule', undefined, accordMeta?.evenement)
      evenementPixel('Purchase', {
        currency: 'EUR',
        value: Number.isFinite(montant) && montant > 0 ? montant : undefined,
      }, accordMeta?.evenement)
    } catch (e) {
      setError(e instanceof Error ? e.message : tr('Une erreur est survenue'))
    } finally {
      robot.apresEnvoi()
      setLoading(false)
    }
  }

  const estProposition = washer.is_preview === true

  return (
    <div
      className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden"
      // Au premier geste sur le formulaire — bien avant l'étape des créneaux,
      // qui demande encore de choisir une prestation. Le temps que le visiteur
      // clique, les disponibilités sont là : il ne voit aucune attente. Celui
      // qui ne touche à rien (la grande majorité) ne déclenche aucune lecture.
      onPointerDown={chargerDispos}
      onKeyDown={chargerDispos}
    >
      {/* Annoncé d'emblée, et pas seulement à la dernière étape : un visiteur
          qui parcourt trois écrans en croyant réserver, puis découvre que non,
          est un client perdu pour le laveur. */}
      {estProposition && (
        <div className="bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-b border-amber-200 dark:border-amber-800 px-4 sm:px-6 py-3 text-sm">
          <p className="font-bold">{tr('Aperçu — cette page n’est pas encore active')}</p>
          <p className="text-xs mt-0.5 leading-relaxed">{tr('Elle montre à quoi ressemblerait la page de réservation de {name}. Aucune réservation ne peut être enregistrée pour l’instant.', { name: washer.name })}</p>
        </div>
      )}
      {step < 5 && (
        <div className="px-4 sm:px-6 pt-5 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-start w-full">
            {STEPS.map((label, i) => {
              const n = i + 1
              const done = sp > n
              const active = sp === n
              return (
                <div key={n} className={`flex items-start ${n < STEPS.length ? 'flex-1' : ''}`}>
                  {/* Une étape déjà franchie ramène directement à sa section.
                      Les suivantes restent inertes : on ne saute pas une étape
                      qu'on n'a pas remplie. */}
                  <button
                    type="button"
                    onClick={() => { if (done) setStep(stepDepuisPos(n)) }}
                    disabled={!done}
                    aria-current={active ? 'step' : undefined}
                    aria-label={done ? tr('Revenir à l\'étape {label}', { label }) : label}
                    className={`flex flex-col items-center gap-1 shrink-0 rounded-lg px-1 py-0.5 transition-opacity ${
                      done ? 'cursor-pointer hover:opacity-70' : 'cursor-default'
                    }`}
                  >
                    <div
                      className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-all ${
                        done ? 'bg-emerald-500 text-white' :
                        active ? 'text-white' :
                        'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500'
                      }`}
                      style={active ? { backgroundColor: accent } : undefined}
                    >
                      {done ? (
                        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M5 13l4 4L19 7"/>
                        </svg>
                      ) : n}
                    </div>
                    <span className={`text-[11px] font-medium text-center leading-tight ${
                      active ? 'text-slate-900 dark:text-slate-100' :
                      done ? 'text-emerald-600 dark:text-emerald-400' :
                      'text-slate-400 dark:text-slate-500'
                    }`}>{label}</span>
                  </button>
                  {n < STEPS.length && (
                    <div className={`flex-1 h-px mt-3.5 mx-1 transition-colors ${done ? 'bg-emerald-400' : 'bg-slate-200 dark:bg-slate-700'}`} />
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}

      <div className="p-6">
        {step === 1 && (
          <StepService
            services={services}
            surDevis={surDevis}
            onDevis={demanderDevis}
            categories={categories}
            factureApresPrestation={washer.facturation_prete === true}
            clientsProAutorises={washer.clients_pro !== false}
            vehicule3D={washer.silhouettes_vehicules !== false}
            plusieurs={washer.plusieurs_prestations === true}
            couleurSilhouette={washer.silhouettes_couleur === true}
            rechercheVoiture={washer.recherche_voiture === true}
            auCentre={estAuCentre(centreAuto, form.lieu)}
            categorieDemandee={trouverPrestation(catalogue, prestationDemandee)?.category_id}
            selected={{ service_id: form.service_id, vehicle_type: form.vehicle_type }}
            onNext={(data) => {
              // Revenir ici d'un clic sur la barre d'étapes refait le panier : les options de
              // l'ancienne prestation ne doivent pas fausser le prix ni la durée. Les options de l'étape suivante repartent de zéro ; seules restent, dans les
              // véhicules, les prestations ajoutées (lib/plusieursPrestations.ts).
              updateForm({ ...data, selected_addons: (data.vehicles_detail ?? []).flatMap(v => v.addons ?? []) })
              const svc = services.find(s => s.id === data.service_id)
              setStep((svc?.addons ?? []).length > 0 ? 2 : 3)
            }}
            accent={accent}
          />
        )}
        {step === 2 && selectedService && (
          <StepOptions
            service={selectedService}
            vehicules={form.vehicles_detail ?? []}
            // Prix des véhicules seuls : StepOptions y ajoute lui-même toutes les options, y compris
            // les prestations ajoutées, déjà comprises dans `booked_price` à l'étape précédente.
            basePrice={(form.booked_price ?? selectedService.price) - prixOptions(form.vehicles_detail, null)}
            baseDuration={selectedService.duration_minutes}
            onNext={(data) => { updateForm(data); setStep(3) }}
            onBack={() => setStep(1)}
            accent={accent}
          />
        )}
        {/* Tant que les disponibilités ne sont pas là, StepSlot n'est pas monté
            du tout : avec des listes vides il montrerait tous les créneaux
            libres et les congés comme travaillés. Mieux vaut une seconde
            d'attente qu'une double réservation. En pratique l'attente est
            invisible, le chargement ayant démarré au premier geste. */}
        {step === 3 && !dispos && (
          <div className="py-10 text-center">
            {disposEnEchec ? (
              <>
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {tr('Impossible d’afficher les disponibilités')}
                </p>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 mb-5">
                  {tr('Vérifiez votre connexion : nous préférons ne rien proposer plutôt qu’un horaire déjà pris.')}
                </p>
                <div className="flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => setStep(hasAddons ? 2 : 1)}
                    className="px-4 py-2 rounded-lg text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    {tr('Retour')}
                  </button>
                  <button
                    type="button"
                    onClick={chargerDispos}
                    className="px-4 py-2 rounded-lg text-sm font-bold text-white"
                    style={{ backgroundColor: accent }}
                  >
                    {tr('Réessayer')}
                  </button>
                </div>
              </>
            ) : (
              <p className="text-sm text-slate-500 dark:text-slate-400" role="status">
                {tr('Recherche des créneaux disponibles…')}
              </p>
            )}
          </div>
        )}
        {step === 3 && dispos && (
          <StepSlot
            availabilities={availabilities}
            existingBookings={dispos.bookings}
            unavailabilities={dispos.unavailabilities}
            teamSize={washer.team_size ?? 1}
            besoinPrise={washer.besoin_prise === true}
            besoinEau={washer.besoin_eau === true}
            // Règle unique, qui sait lire les deux formes : options rattachées
            // à chaque véhicule, ou liste commune des anciennes réservations.
            serviceDuration={dureeTotale(
              services.find(s => s.id === form.service_id)?.duration_minutes ?? 60,
              form.vehicles_detail,
              form.selected_addons,
              form.vehicle_count,
            )}
            servicePrice={form.booked_price ?? services.find(s => s.id === form.service_id)?.price ?? 0}
            washerId={washer.id}
            hasTravelFee={(washer.travel_fee_tiers ?? []).length > 0 && washer.adresse_de_base_renseignee}
            travelFeeMode={washer.travel_fee_mode ?? 'base'}
            reservationJourMeme={washer.reservation_jour_meme === true}
            fuseau={washer.fuseau}
            centre={centreAuto}
            lieuPrestation={limitesPrestations?.lieu ?? selectedService?.lieu_restreint}
            heuresPrestation={limitesPrestations?.heures ?? selectedService?.heures_debut}
            centresPrestation={limitesPrestations?.centres ?? selectedService?.centres_ids}
            onNext={(data) => { updateForm(data); setStep(4) }}
            onBack={() => setStep(hasAddons ? 2 : 1)}
            accent={accent}
          />
        )}
        {/* Sur une proposition, on s'arrête AVANT le formulaire de contact.
            Le visiteur a vu les prestations, les tarifs et les créneaux —
            c'est tout l'intérêt de la démonstration. Lui demander ensuite son
            nom, son téléphone et son adresse collecterait des données
            personnelles pour un laveur qui n'a rien accepté, et pour un
            rendez-vous qui n'existera jamais. */}
        {step === 4 && estProposition && (
          <div className="text-center py-4">
            <div className="w-12 h-12 rounded-full bg-amber-100 dark:bg-amber-500/15 flex items-center justify-center mx-auto mb-4">
              <svg className="w-6 h-6 text-amber-600 dark:text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>
            </div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 mb-2">
              {tr('Voilà à quoi ressemblerait votre page')}
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-sm mx-auto mb-6">
              {tr('Vos prestations, vos tarifs et vos horaires y sont déjà. Activez-la pour que vos clients puissent réserver et que les rendez-vous tombent dans votre agenda.')}
            </p>
            <a
              href="/signup"
              className="inline-block px-6 py-3 text-white text-sm font-semibold rounded-xl transition-opacity hover:opacity-90"
              style={{ backgroundColor: accent }}
            >
              {tr('Activer ma page — 14 jours offerts')}
            </a>
            <p className="text-xs text-slate-400 dark:text-slate-500 mt-3">{tr('Sans carte bancaire')}</p>
            <button
              onClick={() => setStep(3)}
              className="block mx-auto mt-5 text-sm text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              {tr('← Revenir aux créneaux')}
            </button>
          </div>
        )}
        {step === 4 && !estProposition && (
          <StepContact
            indicatifDefaut={washer.indicatif_defaut}
            isProfessional={form.is_professional ?? false}
            loading={loading}
            error={error}
            onSubmit={submitBooking}
            verification={robot.zone}
            onBack={() => setStep(3)}
            onCoordonnees={surCoordonnees}
            recap={[
              { titre: tr('Prestation'), valeur: resumePrestation(form, services) },
              { titre: tr('Date et lieu'), valeur: resumeCreneau(form, washer.fuseau) },
              { titre: tr('Total estimé'), valeur: formatPrice(totalEstime) },
            ]}
            suiviDemande={washer.suivi_demandes === true}
            fidelite={apercuFidelite ? <EncartFidelite apercu={apercuFidelite} total={avantFidelite} /> : null}
            codePromo={washer.codes_promo === true && form.service_id ? <ChampCodePromo washerId={washer.id} serviceId={form.service_id} prix={form.booked_price ?? 0} telephone={telephoneSaisi} applique={codeApplique} onChange={setCodeApplique} /> : null}
            acompte={acompte && form.service_id ? { montant: montantAcompte(acompte, totalEstime), conditions: conditionsAcompte(acompte), moyens: moyensPaiement(acompte) } : null}
            accent={accent}
          />
        )}
        {step === 5 && (
          <StepConfirmation
            washerName={washer.name}
            bookingId={bookingId!}
            jeton={jeton}
            form={form}
            services={services}
            promotion={promotionAppliquee}
            acompte={acompteDu}
            accent={accent}
            fidelite={fideliteDue}
            washerId={washer.id}
          />
        )}
      </div>
    </div>
  )
}
