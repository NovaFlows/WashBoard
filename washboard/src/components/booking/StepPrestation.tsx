'use client'

import { useEffect, useState } from 'react'
import type { Service, ServiceCategory, VehicleItem } from '@/types'
import type { FormState } from './BookingForm'
import { vehiclePrice, formatPrice, formatDureeFr, prixOptions, minVehiclePrice } from '@/lib/pricing'
import { VEHICLE_LABELS } from '@/lib/vehicle-labels'
import { remisePromotion, type PromotionPublique } from '@/lib/promotion'
import { silhouettePour } from '@/lib/silhouettesVehicules'
import { nombreDeVehicules, sansChoixDeType } from '@/lib/prestation'
import { appliquerPrestations, basculerPrestation, MAX_PRESTATIONS, prestationsChoisies, prestationsCompatibles, typesCommuns } from '@/lib/plusieursPrestations'
import MentionLieuAdapte from './MentionLieuAdapte'
import OptionsEnRubriques from './OptionsEnRubriques'
import ChoixVoiture from './ChoixVoiture'
import { listeUtile } from '@/lib/voitures'
import { objetDeCategorie, PHRASES_OBJET } from '@/lib/objetReservation'
import SilhouetteVehicule3D, { ApparitionVehicule, prechargerSilhouettes } from './SilhouetteVehicule3D'
import { useT } from '@/components/i18n/I18nProvider'

/** Prix d'une prestation ; barré avec le prix remisé quand une promotion la concerne. */
function PrixPrestation({ prix, remise }: { prix: number; remise: number }) {
  if (!(remise > 0)) return <span className="whitespace-nowrap">{formatPrice(prix)}</span>
  return (
    <span className="whitespace-nowrap">
      <s className="mr-1.5 font-normal text-zinc-400" aria-label={`Prix habituel ${formatPrice(prix)}`}>{formatPrice(prix)}</s>
      <span className="text-emerald-700 dark:text-emerald-400">{formatPrice(prix - remise)}</span>
    </span>
  )
}

export default function StepPrestation({ services, surDevis = [], onDevis = null, ordreCategories, categories, category, onCategory, form, onChange, promotion = null, vehicule3D = true, auCentre = false, plusieurs = false, couleurSilhouette = false, rechercheVoiture = false }: {
  services: Service[]
  /** Prestations (ou seulement certains de leurs types) sans prix : elles se demandent, elles ne se réservent pas (lib/surDevis.ts). */
  surDevis?: Service[]
  /** Ouvre « Demander un devis » avec cette catégorie déjà cochée. */
  onDevis?: ((objet: string | null) => void) | null
  /** Catégories à montrer, y compris celles où tout est sur devis. */
  ordreCategories: (string | null)[]
  categories: ServiceCategory[]
  /** Catégorie affichée — tenue par BookingForm, dont le « À partir de » en dépend. */
  category: string | null
  onCategory: (id: string | null) => void
  form: FormState
  onChange: (data: FormState) => void
  /** Promotion en cours : le prix des prestations concernées s'affiche barré, avec le prix remisé. */
  promotion?: PromotionPublique | null
  /** Le véhicule choisi apparaît en 3D — réglage du laveur, affiché par défaut. Éteint : ni
   *  image ni préchargement. */
  vehicule3D?: boolean
  /** Rendez-vous au local du laveur : la mention « lieu adapté » n'a plus lieu d'être. */
  auCentre?: boolean
  /** Le laveur laisse cumuler plusieurs prestations (lib/plusieursPrestations.ts) : cases à cocher au lieu d'un choix unique. */
  plusieurs?: boolean
  /** Le véhicule choisi apparaît dans ses couleurs d'origine ; sinon grisé (par défaut). */
  couleurSilhouette?: boolean
  /** Le laveur a activé « Trouvez votre voiture » (marque puis modèle) ; sinon seuls les boutons de type. */
  rechercheVoiture?: boolean
}) {
  const tr = useT()
  const catalogue = services.filter(s => s.category_id === category)
  const demandables = surDevis.filter(s => s.category_id === category)
  const faireDevis = () => onDevis?.(categories.find(c => c.id === category)?.name ?? null)
  // Tous les types de la catégorie : sert à précharger les silhouettes et à nommer un type.
  const typesCategorie = [...new Set([...catalogue, ...demandables].flatMap(s => s.vehicle_types))]
  const service = services.find(s => s.id === form.service_id)
  const label = (type: string) => categories.find(c => c.id === category)?.types.find(t => t.id === type)?.name ?? VEHICLE_LABELS[type] ?? type
  const objet = objetDeCategorie(categories.find(c => c.id === category)?.name, typesCategorie.map(id => ({ id, nom: label(id) })))
  const estVehicule = objet === 'vehicule'
  // La prestation se choisit d'abord (demande d'Alexandre, 2026-12-11 : des clients butaient sur
  // le choix du véhicule en premier) ; le véhicule vient ensuite, parmi les types que la ou les
  // prestations choisies proposent.
  const vehiculesForm = form.vehicles_detail ?? []
  // Tant qu'aucun véhicule n'est choisi, les prestations en plus de la première n'ont nulle part où
  // voyager (elles se rangent dans les options de chaque véhicule) : on les garde ici en attendant.
  const [enAttente, setEnAttente] = useState<string[]>([])
  const choisies = !plusieurs ? (service ? [service.id] : [])
    : vehiculesForm.length ? prestationsChoisies(form.service_id, vehiculesForm)
    : [...new Set([...(form.service_id ? [form.service_id] : []), ...enAttente])]
  const ordreActuel = choisies.map(id => services.find(s => s.id === id)).filter((s): s is Service => !!s)
  const types = typesCommuns(ordreActuel)
  // Aucun véhicule présélectionné (demande d'Alexandre, 2026-10-18) : le client choisit, et sa
  // voiture apparaît en 3D. Seule exception, une prestation à un seul type : il n'y a rien à choisir.
  const vehicles = vehiculesForm.length ? vehiculesForm : types.length === 1 ? [{ type: types[0], count: 1, unit_price: 0, label: label(types[0]), addons: [] }] : []
  const activeTypes = [...new Set(vehicles.map(v => v.type))]
  const [mixed, setMixed] = useState(activeTypes.length > 1)
  const [dernier, setDernier] = useState<string | null>(null)
  const sansVehicule = vehicles.length === 0
  // La voiture affichée : le dernier type touché, sinon le dernier de la liste (types mélangés).
  const typeAffiche = dernier && activeTypes.includes(dernier) ? dernier : activeTypes[activeTypes.length - 1] ?? null
  // Un type a son image s'il est reconnu à son identifiant ou à son nom (lib/silhouettesVehicules).
  const images = vehicule3D ? typesCategorie.map(t => silhouettePour(t, label(t), couleurSilhouette)).filter((u): u is string => !!u) : []
  const avecSilhouettes = images.length > 0
  // Les images des véhicules proposés se chargent en fond : le premier clic n'attend pas.
  const imagesCle = [...new Set(images)].join('|')
  useEffect(() => { if (imagesCle) prechargerSilhouettes(imagesCle.split('|')) }, [imagesCle])
  /** Avant le choix du véhicule : le prix de départ de la prestation — son type le moins cher,
   *  sans option. */
  const prixDepart = (s: Service) => minVehiclePrice(s)

  /** Les véhicules à garder quand la sélection devient `ordre` : ceux dont toutes les prestations
   *  proposent le type. Un seul type possible : il est choisi d'office. */
  function vehiculesPour(ordre: Service[]): VehicleItem[] {
    const possibles = typesCommuns(ordre)
    const gardes = vehicles.filter(v => possibles.includes(v.type))
    if (gardes.length) return gardes
    return possibles.length === 1 ? [{ type: possibles[0], count: 1, unit_price: 0, addons: [] }] : []
  }

  function change(nextVehicles: VehicleItem[], ordre: Service[] = ordreActuel) {
    // Une prestation que le nouveau véhicule ne propose pas sort de la sélection.
    const compatibles = ordre.filter(s => nextVehicles.every(v => s.vehicle_types.includes(v.type)))
    const appliquees = appliquerPrestations(compatibles, nextVehicles, service?.id)
    const principale = compatibles[0]
    const details = appliquees.vehicules.map(v => ({ ...v, label: label(v.type), unit_price: principale ? vehiclePrice(principale, v.type) : 0 }))
    onChange({ service_id: appliquees.service_id, vehicle_type: details[0]?.type ?? '', vehicle_count: details.length,
      vehicles_detail: details, selected_addons: details.flatMap(v => v.addons ?? []),
      booked_price: details.reduce((sum, v) => sum + v.unit_price, 0) + prixOptions(details, null),
    })
  }

  function count(type: string, amount: number) {
    if (amount < 0 || amount > 99) return
    const existing = vehicles.filter(v => v.type === type)
    const next = [...vehicles.filter(v => v.type !== type), ...Array.from({ length: amount }, (_, i) => existing[i] ?? { type, count: 1, unit_price: 0, addons: [] })]
    if (next.length && next.length <= 99) change(next)
  }

  return <div>
    <h2 className="wb-booking-title">{tr('Que faut-il laver ?')}</h2>
    {ordreCategories.length > 1 && <div className="wb-booking-chips mb-4" aria-label={tr('Catégorie')}>
      {ordreCategories.map(id => <button key={id ?? 'other'} type="button" aria-pressed={category === id}
        onClick={() => { onCategory(id); setMixed(false); setEnAttente([]); onChange({ service_id: '', vehicles_detail: [], selected_addons: [], booked_price: 0 }) }}>
        {categories.find(c => c.id === id)?.name ?? 'Autres'}
      </button>)}
    </div>}
    {/* La voiture reste en haut, au-dessus des prestations : rien tant que le client n'a pas choisi
        son véhicule, puis sa place s'ouvre et elle apparaît en tournant. */}
    {avecSilhouettes && typeAffiche && <ApparitionVehicule>
      <SilhouetteVehicule3D key={typeAffiche} type={typeAffiche} nom={label(typeAffiche)} couleur={couleurSilhouette} />
    </ApparitionVehicule>}
    <div className="flex items-baseline justify-between gap-3 mt-2 mb-2">
      <h3 className="font-semibold">{plusieurs ? tr('Les prestations') : tr('La prestation')}</h3>
      <span className="text-xs text-zinc-500">{catalogue.length === 0 ? null : sansVehicule
        ? tr(PHRASES_OBJET[objet].prix)
        : !estVehicule ? tr('Prix pour votre sélection')
        : sansChoixDeType(types) ? <>{tr('Prix pour {nombreDeVehicules}', { nombreDeVehicules: nombreDeVehicules(vehicles.length) })}</>
        : <>{tr('Prix pour {length} {v1}', { length: vehicles.length, v1: activeTypes.length === 1 ? label(activeTypes[0]).toLowerCase() : tr('véhicules') })}</>}</span>
    </div>
    <div className="divide-y divide-zinc-200/70 dark:divide-zinc-700">
      {catalogue.map(s => <div key={s.id} className="py-4">
        {(() => {
          // Plusieurs prestations : une case par prestation, grisée si elle ne peut pas se cumuler
          // avec celles déjà cochées (lieu, centres, heures ou types de véhicule qui ne se recoupent
          // pas) ou si le maximum est atteint.
          const cochee = choisies.includes(s.id)
          const incompatible = plusieurs && !cochee && ordreActuel.length > 0 && (!prestationsCompatibles([...ordreActuel, s]) || typesCommuns([...ordreActuel, s]).length === 0)
          const pleine = plusieurs && !cochee && choisies.length >= MAX_PRESTATIONS
          const choisir = (ordre: Service[]) => { setEnAttente(ordre.slice(1).map(x => x.id)); change(vehiculesPour(ordre), ordre) }
          return <label className={`flex items-start gap-3 ${incompatible || pleine ? 'opacity-50' : 'cursor-pointer'}`}>
          {plusieurs
            ? <input type="checkbox" name="booking-service" className="wb-booking-checkbox mt-0.5" checked={cochee} disabled={incompatible || pleine}
              onChange={() => choisir(basculerPrestation(choisies, s.id).map(id => services.find(x => x.id === id)).filter((x): x is Service => !!x))} />
            : <input type="radio" name="booking-service" className="wb-booking-radio" checked={service?.id === s.id}
              onChange={() => choisir([s])} />}
          <span className="flex-1 min-w-0">
            <span className="flex justify-between gap-3 font-semibold text-sm"><span>{s.name}</span>{sansVehicule || !activeTypes.every(t => s.vehicle_types.includes(t))
              ? <span className="whitespace-nowrap font-normal text-zinc-500">{tr('dès {formatPrice}', { formatPrice: formatPrice(prixDepart(s)) })}</span>
              : <PrixPrestation prix={vehicles.reduce((sum, v) => sum + vehiclePrice(s, v.type), 0)} remise={remisePromotion(promotion, s.id, vehicles.reduce((sum, v) => sum + vehiclePrice(s, v.type), 0))} />}</span>
            {s.description && <span className="block text-sm text-zinc-500 dark:text-zinc-400 mt-1 leading-snug whitespace-pre-line">{s.description}</span>}
            <MentionLieuAdapte service={s} auCentre={auCentre} className="mt-1.5" />
            <span className="block text-xs text-zinc-500 mt-2">{tr('Environ {formatDureeFr} sur place', { formatDureeFr: formatDureeFr(s.duration_minutes * Math.max(1, vehicles.length)) })}</span>
            {incompatible && <span className="block text-xs text-zinc-500 mt-1">{tr('Ne se fait pas avec les prestations déjà choisies.')}</span>}
          </span>
        </label>
        })()}
        {(() => {
          // Une partie seulement de ses types est sans prix : « Canapé d'angle : sur devis ».
          const sansPrix = demandables.find(x => x.id === s.id)
          return sansPrix && <div className="mt-3 ml-[33px] flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm">
            <span className="text-zinc-500 dark:text-zinc-400">{tr('{types} : sur devis', { types: sansPrix.vehicle_types.map(label).join(', ') })}</span>
            <button type="button" className="min-h-11 font-semibold underline underline-offset-4" onClick={faireDevis}>{tr('Faire mon devis')}</button>
          </div>
        })()}
      </div>)}
      {demandables.filter(s => !catalogue.some(x => x.id === s.id)).map(s => <div key={s.id} className="py-4">
        <span className="flex justify-between gap-3 font-semibold text-sm"><span>{s.name}</span><span className="whitespace-nowrap">{tr('Sur devis')}</span></span>
        {s.description && <span className="block text-sm text-zinc-500 dark:text-zinc-400 mt-1 leading-snug whitespace-pre-line">{s.description}</span>}
        <MentionLieuAdapte service={s} auCentre={auCentre} className="mt-1.5" />
        <button type="button" className="mt-3 w-full min-h-11 rounded-xl border-2 px-4 text-sm font-semibold" style={{ borderColor: 'var(--booking-accent)' }} onClick={faireDevis}>{tr('Faire mon devis')}</button>
      </div>)}
    </div>
    {!catalogue.length && !demandables.length && <p className="text-sm text-zinc-500 py-4">{tr('Aucune prestation dans cette catégorie.')}</p>}
    {/* Le véhicule vient après la prestation : ses types sont ceux que la prestation choisie propose. */}
    {ordreActuel.length > 0 && <div className="mt-6">
      {!sansChoixDeType(types) && <h3 className="font-semibold mb-2">{tr(PHRASES_OBJET[objet].titre)}</h3>}
      {/* Raccourci : marque puis modèle choisissent le type. Un seul véhicule à la fois, et seulement
          si les types du laveur correspondent à des voitures. */}
      {rechercheVoiture && !sansChoixDeType(types) && vehicles.length <= 1 && !mixed && listeUtile(types.map(id => ({ id, nom: label(id) }))) && <ChoixVoiture
        types={types.map(id => ({ id, nom: label(id) }))}
        nomDuType={label}
        onChoisir={(type, voiture) => { setDernier(type); change([{ type, count: 1, unit_price: 0, addons: [], models: [voiture] }]) }}
      />}
      {/* Le laveur ne demande pas le type (lib/prestation.ts) : rien à choisir, seul le nombre reste. */}
      {!sansChoixDeType(types) && <div className="wb-booking-chips" aria-label={tr('Type de véhicule')}>
        {types.map(type => <button key={type} type="button" aria-pressed={activeTypes.includes(type)} onClick={() => {
          setDernier(type)
          if (mixed) count(type, vehicles.filter(v => v.type === type).length ? 0 : 1)
          else if (activeTypes.length !== 1 || activeTypes[0] !== type) change([{ type, count: 1, unit_price: 0, addons: [], ...(vehicles[0]?.models?.length ? { models: vehicles[0].models } : {}) }])
        }}>{label(type)}</button>)}
      </div>}
      {activeTypes.map(type => <div key={type} className="flex items-center justify-between gap-3 my-3">
        <span className="text-sm font-medium">{mixed ? label(type) : estVehicule ? tr('Nombre de véhicules') : tr('Quantité')}</span>
        <div className="wb-booking-counter">
          <button type="button" aria-label={tr('Retirer un véhicule ({type})', { type })} disabled={vehicles.length <= 1} onClick={() => count(type, vehicles.filter(v => v.type === type).length - 1)}>−</button>
          <span aria-live="polite">{vehicles.filter(v => v.type === type).length}</span>
          <button type="button" aria-label={tr('Ajouter un véhicule ({type})', { type })} disabled={vehicles.length >= 99} onClick={() => count(type, vehicles.filter(v => v.type === type).length + 1)}>+</button>
        </div>
      </div>)}
      {vehicles.length > 1 && !mixed && types.length > 1 && <button type="button" className="text-xs underline mb-3" onClick={() => setMixed(true)}>{estVehicule ? tr('Mes véhicules sont de types différents') : tr('Mélanger plusieurs types')}</button>}
      {service && service.addons.length > 0 && vehicles.length > 0 && <div className="mt-5">
        <p className="text-xs text-zinc-500 mb-2">{tr('En plus, si besoin')}</p>
        {vehicles.map((v, i) => <div key={`${v.type}-${i}`}>
          {vehicles.length > 1 && <p className="text-xs font-semibold mt-3 mb-1">{label(v.type)} {i + 1}</p>}
          <OptionsEnRubriques
            options={service.addons}
            idBase={`rubrique-${service.id}-${i}`}
            estChoisie={addon => (v.addons ?? []).some(a => a.id === addon.id)}
            rendu={addon => <label className={`flex items-center gap-2.5 min-h-11 text-sm cursor-pointer ${addon.description ? 'py-2' : ''}`}>
              <input type="checkbox" className="wb-booking-checkbox" checked={(v.addons ?? []).some(a => a.id === addon.id)} onChange={() => change(vehicles.map((item, index) => index !== i ? item : { ...item,
                addons: (item.addons ?? []).some(a => a.id === addon.id) ? item.addons?.filter(a => a.id !== addon.id) : [...(item.addons ?? []), addon],
              }))} />
              <span className="flex-1">
                {addon.label}
                {addon.description && <span className="block text-xs text-zinc-500 dark:text-zinc-400 leading-snug whitespace-pre-line">{addon.description}</span>}
              </span>
              <span className="whitespace-nowrap">+{formatPrice(addon.price)}</span>
            </label>}
          />
        </div>)}
      </div>}
    </div>}
  </div>
}
