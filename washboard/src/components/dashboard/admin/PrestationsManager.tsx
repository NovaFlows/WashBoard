'use client'

import Link from 'next/link'
import { PlafondCatalogueModal } from '@/components/dashboard/PlafondCatalogueModal'

import { useState } from 'react'
import type { Availability, Service, ServiceAddon, ServiceCategory } from '@/types'
import CategoriesManager from './CategoriesManager'
import { champsManquants, estReservable, estEnVeille, aMettreEnVeille, messageManques, DUREE_MAX_MINUTES, ERREUR_DUREE_MAX } from '@/lib/prestation'
import { joursDureeIncompatible } from '@/lib/slots'
import { formatDureeFr } from '@/lib/pricing'
import { DESCRIPTION_OPTION_MAX } from '@/lib/optionsRubriques'
import { DESCRIPTION_PRESTATION_MAX, changerDureeType, type FormulairePrestation } from '@/lib/prestationForm'

const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi']

type FormData = { category_id: string; name: string; description: string; price: string; duration_minutes: string; vehicle_types: string[]; vehicle_price_overrides: Record<string, number>; vehicle_duration_overrides?: Record<string, number>; addons: ServiceAddon[] }
const EMPTY: FormData = { category_id: '', name: '', description: '', price: '', duration_minutes: '', vehicle_types: [], vehicle_price_overrides: {}, addons: [] }

const NOTE_BLOQUANTE = 'text-xs text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-lg px-3 py-2'

/** Types d'une prestation d'avant les catégories (ou dont la catégorie a été
 *  supprimée). Ils fonctionnent encore côté client : on les garde tels quels
 *  et on peut y revenir, au lieu de les effacer au changement de catégorie. */
type SansCategorie = { vehicle_types: string[]; vehicle_price_overrides: Record<string, number> }

type ServiceFormProps = {
  form: FormData
  categories: ServiceCategory[]
  sansCategorie: SansCategorie | null
  availabilities: Availability[]
  onChange: (f: FormData) => void
  onSave: () => void
  onCancel: () => void
  loading: boolean
  error: string | null
}

function ServiceForm({ form, categories, sansCategorie, availabilities, onChange, onSave, onCancel, loading, error }: ServiceFormProps) {
  const inputClass = "w-full border border-slate-300 dark:border-slate-600 rounded-xl px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
  const [draft, setDraft] = useState({ label: '', category: 'Suppléments intérieur', price: '', duration_minutes: '', description: '' })
  const [optionDecrite, setOptionDecrite] = useState<string | null>(null)

  const selectedCategory = categories.find(c => c.id === form.category_id)
  const availableTypes = selectedCategory?.types ?? []

  function addAddon() {
    if (!draft.label.trim() || !draft.price) return
    const addon: ServiceAddon = {
      id: crypto.randomUUID(),
      label: draft.label.trim(),
      category: draft.category.trim() || 'Options',
      price: Number(draft.price),
      ...(draft.duration_minutes ? { duration_minutes: Number(draft.duration_minutes) } : {}),
      ...(draft.description.trim() ? { description: draft.description.trim().slice(0, DESCRIPTION_OPTION_MAX) } : {}),
    }
    onChange({ ...form, addons: [...form.addons, addon] })
    setDraft(d => ({ ...d, label: '', price: '', duration_minutes: '', description: '' }))
  }

  function removeAddon(id: string) {
    onChange({ ...form, addons: form.addons.filter(a => a.id !== id) })
  }

  function changeCategory(catId: string) {
    // Tous les types de la catégorie sont cochés d'emblée.
    //
    // Le cas courant est de proposer sa prestation pour tout ce que la
    // catégorie contient — une citadine comme un SUV, un canapé deux places
    // comme un trois places. Partir de rien obligeait à tout cocher à la main
    // avant de pouvoir avancer, et rien n'indiquait que c'était attendu :
    // certains laveurs enregistraient une prestation sans aucun type, donc
    // impossible à réserver.
    //
    // Décocher ce qu'on ne fait pas est plus rapide que cocher ce qu'on fait,
    // et surtout : le résultat par défaut est utilisable.
    //
    // Les tarifs par type sont remis à zéro : ils portent sur les types de
    // l'ancienne catégorie et n'ont aucun sens dans la nouvelle.
    //
    // Revenir sur « Sans catégorie » (proposé seulement aux prestations qui
    // n'en avaient pas) rend leurs types d'origine : les vider sans prévenir
    // laissait une prestation impossible à réserver.
    if (!catId) {
      onChange({ ...form, category_id: '', ...(sansCategorie ?? { vehicle_types: [], vehicle_price_overrides: {} }), ...(form.vehicle_duration_overrides ? { vehicle_duration_overrides: {} } : {}) })
      return
    }
    const categorie = categories.find(c => c.id === catId)
    onChange({
      ...form,
      category_id: catId,
      vehicle_types: (categorie?.types ?? []).map(t => t.id),
      vehicle_price_overrides: {},
      ...(form.vehicle_duration_overrides ? { vehicle_duration_overrides: {} } : {}),
    })
  }

  function toggleVehicle(v: string) {
    const removing = form.vehicle_types.includes(v)
    // En désélectionnant un type, on retire aussi sa surcharge de prix pour
    // ne pas laisser de surcharge « orpheline » qui fausserait le « à partir de ».
    const overrides = { ...form.vehicle_price_overrides }
    if (removing) delete overrides[v]
    const durees = form.vehicle_duration_overrides ? { ...form.vehicle_duration_overrides } : undefined
    if (removing && durees) delete durees[v]
    onChange({
      ...(durees ? { vehicle_duration_overrides: durees } : {}),
      ...form,
      vehicle_types: removing
        ? form.vehicle_types.filter(x => x !== v)
        : [...form.vehicle_types, v],
      vehicle_price_overrides: overrides,
    })
  }

  const manques = champsManquants(form)
  const canSave = manques.length === 0 && !loading

  // Toutes les options ne sont pas exclusives (cases à cocher indépendantes) :
  // un client peut toutes les cumuler, donc c'est cette durée-là qui doit
  // rentrer dans au moins une disponibilité du laveur — pas seulement la
  // durée de base. Averti seulement s'il a déjà configuré des disponibilités
  // (sinon rien à comparer, et ça ne doit pas bloquer un tout nouveau compte).
  // Le type le plus long fait foi (durée par type de véhicule).
  const dureeBase = Math.max(
    Number(form.duration_minutes || 0),
    ...form.vehicle_types.map(t => form.vehicle_duration_overrides?.[t] ?? 0),
  )
  const dureeAvecOptions = dureeBase
    + form.addons.reduce((somme, a) => somme + (a.duration_minutes ?? 0), 0)
  // Un laveur peut avoir des horaires très inégaux selon le jour (3h le lundi,
  // 8h le mardi) : dire seulement « ça ne rentre nulle part » serait faux dès
  // qu'un seul jour convient, et ne dirait pas lequel corriger. On détaille
  // donc jour par jour, et on distingue « trop long même sans option » de
  // « trop long seulement si des options sont cochées ».
  const joursProblematiques = dureeAvecOptions > 0
    ? joursDureeIncompatible(availabilities, dureeBase, dureeAvecOptions)
    : []
  const joursMemeSansOptions = joursProblematiques.filter(j => j.memeSansOptions).map(j => JOURS[j.day_of_week])
  const joursSeulementAvecOptions = joursProblematiques.filter(j => !j.memeSansOptions).map(j => JOURS[j.day_of_week])

  function listeJours(jours: string[]): string {
    return jours.length === 1 ? jours[0] : `${jours.slice(0, -1).join(', ')} et ${jours[jours.length - 1]}`
  }

  return (
    <div className="bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 rounded-xl p-4 space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Catégorie</label>
          {categories.length === 0 ? (
            <p className="text-xs text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-lg px-3 py-2">
              Créez d&apos;abord une catégorie ci-dessus pour pouvoir y rattacher cette prestation.
            </p>
          ) : (
            <select
              value={form.category_id}
              onChange={e => changeCategory(e.target.value)}
              className={inputClass}
            >
              {sansCategorie && <option value="">— Sans catégorie —</option>}
              {categories.map(c => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          )}
        </div>
        <div className="col-span-2">
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Nom de la prestation</label>
          <input
            type="text"
            value={form.name}
            onChange={e => onChange({ ...form, name: e.target.value })}
            placeholder="Lavage intérieur + extérieur"
            className={inputClass}
            autoFocus
          />
        </div>
        <div className="col-span-2">
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
            Description <span className="text-slate-400 font-normal">(optionnel — visible par le client, 750 car. max)</span>
          </label>
          <textarea
            value={form.description}
            onChange={e => onChange({ ...form, description: e.target.value.slice(0, DESCRIPTION_PRESTATION_MAX) })}
            placeholder="Ex : Lavage complet intérieur et extérieur, aspiration, nettoyage des vitres..."
            rows={3}
            className={inputClass + ' resize-none'}
          />
          <p className="text-right text-xs text-slate-400 mt-0.5">{form.description.length}/{DESCRIPTION_PRESTATION_MAX}</p>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Prix (€)</label>
          <input
            type="number"
            min="0"
            value={form.price}
            onChange={e => onChange({ ...form, price: e.target.value })}
            placeholder="80"
            className={inputClass}
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Durée (min)</label>
          <input
            type="number"
            min="15"
            max={DUREE_MAX_MINUTES}
            step="15"
            value={form.duration_minutes}
            onChange={e => onChange({ ...form, duration_minutes: e.target.value })}
            placeholder="90"
            className={inputClass}
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-2">
          Types
          {selectedCategory && <span className="ml-1 text-slate-400 font-normal">de « {selectedCategory.name} »</span>}
        </label>
        {!selectedCategory ? (
          form.vehicle_types.length > 0 ? (
            <p className="text-xs text-slate-400">Cette prestation garde ses types actuels. Choisissez une catégorie pour les modifier.</p>
          ) : (
            <p className={NOTE_BLOQUANTE}>Choisissez une catégorie puis cochez au moins un type : sans type, vos clients ne peuvent pas réserver cette prestation.</p>
          )
        ) : availableTypes.length === 0 ? (
          <p className={NOTE_BLOQUANTE}>Cette catégorie n&apos;a aucun type : vos clients n&apos;auraient rien à choisir. Ajoutez-en en modifiant la catégorie ci-dessus.</p>
        ) : (
          <div className="space-y-2">
          <div className="flex gap-2 flex-wrap">
            {availableTypes.map(t => (
              <button
                key={t.id}
                type="button"
                data-testid="type-prestation"
                aria-pressed={form.vehicle_types.includes(t.id)}
                onClick={() => toggleVehicle(t.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border-2 transition-colors ${
                  form.vehicle_types.includes(t.id)
                    ? 'border-blue-600 bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:border-blue-300'
                }`}
              >
                {t.name}
              </button>
            ))}
          </div>
          {form.vehicle_types.length === 0 && (
            <p className={NOTE_BLOQUANTE}>Cochez au moins un type : sans type, vos clients ne peuvent pas réserver cette prestation.</p>
          )}
          </div>
        )}
      </div>

      {form.vehicle_types.length > 0 && (
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
            Prix et durée par type
            <span className="ml-1 text-slate-400 font-normal">(optionnel — laissez vide pour garder le prix et la durée de base)</span>
          </label>
          <div className="space-y-1.5">
            {form.vehicle_types.map(v => {
              const t = availableTypes.find(o => o.id === v)
              return (
                <div key={v} className="flex items-center gap-2">
                  <span className="text-xs text-slate-600 dark:text-slate-400 w-32 shrink-0">{t?.name ?? v}</span>
                  <input
                    type="number"
                    min="0"
                    value={form.vehicle_price_overrides[v] ?? ''}
                    onChange={e => {
                      const val = e.target.value
                      const overrides = { ...form.vehicle_price_overrides }
                      if (val === '') delete overrides[v]
                      else overrides[v] = Number(val)
                      onChange({ ...form, vehicle_price_overrides: overrides })
                    }}
                    placeholder={form.price || 'Prix de base'}
                    aria-label={`Prix ${t?.name ?? v}`}
                    className={inputClass}
                  />
                  <span className="text-xs text-slate-400 shrink-0">€</span>
                  <input
                    type="number"
                    min="15"
                    max={DUREE_MAX_MINUTES}
                    step="15"
                    value={form.vehicle_duration_overrides?.[v] ?? ''}
                    onChange={e => onChange(changerDureeType(form as FormulairePrestation, v, e.target.value) as FormData)}
                    placeholder={form.duration_minutes || 'Durée de base'}
                    aria-label={`Durée ${t?.name ?? v} (minutes)`}
                    className={inputClass}
                  />
                  <span className="text-xs text-slate-400 shrink-0">min</span>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Options & suppléments */}
      <div>
        <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-2">
          Options & suppléments
          <span className="ml-1 text-slate-400 font-normal">(optionnel — proposé au client pendant la réservation)</span>
        </label>

        {form.addons.length > 0 && (
          <div className="space-y-1.5 mb-3">
            {form.addons.map(addon => (
              <div key={addon.id} className="px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg">
                <div className="flex items-center gap-2">
                  <input
                    list="addon-categories"
                    value={addon.category}
                    onChange={e => onChange({ ...form, addons: form.addons.map(a => a.id === addon.id ? { ...a, category: e.target.value } : a) })}
                    onBlur={e => { if (!e.target.value.trim()) onChange({ ...form, addons: form.addons.map(a => a.id === addon.id ? { ...a, category: 'Options' } : a) }) }}
                    aria-label={`Rubrique de l'option ${addon.label}`}
                    className="text-xs text-slate-500 dark:text-slate-400 shrink-0 w-32 truncate bg-transparent border-b border-dashed border-slate-300 dark:border-slate-600 focus:outline-none focus:border-blue-500"
                  />
                  <span className="flex-1 text-xs font-medium text-slate-700 dark:text-slate-300 truncate">{addon.label}</span>
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-400 shrink-0">+{addon.price}€</span>
                  {addon.duration_minutes ? <span className="text-xs text-slate-400 shrink-0">+{addon.duration_minutes}min</span> : null}
                  <button
                    type="button"
                    onClick={() => removeAddon(addon.id)}
                    className="text-red-400 hover:text-red-600 text-xs shrink-0 ml-1 transition-colors"
                  >✕</button>
                </div>
                {optionDecrite === addon.id ? (
                  <input
                    autoFocus
                    maxLength={DESCRIPTION_OPTION_MAX}
                    value={addon.description ?? ''}
                    onChange={e => onChange({ ...form, addons: form.addons.map(a => a.id === addon.id ? { ...a, description: e.target.value } : a) })}
                    onBlur={() => setOptionDecrite(null)}
                    placeholder="Une phrase que votre client lit avant de choisir"
                    className={inputClass + ' mt-1.5'}
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => setOptionDecrite(addon.id)}
                    className={`mt-1 block text-left text-xs ${addon.description ? 'text-slate-500 dark:text-slate-400' : 'text-blue-600 dark:text-blue-400 font-medium'}`}
                  >
                    {addon.description || '+ Ajouter une description'}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        <datalist id="addon-categories">
          {[...new Set(form.addons.map(a => a.category))].map(c => <option key={c} value={c} />)}
          <option value="Suppléments intérieur" />
          <option value="Suppléments extérieur" />
          <option value="Traitements spéciaux" />
        </datalist>

        {/* Sur téléphone, cinq éléments sur une ligne écrasaient la catégorie et
            le nom en deux cases vides : ils passent en pleine rangée au-dessus. */}
        <div className="grid grid-cols-6 sm:grid-cols-[1fr_1fr_5rem_5rem_auto] gap-2 items-end">
          <input
            list="addon-categories"
            value={draft.category}
            onChange={e => setDraft(d => ({ ...d, category: e.target.value }))}
            placeholder="Catégorie"
            className={inputClass + ' col-span-3 sm:col-span-1'}
          />
          <input
            value={draft.label}
            onChange={e => setDraft(d => ({ ...d, label: e.target.value }))}
            placeholder="Ex : Poils d'animaux"
            className={inputClass + ' col-span-3 sm:col-span-1'}
            onKeyDown={e => e.key === 'Enter' && addAddon()}
          />
          <div className="relative col-span-2 sm:col-span-1">
            <input
              type="number"
              min="0"
              value={draft.price}
              onChange={e => setDraft(d => ({ ...d, price: e.target.value }))}
              placeholder="15€"
              className={inputClass}
              onKeyDown={e => e.key === 'Enter' && addAddon()}
            />
          </div>
          <div className="relative col-span-2 sm:col-span-1">
            <input
              type="number"
              min="5"
              step="5"
              value={draft.duration_minutes}
              onChange={e => setDraft(d => ({ ...d, duration_minutes: e.target.value }))}
              placeholder="+min"
              className={inputClass}
              onKeyDown={e => e.key === 'Enter' && addAddon()}
            />
          </div>
          <button
            type="button"
            onClick={addAddon}
            disabled={!draft.label.trim() || !draft.price}
            className="col-span-2 sm:col-span-1 px-3 py-2 bg-slate-700 hover:bg-slate-800 dark:bg-slate-600 dark:hover:bg-slate-500 text-white text-xs font-semibold rounded-xl disabled:opacity-40 transition-colors whitespace-nowrap"
          >
            + Ajouter
          </button>
        </div>
        <input
          value={draft.description}
          onChange={e => setDraft(d => ({ ...d, description: e.target.value }))}
          maxLength={DESCRIPTION_OPTION_MAX}
          placeholder="Description de l'option (facultatif) : ce que ça comprend"
          className={inputClass + ' mt-2'}
          onKeyDown={e => e.key === 'Enter' && addAddon()}
        />
      </div>

      {manques.includes('duree_max') && (
        <p className={NOTE_BLOQUANTE}>{ERREUR_DUREE_MAX}</p>
      )}

      {joursProblematiques.length > 0 && (
        <div className="text-xs text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/50 rounded-lg px-3 py-2 space-y-1">
          {joursMemeSansOptions.length > 0 && (
            <p>
              Cette prestation dure {formatDureeFr(dureeBase)} : trop long pour votre {listeJours(joursMemeSansOptions)}, même sans option.
            </p>
          )}
          {joursSeulementAvecOptions.length > 0 && (
            <p>
              Options comprises, elle peut durer jusqu&apos;à {formatDureeFr(dureeAvecOptions)} : ça dépasse votre {listeJours(joursSeulementAvecOptions)} dès qu&apos;une option est cochée.
            </p>
          )}
        </div>
      )}

      {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}

      <div className="flex gap-2 pt-1">
        <button
          type="button"
          onClick={onSave}
          disabled={!canSave}
          className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg disabled:opacity-40 transition-colors"
        >
          {loading ? 'Enregistrement...' : 'Enregistrer'}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-2 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 text-xs font-semibold rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
        >
          Annuler
        </button>
      </div>
      {!loading && manques.length > 0 && (
        <p className="text-xs text-slate-500 dark:text-slate-400">{messageManques(manques)}</p>
      )}
    </div>
  )
}

export default function PrestationsManager({ services: initialServices, categories: initialCategories, availabilities, plafond = null }: { services: Service[]; categories: ServiceCategory[]; availabilities: Availability[]; plafond?: number | null }) {
  const [categories, setCategories] = useState(initialCategories)
  const [services, setServices] = useState(initialServices)
  const [showAdd, setShowAdd] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [form, setForm] = useState<FormData>(EMPTY)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  /** Refus de plafond, rendu comme une PROPOSITION et non comme une erreur.
   *  Réactiver une prestation quand le catalogue est plein n'est pas une faute
   *  du laveur : c'est le moment exact où l'offre supérieure lui sert à
   *  quelque chose. Une bannière rouge le ferait renoncer ; une proposition
   *  lui donne une porte — trois, en fait, dont une gratuite.
   *
   *  On retient la prestation VISÉE, pas seulement le message : sans elle,
   *  impossible de proposer un échange, on ne saurait pas quoi réactiver une
   *  fois la place libérée. */
  const [refusPlafond, setRefusPlafond] = useState<{ message: string; cible: Service } | null>(null)

  const actives = services.filter(sv => !estEnVeille(sv))
  const aRanger = aMettreEnVeille(actives.length, plafond)
  // Catalogue plein : on n'ouvre plus le formulaire. Le serveur refusait déjà
  // (403), mais après avoir laissé tout remplir — nom, prix, durée, types de
  // véhicules — pour finir sur un message d'erreur. Dire non avant de faire
  // travailler quelqu'un pour rien, c'est la moindre des politesses.
  const catalogueComplet = plafond !== null && actives.length >= plafond

  /** Met en veille ou reactive. L'etat local suit tout de suite : sans ca, le
   *  laveur clique et ne voit rien bouger jusqu'au rechargement — il reclique,
   *  et il a mis en veille deux prestations au lieu d'une. */
  async function basculerVeille(svc: Service) {
    const cible = !estEnVeille(svc)
    setError(null)
    setRefusPlafond(null)
    setLoading(true)
    const res = await fetch(`/api/services/${svc.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ en_veille: cible }),
    })
    if (res.ok) {
      setServices(prev => prev.map(x => (x.id === svc.id ? { ...x, en_veille: cible } : x)))
    } else {
      const corps = await res.json().catch(() => ({}))
      // 403 avec un quota : le catalogue est plein. Ce n'est pas une erreur à
      // signaler en rouge, c'est une offre à proposer.
      if (res.status === 403 && corps.quota) setRefusPlafond({ message: corps.error, cible: svc })
      else setError(corps.error ?? 'Impossible de modifier cette prestation')
    }
    setLoading(false)
  }

  /** Endort une prestation en ligne, puis remet la cible en service.
   *
   *  Dans CET ordre, et jamais l'inverse : réactiver d'abord échouerait, le
   *  plafond étant justement atteint. C'est aussi pour ça que le serveur reste
   *  la seule autorité — l'écran ne décide rien, il enchaîne deux demandes et
   *  lit les réponses.
   *
   *  Si la seconde échoue, on remet la première en ligne. Sans ce retour en
   *  arrière, le laveur perdrait une prestation sans en récupérer aucune :
   *  il aurait cliqué « Échanger » et se retrouverait avec moins qu'avant. */
  async function echangerVeille(idAEndormir: string): Promise<boolean> {
    const cible = refusPlafond?.cible
    if (!cible) return false
    setError(null)

    const endormir = await fetch(`/api/services/${idAEndormir}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ en_veille: true }),
    })
    if (!endormir.ok) {
      const corps = await endormir.json().catch(() => ({}))
      setError(corps.error ?? 'Impossible de mettre cette prestation en veille')
      return false
    }

    const reveiller = await fetch(`/api/services/${cible.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ en_veille: false }),
    })
    if (!reveiller.ok) {
      await fetch(`/api/services/${idAEndormir}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ en_veille: false }),
      }).catch(() => {})
      const corps = await reveiller.json().catch(() => ({}))
      setError(corps.error ?? 'Impossible de réactiver cette prestation')
      return false
    }

    setServices(prev => prev.map(x =>
      x.id === idAEndormir ? { ...x, en_veille: true }
      : x.id === cible.id  ? { ...x, en_veille: false }
      : x,
    ))
    return true
  }

  function categoryName(id: string | null): string | null {
    if (!id) return null
    return categories.find(c => c.id === id)?.name ?? null
  }

  function typeLabel(svc: Service, typeId: string): string {
    const cat = categories.find(c => c.id === svc.category_id)
    return cat?.types.find(t => t.id === typeId)?.name ?? typeId
  }

  function startAdd() {
    setEditId(null)
    // La première catégorie était déjà présélectionnée, mais sans ses types :
    // le formulaire s'ouvrait donc sur une catégorie choisie et aucune case
    // cochée, alors que passer par le menu déroulant les aurait toutes
    // cochées. On aligne les deux chemins.
    const premiere = categories[0]
    setForm({
      ...EMPTY,
      category_id: premiere?.id ?? '',
      vehicle_types: (premiere?.types ?? []).map(t => t.id),
    })
    setError(null)
    setShowAdd(true)
  }

  function startEdit(svc: Service) {
    setShowAdd(false)
    setError(null)
    setForm({
      category_id: svc.category_id ?? '',
      name: svc.name,
      description: svc.description ?? '',
      price: String(svc.price),
      duration_minutes: String(svc.duration_minutes),
      vehicle_types: [...svc.vehicle_types],
      vehicle_price_overrides: { ...(svc.vehicle_price_overrides ?? {}) },
      ...(svc.vehicle_duration_overrides == null ? {} : { vehicle_duration_overrides: { ...svc.vehicle_duration_overrides } }),
      addons: [...(svc.addons ?? [])],
    })
    setEditId(svc.id)
  }

  function cancelForm() {
    setShowAdd(false)
    setEditId(null)
    setForm(EMPTY)
    setError(null)
  }

  function payload() {
    return {
      category_id: form.category_id || null,
      name: form.name,
      description: form.description.trim() || null,
      price: Number(form.price),
      duration_minutes: Number(form.duration_minutes),
      vehicle_types: form.vehicle_types,
      vehicle_price_overrides: form.vehicle_price_overrides,
      ...(form.vehicle_duration_overrides === undefined ? {} : { vehicle_duration_overrides: form.vehicle_duration_overrides }),
      addons: form.addons,
    }
  }

  async function add() {
    setLoading(true)
    setError(null)
    const res = await fetch('/api/services', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload()),
    })
    const json = await res.json()
    if (!res.ok) {
      setError(json.error ?? 'Erreur lors de la création')
      setLoading(false)
      return
    }
    setServices(s => [...s, json.data])
    cancelForm()
    setLoading(false)
  }

  async function update() {
    if (!editId) return
    setLoading(true)
    setError(null)
    const res = await fetch(`/api/services/${editId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload()),
    })
    const json = await res.json()
    if (!res.ok) {
      setError(json.error ?? 'Erreur lors de la modification')
      setLoading(false)
      return
    }
    setServices(s => s.map(svc => svc.id === editId
      ? { ...svc, category_id: form.category_id || null, name: form.name, description: form.description.trim() || null, price: Number(form.price), duration_minutes: Number(form.duration_minutes), vehicle_types: form.vehicle_types, vehicle_price_overrides: form.vehicle_price_overrides, ...(form.vehicle_duration_overrides === undefined ? {} : { vehicle_duration_overrides: form.vehicle_duration_overrides }), addons: form.addons }
      : svc
    ))
    cancelForm()
    setLoading(false)
  }

  async function remove(id: string) {
    if (!confirm('Supprimer cette prestation ?')) return
    const res = await fetch(`/api/services/${id}`, { method: 'DELETE' })
    if (res.ok) setServices(s => s.filter(svc => svc.id !== id))
  }

  return (
    <div className="space-y-6">
      <CategoriesManager categories={categories} setCategories={setCategories} />

      <div className="border-t border-slate-200 dark:border-slate-800 pt-5 space-y-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Prestations</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Les lavages proposés à vos clients, rattachés à une catégorie.</p>
          {plafond !== null && (
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 mt-1.5">
              {actives.length} / {plafond} affichée{plafond > 1 ? 's' : ''} sur votre page de réservation
            </p>
          )}
        </div>

        {/* Trop de prestations pour l'offre : on ne choisit PAS à sa place.
            Effacer casserait les rendez-vous qui la référencent, et choisir
            d'autorité lui retirerait sa prestation la plus rentable sans le
            prévenir. On lui montre le compte et on le laisse trancher. */}
        {aRanger > 0 && (
          <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-2xl p-4">
            <p className="text-sm font-bold text-amber-900 dark:text-amber-200">
              Choisissez les {plafond} prestations à garder en ligne
            </p>
            <p className="text-xs text-amber-800 dark:text-amber-300/90 mt-1.5 leading-relaxed">
              Votre offre en affiche {plafond} au maximum, vous en avez {actives.length}.
              En attendant votre choix, votre page montre les {plafond} premières — les autres
              sont déjà invisibles pour vos clients. Rien n’est effacé.
            </p>
            <button
              type="button"
              onClick={() => { window.location.href = '/prestations-a-choisir' }}
              className="mt-3 px-4 py-2 bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold rounded-lg transition-colors"
            >
              Choisir maintenant
            </button>
          </div>
        )}

        {services.length === 0 && !showAdd && categories.length > 0 && (
          <div className="text-center py-10 text-slate-400 dark:text-slate-500 text-sm">
            Aucune prestation — ajoutez-en une ci-dessous
          </div>
        )}

        {services.map(svc => (
          <div key={svc.id}>
            {editId === svc.id ? (
              <ServiceForm
                form={form}
                categories={categories}
                sansCategorie={categories.some(c => c.id === svc.category_id)
                  ? null
                  : { vehicle_types: [...svc.vehicle_types], vehicle_price_overrides: { ...(svc.vehicle_price_overrides ?? {}) } }}
                availabilities={availabilities}
                onChange={setForm}
                onSave={update}
                onCancel={cancelForm}
                loading={loading}
                error={error}
              />
            ) : (
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-4 flex items-center gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className={`font-semibold text-sm ${estEnVeille(svc) ? 'text-slate-400 dark:text-slate-500 line-through' : 'text-slate-900 dark:text-slate-100'}`}>{svc.name}</p>
                    {estEnVeille(svc) && (
                      <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                        En veille
                      </span>
                    )}
                    {categoryName(svc.category_id) && (
                      <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400">
                        {categoryName(svc.category_id)}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {svc.price}€ · {svc.duration_minutes} min
                    {svc.vehicle_types.length > 0 && ` · ${svc.vehicle_types.map(t => typeLabel(svc, t)).join(', ')}`}
                  </p>
                  {!estReservable(svc) && (
                    <p className="text-xs font-medium text-red-600 dark:text-red-400 mt-1">
                      Invisible pour vos clients : aucun type coché. Modifiez-la pour en choisir un.
                    </p>
                  )}
                </div>
                <div className="flex gap-2 shrink-0">
                  <button
                    onClick={() => basculerVeille(svc)}
                    disabled={loading}
                    className={`px-3 py-1.5 text-xs font-medium border rounded-lg transition-colors disabled:opacity-40 ${
                      estEnVeille(svc)
                        ? 'text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                        : 'text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {estEnVeille(svc) ? 'Réactiver' : 'Mettre en veille'}
                  </button>
                  <button
                    onClick={() => startEdit(svc)}
                    className="px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    Modifier
                  </button>
                  <button
                    onClick={() => remove(svc.id)}
                    className="px-3 py-1.5 text-xs font-medium text-red-600 dark:text-red-400 border border-red-200 dark:border-red-800 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors"
                  >
                    Supprimer
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}

        {showAdd && (
          <ServiceForm
            form={form}
            categories={categories}
            sansCategorie={null}
            availabilities={availabilities}
            onChange={setForm}
            onSave={add}
            onCancel={cancelForm}
            loading={loading}
            error={error}
          />
        )}

        {/* Sans catégorie, une prestation n'aurait aucun type à proposer : on
            ne montre pas un formulaire qui mène à une impasse, on dit par où
            commencer. */}
        {!showAdd && editId === null && categories.length === 0 && (
          <div data-visite-cible="prestations" className="rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 px-4 py-6 text-center">
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">Commencez par créer une catégorie, juste au-dessus</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm mx-auto">
              Elle liste ce que vos clients peuvent choisir, par exemple Voiture avec Citadine, Berline, SUV.
              Vos prestations s&apos;ajoutent ensuite ici.
            </p>
          </div>
        )}

        {!showAdd && editId === null && categories.length > 0 && (
          catalogueComplet ? (
            <div className="w-full py-4 px-4 border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-xl text-center">
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                Catalogue complet — {plafond} prestations sur votre offre
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Passez à l’offre Starter pour un catalogue illimité, ou modifiez
                une prestation existante.
              </p>
              <Link
                href="/dashboard/abonnement"
                className="inline-block mt-3 px-4 py-2 rounded-xl bg-[#1651E8] text-white text-sm font-semibold transition-transform active:scale-[0.97]"
              >
                Voir les offres
              </Link>
            </div>
          ) : (
            <button
              onClick={startAdd}
              data-visite-cible="prestations"
              className="w-full py-3 border-2 border-dashed border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:border-blue-400 hover:text-blue-600 dark:hover:text-blue-400 rounded-xl text-sm font-medium transition-colors"
            >
              + Ajouter une prestation
            </button>
          )
        )}
      </div>

      {/* En fenêtre, plus en encadré : l'encadré vivait au milieu de la liste,
          sous le pouce, et après un clic sur « Réactiver » il apparaissait hors
          écran — on croyait que rien ne s'était passé. */}
      {refusPlafond && (
        <PlafondCatalogueModal
          message={refusPlafond.message}
          cible={{ id: refusPlafond.cible.id, name: refusPlafond.cible.name }}
          actives={actives.map(sv => ({ id: sv.id, name: sv.name }))}
          onEchanger={echangerVeille}
          onFermer={() => setRefusPlafond(null)}
        />
      )}
    </div>
  )
}
