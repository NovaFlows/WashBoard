'use client'

import { useMemo, useState, useRef, useEffect } from 'react'
import { Clock, Check, User, Building2 } from 'lucide-react'
import type { Service, ServiceCategory, VehicleItem } from '@/types'
import { vehiclePrice, minVehiclePrice, hasPriceOverrides } from '@/lib/pricing'
import { hex } from '@/lib/colorUtils'
import { silhouettePour } from '@/lib/silhouettesVehicules'
import { VEHICLE_LABELS } from '@/lib/vehicle-labels'
import { sansChoixDeType } from '@/lib/prestation'
import { appliquerPrestations, basculerPrestation, MAX_PRESTATIONS, prestationsCompatibles, typesCommuns } from '@/lib/plusieursPrestations'
import MentionLieuAdapte from './MentionLieuAdapte'
import ChoixVoiture from './ChoixVoiture'
import { listeUtile } from '@/lib/voitures'
import SilhouetteVehicule3D, { ApparitionVehicule, prechargerSilhouettes } from './SilhouetteVehicule3D'
import { useT } from '@/components/i18n/I18nProvider'

type Props = {
  services: Service[]
  /** Prestations (ou seulement certains de leurs types) sans prix : elles se demandent, elles ne se réservent pas (lib/surDevis.ts). */
  surDevis?: Service[]
  /** Ouvre « Demander un devis » avec cette catégorie déjà cochée. */
  onDevis?: ((objet: string | null) => void) | null
  categories: ServiceCategory[]
  selected: { service_id?: string; vehicle_type?: string }
  /** Catégorie de la prestation demandée par l'adresse : son onglet s'ouvre, même si elle est sur devis. */
  categorieDemandee?: string | null
  /** Le laveur a rempli ses informations de facturation : une vraie facture
   *  sera émise après la prestation. Sinon, le client pro ne recevra qu'un
   *  récapitulatif — on ne lui promet pas une facture qui ne viendra pas. */
  factureApresPrestation?: boolean
  /** Le laveur accepte les clients professionnels. Faux sur l'offre gratuite :
   *  la bascule Particulier / Professionnel disparaît alors entièrement. */
  clientsProAutorises?: boolean
  onNext: (data: { service_id: string; vehicle_type: string; vehicle_count: number; booked_price: number; is_professional: boolean; vehicles_detail?: VehicleItem[] }) => void
  accent?: string
  /** Le véhicule choisi apparaît en 3D — réglage du laveur, affiché par défaut. */
  vehicule3D?: boolean
  /** Rendez-vous au local du laveur : la mention « lieu adapté » n'a plus lieu d'être. */
  auCentre?: boolean
  /** Le laveur laisse cumuler plusieurs prestations (lib/plusieursPrestations.ts). */
  plusieurs?: boolean
  /** Le véhicule choisi apparaît dans ses couleurs d'origine ; sinon grisé (par défaut). */
  couleurSilhouette?: boolean
  /** Le laveur a activé « Trouvez votre voiture » (marque puis modèle). */
  rechercheVoiture?: boolean
}

// Images pour les types « voiture » historiques (résolus par id de type).
// Les fichiers `-192.png` sont les originaux (500 px) réduits à 192 px : la vignette s'affiche
// dans une boîte de 48 px, soit 192 px sur un écran à densité 4. Les originaux restent en place.
const VEHICLE_IMAGES: Record<string, string> = {
  citadine_2p: '/vehicles/citadine_2p-192.png',
  citadine:    '/vehicles/citadine-192.png',
  berline:     '/vehicles/berline-192.png',
  SUV:         '/vehicles/suv-192.png',
  monospace:   '/vehicles/monospace-192.png',
  '7places':   '/vehicles/monospace-192.png',
  utilitaire:  '/vehicles/utilitaire-192.png',
  velo:        '/vehicles/bike.svg',
}

const UNCATEGORIZED = '__none__'
const AUCUNE: Service[] = []

export default function StepService({ services, surDevis = AUCUNE, onDevis = null, categories, selected, categorieDemandee, factureApresPrestation = false, clientsProAutorises = true, onNext, accent = '#2563eb', vehicule3D = true, auCentre = false, plusieurs = false, couleurSilhouette = false, rechercheVoiture = false }: Props) {
  const tr = useT()
  const [isPro,     setIsPro]     = useState(false)
  // Les prestations cochées : la première est celle de la réservation (une seule hors option « plusieurs »).
  const [serviceIds, setServiceIds] = useState<string[]>(() => selected.service_id ? [selected.service_id] : [])
  const serviceId = serviceIds[0] ?? ''
  // Panier : un compteur par type (permet de mélanger les types)
  const [basket,    setBasket]    = useState<Record<string, number>>({})
  // Modèle (texte libre) par véhicule : un tableau par type, aligné sur le compteur
  const [models,    setModels]    = useState<Record<string, string[]>>({})
  // Le dernier véhicule ajouté au panier : son image 3D s'anime (2026-10-18).
  const [dernier,   setDernier]   = useState<string | null>(null)
  const imagesProposees = !vehicule3D ? '' : [...new Set(services.flatMap(sv => sv.vehicle_types.map(t => silhouettePour(t, typeInfo(sv, t).name, couleurSilhouette)))
    .filter((u): u is string => !!u))].join('|')
  useEffect(() => { if (imagesProposees) prechargerSilhouettes(imagesProposees.split('|')) }, [imagesProposees])

  // Onglets : seules les catégories qui ont au moins une prestation.
  const tabs = useMemo(() => {
    const toutes = [...services, ...surDevis]
    const list = categories
      .filter(c => toutes.some(s => s.category_id === c.id))
      .map(c => ({ id: c.id, name: c.name }))
    const hasUncategorized = toutes.some(s => !s.category_id || !categories.some(c => c.id === s.category_id))
    if (hasUncategorized) list.push({ id: UNCATEGORIZED, name: list.length > 0 ? 'Autres' : 'Prestations' })
    return list
  }, [categories, services, surDevis])

  const [activeTab, setActiveTab] = useState(() => {
    // Une prestation déjà choisie (retour d'une étape suivante, ou demandée par l'adresse) rouvre son onglet, pas le premier.
    const choisie = services.find(s => s.id === selected.service_id)
    const voulue = choisie ? choisie.category_id ?? UNCATEGORIZED : categorieDemandee
    return tabs.find(o => o.id === voulue)?.id ?? tabs[0]?.id ?? ''
  })

  const [visibleServices, demandables] = useMemo(() => [services, surDevis].map(liste => {
    if (!activeTab) return liste
    if (activeTab === UNCATEGORIZED)
      return liste.filter(s => !s.category_id || !categories.some(c => c.id === s.category_id))
    return liste.filter(s => s.category_id === activeTab)
  }), [services, surDevis, categories, activeTab])
  const faireDevis = () => onDevis?.(categories.find(c => c.id === activeTab)?.name ?? null)

  const selectedService = services.find(s => s.id === serviceId)
  const selectedServices = serviceIds.map(id => services.find(s => s.id === id)).filter((s): s is Service => !!s)
  // Types que TOUTES les prestations cochées proposent (une seule : les siens).
  const typesDispo = plusieurs ? typesCommuns(selectedServices) : selectedService?.vehicle_types ?? []
  /** Prix d'un véhicule de ce type : la somme des prestations cochées. */
  const prixUnite = (type: string) => selectedServices.reduce((sum, s) => sum + vehiclePrice(s, type), 0)

  // Sur téléphone, la liste des prestations remplit l'écran : le choix du
  // véhicule se trouve dessous, hors de vue. Rien n'indique qu'il faut faire
  // défiler, et le client peut croire qu'il a terminé. On l'y amène donc.
  //
  // Seulement sur téléphone : sur un écran large, les deux blocs sont déjà
  // visibles ensemble, et un déplacement serait gratuit — donc désagréable.
  //
  // Et seulement sur un CHANGEMENT de prestation : à l'arrivée sur l'étape,
  // notamment en revenant depuis la barre d'étapes, la page ne doit pas sauter
  // toute seule.
  const sectionTypes = useRef<HTMLDivElement>(null)
  const premierRendu = useRef(true)

  useEffect(() => {
    if (premierRendu.current) {
      premierRendu.current = false
      return
    }
    if (!serviceId || !sectionTypes.current) return
    if (!window.matchMedia('(max-width: 639px)').matches) return
    const doux = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    sectionTypes.current.scrollIntoView({ behavior: doux ? 'smooth' : 'auto', block: 'start' })
  }, [serviceId])

  // Résout le nom (et l'image éventuelle) d'un type pour la prestation sélectionnée.
  function typeInfo(service: Service, typeId: string): { name: string; img?: string } {
    const cat = categories.find(c => c.id === service.category_id)
    const t = cat?.types.find(tt => tt.id === typeId)
    return { name: t?.name ?? VEHICLE_LABELS[typeId] ?? typeId, img: VEHICLE_IMAGES[typeId] }
  }

  const basketCount = Object.values(basket).reduce((sum, c) => sum + c, 0)
  const basketTotal = selectedService
    ? Object.entries(basket).reduce((sum, [type, count]) => sum + prixUnite(type) * count, 0)
    : 0

  // Types standards (véhicules) = slugs lisibles ; types custom dashboard = UUIDs
  function isVehicleType(typeId: string): boolean {
    return !/^[0-9a-f]{8}-[0-9a-f]{4}-/.test(typeId)
  }

  const hasVehicleInBasket = Object.keys(basket).some(isVehicleType)

  // Le modèle est obligatoire uniquement pour les véhicules (pas les canapes, téléphones, etc.)
  const allModelsFilled = Object.entries(basket).every(([type, count]) => {
    if (!isVehicleType(type)) return true
    const arr = models[type] ?? []
    return Array.from({ length: count }).every((_, i) => (arr[i] ?? '').trim().length > 0)
  })
  const canContinue = !!serviceId && basketCount > 0 && allModelsFilled

  function selectTab(id: string) {
    setActiveTab(id)
    setServiceIds([])
    setBasket({})
    setModels({})
    setDernier(null)
  }

  function setVehicleCount(type: string, count: number) {
    const clamped = Math.min(99, Math.max(0, count))
    if (clamped > (basket[type] ?? 0)) setDernier(type)
    setBasket(prev => {
      if (clamped <= 0) { const next = { ...prev }; delete next[type]; return next }
      return { ...prev, [type]: clamped }
    })
    // Aligne le tableau des modèles sur le nouveau compteur
    setModels(prev => {
      if (clamped <= 0) { const next = { ...prev }; delete next[type]; return next }
      const arr = [...(prev[type] ?? [])]
      while (arr.length < clamped) arr.push('')
      arr.length = clamped
      return { ...prev, [type]: arr }
    })
  }

  function setModel(type: string, index: number, value: string) {
    setModels(prev => {
      const arr = [...(prev[type] ?? [])]
      arr[index] = value
      return { ...prev, [type]: arr }
    })
  }

  function handleNext() {
    if (!canContinue || !selectedService) return
    // Un exemplaire par véhicule, et non une ligne par type.
    //
    // Deux citadines deviennent deux entrées distinctes, chacune avec son
    // modèle (« Clio grise », « 208 noire »). C'est ce qui permet, à l'étape
    // suivante, de cocher le nettoyage de vomi sur une seule des deux — avant,
    // une option choisie s'appliquait d'office à toutes les voitures.
    const exemplaires: VehicleItem[] = Object.entries(basket)
      .filter(([, c]) => c > 0)
      .flatMap(([type, count]) =>
        Array.from({ length: count }, (_, i) => ({
          type,
          count: 1,
          unit_price: vehiclePrice(selectedService, type),
          label: typeInfo(selectedService, type).name,
          models: [(models[type]?.[i] ?? '').trim()],
        })),
      )
    // Les prestations supplémentaires voyagent comme options de chaque véhicule ; le prix de
    // départ reste celui de la première (lib/plusieursPrestations.ts).
    const vehicles_detail = appliquerPrestations(selectedServices, exemplaires).vehicules
    onNext({
      service_id:      serviceId,
      vehicle_type:    vehicles_detail[0].type,
      vehicle_count:   basketCount,
      booked_price:    basketTotal,
      is_professional: isPro,
      vehicles_detail,
    })
  }

  return (
    <div>
      {/* Toggle Particulier / Professionnel (facturation).
          Absent quand le laveur n'a pas l'offre qui va avec : on ne montre pas
          au CLIENT une case barrée pour une limite qui n'est pas la sienne. Il
          réserve alors en particulier, sans savoir qu'un autre choix existait —
          et c'est très bien : la page doit vendre le lavage, pas l'abonnement
          du laveur. */}
      {clientsProAutorises && (
      <div className="flex p-1 bg-slate-100 dark:bg-slate-800 rounded-xl mb-4">
        <button
          onClick={() => { setIsPro(false) }}
          className={`flex-1 py-2 rounded-lg text-sm font-semibold transition-all flex items-center justify-center gap-2 ${
            !isPro
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <User size={15} strokeWidth={2} /> {tr('Particulier')}
        </button>
        <button
          onClick={() => { setIsPro(true) }}
          className={`flex-1 py-2 rounded-lg text-sm font-semibold transition-all flex items-center justify-center gap-2 ${
            isPro
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <Building2 size={15} strokeWidth={2} /> {tr('Professionnel')}
        </button>
      </div>
      )}

      {isPro && (
        <div className="mb-4 bg-blue-50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-800 rounded-xl px-4 py-3 text-xs text-blue-700 dark:text-blue-400">
          {factureApresPrestation
            ? tr('Une facture à vos informations société vous sera envoyée une fois la prestation réalisée.')
            : tr('Vos informations société figureront sur le récapitulatif de votre réservation.')}
        </div>
      )}

      {/* Onglets de catégories — répartis sur toute la largeur */}
      {tabs.length > 1 && (
        <div className="flex w-full gap-2 mb-4">
          {tabs.map(t => {
            const active = activeTab === t.id
            return (
              <button
                key={t.id}
                data-testid="category-tab"
                data-category-id={t.id}
                data-active={active}
                onClick={() => selectTab(t.id)}
                className="flex-1 min-w-0 px-3 py-2 rounded-xl text-sm font-semibold border-2 transition-all truncate"
                style={active
                  ? { borderColor: accent, backgroundColor: hex(accent, 0.08), color: accent }
                  : { borderColor: '#e2e8f0', color: '#64748b' }
                }
              >
                {t.name}
              </button>
            )
          })}
        </div>
      )}

      <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-1">{plusieurs ? tr('Choisissez vos prestations') : tr('Choisissez votre prestation')}</h2>
      <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">{plusieurs ? tr('Vous pouvez en choisir plusieurs : prix et durée s’additionnent.') : tr('Sélectionnez le type de lavage souhaité')}</p>

      <div className="flex flex-col gap-3 mb-6">
        {visibleServices.length === 0 && demandables.length === 0 && (
          <p className="text-sm text-slate-400 dark:text-slate-500 py-6 text-center">{tr('Aucune prestation dans cette catégorie.')}</p>
        )}
        {visibleServices.map((service) => {
          const isSelected = serviceIds.includes(service.id)
          // Plusieurs prestations : grisée si elle ne peut pas se cumuler avec celles déjà cochées
          // (lieu, centres, heures, ou aucun type de véhicule en commun), ou si le maximum est atteint.
          const incompatible = plusieurs && !isSelected && selectedServices.length > 0
            && (!prestationsCompatibles([...selectedServices, service]) || typesCommuns([...selectedServices, service]).length === 0)
          const pleine = plusieurs && !isSelected && serviceIds.length >= MAX_PRESTATIONS
          // Une partie seulement de ses types est sans prix : « Canapé d'angle : sur devis ».
          const sansPrix = demandables.find(s => s.id === service.id)
          return (
            <div key={service.id}>
            <button
              data-testid="service-card"
              data-service-id={service.id}
              data-selected={isSelected}
              disabled={incompatible || pleine}
              aria-pressed={plusieurs ? isSelected : undefined}
              onClick={() => {
                if (!plusieurs) { setServiceIds([service.id]); setBasket({}); setModels({}); return }
                // Les véhicules déjà ajoutés restent, tant que toutes les prestations les proposent.
                const suivantes = basculerPrestation(serviceIds, service.id)
                const communs = typesCommuns(suivantes.map(id => services.find(s => s.id === id)).filter((s): s is Service => !!s))
                setServiceIds(suivantes)
                setBasket(prev => Object.fromEntries(Object.entries(prev).filter(([t]) => communs.includes(t))))
                setModels(prev => Object.fromEntries(Object.entries(prev).filter(([t]) => communs.includes(t))))
              }}
              className={`w-full text-left px-4 py-4 rounded-2xl border-2 transition-all ${incompatible || pleine ? 'opacity-50' : ''}`}
              style={isSelected
                ? { borderColor: accent, backgroundColor: hex(accent, 0.06) }
                : { borderColor: '#e2e8f0', backgroundColor: 'transparent' }
              }
            >
              <div className="flex items-start gap-3">
                {/* Contenu */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-sm text-slate-900 dark:text-slate-100" style={isSelected ? { color: accent } : undefined}>
                      {service.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 mt-0.5">
                    <Clock size={11} className="text-slate-400 shrink-0" />
                    <span className="text-xs text-slate-400">{tr('{duration_minutes} min', { duration_minutes: service.duration_minutes })}</span>
                  </div>
                  {service.description && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed whitespace-pre-line">{service.description}</p>
                  )}
                  <MentionLieuAdapte service={service} auCentre={auCentre} className="mt-1.5" />
                  {incompatible && <p className="text-xs text-slate-400 mt-1.5">{tr('Ne se fait pas avec les prestations déjà choisies.')}</p>}
                </div>

                {/* Prix + radio */}
                <div className="flex flex-col items-end gap-2 shrink-0">
                  <div className="text-right">
                    {hasPriceOverrides(service) && (
                      <p className="text-xs text-slate-400 leading-none mb-0.5">{tr('à partir de')}</p>
                    )}
                    <span className="text-lg font-bold text-slate-800 dark:text-slate-100" style={isSelected ? { color: accent } : undefined}>
                      {hasPriceOverrides(service) ? minVehiclePrice(service) : service.price}€
                    </span>
                  </div>
                  <div
                    className="w-5 h-5 rounded-full border-2 flex items-center justify-center transition-all"
                    style={isSelected ? { borderColor: accent, backgroundColor: accent } : { borderColor: '#cbd5e1' }}
                  >
                    {isSelected && <Check size={11} color="white" strokeWidth={3} />}
                  </div>
                </div>
              </div>
            </button>
            {sansPrix && (
              <div className="flex flex-wrap items-center justify-between gap-x-3 px-4 text-sm">
                <span className="text-slate-500 dark:text-slate-400">{tr('{types} : sur devis', { types: sansPrix.vehicle_types.map(type => typeInfo(service, type).name).join(', ') })}</span>
                <button type="button" className="min-h-11 font-semibold underline underline-offset-4 text-slate-900 dark:text-slate-100" onClick={faireDevis}>{tr('Faire mon devis')}</button>
              </div>
            )}
            </div>
          )
        })}
        {demandables.filter(s => !visibleServices.some(v => v.id === s.id)).map(service => (
          <div key={service.id} data-testid="service-sur-devis" className="px-4 py-4 rounded-2xl border-2 border-slate-200 dark:border-slate-700">
            <div className="flex justify-between gap-3">
              <span className="min-w-0 font-semibold text-sm text-slate-900 dark:text-slate-100">{service.name}</span>
              <span className="shrink-0 whitespace-nowrap font-bold text-slate-800 dark:text-slate-100">{tr('Sur devis')}</span>
            </div>
            {service.description && <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed whitespace-pre-line">{service.description}</p>}
            <MentionLieuAdapte service={service} auCentre={auCentre} className="mt-1.5" />
            <button type="button" onClick={faireDevis} className="mt-3 w-full min-h-11 rounded-xl border-2 px-4 text-sm font-semibold" style={{ borderColor: accent, color: accent }}>{tr('Faire mon devis')}</button>
          </div>
        ))}
      </div>

      {/* Sélection des types — panier multi-types (1 SUV + 1 monospace, etc.) */}
      {selectedService && (
        <div className="mb-6 scroll-mt-4" ref={sectionTypes}>
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{tr('Votre sélection')}</p>
          <p className="text-xs text-slate-400 dark:text-slate-500 mb-2.5">{sansChoixDeType(typesDispo)
            ? tr('Indiquez le nombre de véhicules.')
            : tr('Ajoutez un ou plusieurs éléments, de types différents si besoin.')}</p>
          {vehicule3D && typesDispo.some(t => silhouettePour(t, typeInfo(selectedService, t).name, couleurSilhouette)) && (() => {
            const enPanier = Object.keys(basket).filter(t => (basket[t] ?? 0) > 0)
            const affiche = dernier && enPanier.includes(dernier) ? dernier : enPanier[enPanier.length - 1] ?? null
            return affiche && (
              <ApparitionVehicule>
                <SilhouetteVehicule3D key={affiche} type={affiche} nom={typeInfo(selectedService, affiche).name} couleur={couleurSilhouette} />
              </ApparitionVehicule>
            )
          })()}
          {rechercheVoiture && !sansChoixDeType(typesDispo) && basketCount <= 1 && listeUtile(typesDispo.map(id => ({ id, nom: typeInfo(selectedService, id).name }))) && <ChoixVoiture
            types={typesDispo.map(id => ({ id, nom: typeInfo(selectedService, id).name }))}
            nomDuType={id => typeInfo(selectedService, id).name}
            onChoisir={(type, voiture) => { setDernier(type); setBasket({ [type]: 1 }); setModels({ [type]: [voiture] }) }}
          />}
          <div className="space-y-2">
            {typesDispo.map(type => {
              const info  = typeInfo(selectedService, type)
              const price = prixUnite(type)
              const count = basket[type] ?? 0
              return (
                <div
                  key={type}
                  className="flex items-center gap-3 px-4 py-3 rounded-xl border-2 transition-all"
                  style={count > 0
                    ? { borderColor: accent, backgroundColor: hex(accent, 0.04) }
                    : { borderColor: '#e2e8f0' }
                  }
                >
                  {info.img && (
                    // eslint-disable-next-line @next/next/no-img-element -- illustration de prestation, URL externe
                    <img src={info.img} alt={info.name} className="w-12 h-12 object-contain shrink-0 opacity-80" />
                  )}
                  <div className="flex-1">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{info.name}</p>
                    <p className="text-xs text-slate-400 dark:text-slate-500">{tr('{price}€/unité', { price })}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      data-testid="vehicle-decrement"
                      data-vehicle-type={type}
                      aria-label={tr('Retirer un véhicule ({type})', { type })}
                      onClick={() => setVehicleCount(type, count - 1)}
                      disabled={count === 0}
                      className="w-8 h-8 rounded-lg border-2 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-bold flex items-center justify-center hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-30"
                    >−</button>
                    <span data-testid="vehicle-count" data-vehicle-type={type} aria-live="polite" className="w-6 text-center text-sm font-semibold text-slate-900 dark:text-slate-100">{count}</span>
                    <button
                      type="button"
                      data-testid="vehicle-increment"
                      data-vehicle-type={type}
                      aria-label={tr('Ajouter un véhicule ({type})', { type })}
                      onClick={() => setVehicleCount(type, count + 1)}
                      className="w-8 h-8 rounded-lg border-2 font-bold flex items-center justify-center transition-colors"
                      style={count > 0
                        ? { borderColor: accent, color: accent }
                        : { borderColor: '#e2e8f0', color: '#64748b' }
                      }
                    >+</button>
                  </div>
                </div>
              )
            })}
          </div>

          {basketCount > 0 && (
            <div className="mt-3 bg-slate-50 dark:bg-slate-800 rounded-xl p-3 space-y-1.5">
              {Object.entries(basket).map(([type, count]) => {
                const info  = typeInfo(selectedService, type)
                const price = prixUnite(type)
                return (
                  <div key={type} className="flex justify-between text-sm">
                    <span className="text-slate-500 dark:text-slate-400">{info.name} × {count}</span>
                    <span className="text-slate-700 dark:text-slate-300">{price * count}€</span>
                  </div>
                )
              })}
              <div className="border-t border-slate-200 dark:border-slate-700 pt-1.5 mt-0.5 flex justify-between text-sm font-bold text-slate-900 dark:text-slate-100">
                <span>{tr('Total ({basketCount} élément{v1})', { basketCount, v1: basketCount > 1 ? 's' : '' })}</span>
                <span>{basketTotal}€</span>
              </div>
            </div>
          )}

          {/* Modèle — uniquement pour les types véhicule (pas les canapés, téléphones…) */}
          {basketCount > 0 && hasVehicleInBasket && (
            <div className="mt-4">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                {tr('Modèle de vos véhicules')} <span className="text-red-500">*</span>
              </p>
              <p className="text-xs text-slate-400 dark:text-slate-500 mb-2.5">{tr('Obligatoire — aide le laveur à identifier votre véhicule (ex. « Peugeot 208 grise »).')}</p>
              <div className="space-y-2">
                {Object.entries(basket)
                  .filter(([type]) => isVehicleType(type))
                  .flatMap(([type, count]) =>
                    Array.from({ length: count }).map((_, i) => {
                      const info = typeInfo(selectedService, type)
                      return (
                        <div key={`${type}-${i}`} className="flex items-center gap-2">
                          <span className="text-xs text-slate-500 dark:text-slate-400 w-28 shrink-0 truncate">
                            {info.name}{count > 1 ? ` #${i + 1}` : ''}
                          </span>
                          <input
                            value={models[type]?.[i] ?? ''}
                            onChange={e => setModel(type, i, e.target.value)}
                            placeholder={tr('Modèle du véhicule')}
                            className="flex-1 min-w-0 border-2 border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-slate-300"
                          />
                        </div>
                      )
                    }),
                  )}
              </div>
            </div>
          )}
        </div>
      )}

      {selectedService && basketCount > 0 && hasVehicleInBasket && !allModelsFilled && (
        <p className="text-xs text-amber-600 dark:text-amber-500 mb-2 text-center">
          {tr('Renseignez le modèle de chaque véhicule pour continuer.')}
        </p>
      )}
      <button
        data-testid="service-continue"
        onClick={handleNext}
        disabled={!canContinue}
        className="w-full py-3 px-4 text-white font-semibold rounded-xl disabled:opacity-40 disabled:cursor-not-allowed transition-opacity hover:opacity-90 text-sm"
        style={{ backgroundColor: accent }}
      >
        {tr('Continuer')}
      </button>
    </div>
  )
}
