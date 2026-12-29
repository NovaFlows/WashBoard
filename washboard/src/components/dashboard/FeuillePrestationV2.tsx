'use client'

import { useMemo, useRef, useState } from 'react'
import { X } from 'lucide-react'
import type { Availability, Service, ServiceCategory } from '@/types'
import { Feuille, BOUTON, CHAMP, ETIQUETTE, PRESSION, corps, corpsFort, puce } from '@/components/dashboard/FeuilleV2'
import { Constat, Interrupteur, Repliable, TEXTE_ROUGE } from '@/components/dashboard/PrestationsUiV2'
import { MESSAGE_LIEU_ADAPTE } from '@/lib/lieuAdapte'
import { CHOIX_LIEU_PRESTATION, lieuRestreintValide } from '@/lib/centreAuto'
import { identifiantsCentresValides } from '@/lib/centreAuto'
import { HEURES_PROPOSEES, MAX_HEURES_DEBUT, heuresDebutValides, libelleHeure, resumeHeures } from '@/lib/heuresPrestation'
import { champsManquants, messageManques, DUREE_MAX_MINUTES, ERREUR_DUREE_MAX, ERREUR_SANS_TYPE } from '@/lib/prestation'
import {
  DESCRIPTION_PRESTATION_MAX, basculerType, categoriesOptionProposees, categorieOptionNormalisee, changerCategorie, changerDureeType, changerPrixType, nomDuType, nouvelleOption, phrasesDuree,
  resumeDescription, resumeOptions, resumePrixParType, retirerOrphelins, sansCategorieDe, typesOrphelins,
  type BrouillonOption, type FormulairePrestation,
} from '@/lib/prestationForm'
import { DESCRIPTION_OPTION_MAX } from '@/lib/optionsRubriques'
import { prestationSurDevis } from '@/lib/surDevis'
import { useGrandEcran } from '@/hooks/useGrandEcran'
import { useT } from '@/components/i18n/I18nProvider'

// Édition d'une prestation, en feuille du bas — refonte 2026, réservée à la PWA
// installée (ouverte par PrestationsV2.tsx uniquement ; le site garde
// `admin/PrestationsManager.tsx`, inchangé). Mêmes champs, mêmes règles que ce
// formulaire (voir `lib/prestationForm.ts` : la liste des règles reprises).
//
// Ce que la feuille NE change PAS : une prestation sans type reste refusée (le
// bouton reste grisé, la route refuse aussi), la durée est plafonnée à 8 h,
// l'avertissement de durée n'est jamais bloquant, la description vide devient
// `null`.
//
// Choix de forme (validés par `designer`) : ce qu'on remplit toujours d'abord
// (nom, prix, durée, types), puis trois sections REPLIÉES avec leur résumé (prix
// par type, options, description) ; suppression en lien texte au bas du corps,
// jamais dans le pied où un doigt mouillé la toucherait à la place d'Enregistrer.
//
// Sur ordinateur (demande de Yanis, 2026-12-29) : une grande fenêtre à deux colonnes, dans le
// même ordre que sur téléphone — à gauche l'essentiel (nom, prix, types, prix par type), à droite
// le reste. Les sections sont déjà ouvertes, sauf « Heures de début » (rarement réglé, son résumé
// suffit), les champs sont plus fins, et « Supprimer » passe dans le pied, à l'opposé
// d'Enregistrer (à la souris, le risque d'erreur du doigt n'existe pas).
const CHAMPS_FINS = '[&_input]:!h-10 [&_input]:!text-[14.5px] [&_select]:!h-10 [&_select]:!text-[14.5px] [&_textarea]:!text-[14.5px] [&_button[aria-pressed]]:!h-9'

const NOUVELLE = '__nouvelle__'

type Section = 'prix' | 'options' | 'description' | 'heures'

type Props = {
  /** `null` : création. */
  service: Service | null
  formulaireInitial: FormulairePrestation
  categories: ServiceCategory[]
  /** Toutes les prestations : sert à proposer les catégories d'options déjà employées ailleurs. */
  services: Service[]
  availabilities: Availability[]
  /** Rend `null` si l'enregistrement a réussi (le parent ferme alors la feuille), sinon la phrase d'erreur. */
  onEnregistrer: (form: FormulairePrestation) => Promise<string | null>
  /** Ouvre la confirmation de suppression (absent à la création). */
  onSupprimer?: () => void
  /** Mise en veille — absent à la création. Sert au plafond de catalogue des
   *  offres 2026, et à retirer de la page une prestation déjà réservée (qui ne
   *  se supprime pas). Endormir est toujours permis ;
   *  rallumer peut être refusé si le catalogue est déjà plein, et `refus` porte
   *  alors la phrase à lire. */
  veille?: {
    enVeille: boolean
    enCours: boolean
    refus: string | null
    onBasculer: () => void
  }
  /** `false` : le laveur ne demande pas le type de véhicule, seul le prix principal compte. */
  typeDemande?: boolean
  /** « Sur devis » proposé à la place du prix ; `allume` : l'onglet devis est déjà sur sa page. Absent : pas ouvert à ce laveur. */
  devis?: { allume: boolean }
  /** Le laveur propose déplacement ET centre auto : le choix « où se fait-elle » est montré. */
  lieuxMixtes?: boolean
  /** Centres du laveur (avec identifiant) : « dans quels centres » est montré s'il y en a plusieurs. */
  centresProposes?: { id: string; nom: string; adresse: string }[]
  onClose: () => void
}

function Titre({ children }: { children: string }) {
  return <h3 className={`text-[15px] ${corpsFort}`}>{children}</h3>
}

function Champ({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className={ETIQUETTE}>{label}</label>
      {children}
    </div>
  )
}

export default function FeuillePrestationV2({
  service, formulaireInitial, categories, services, availabilities, onEnregistrer, onSupprimer, veille, typeDemande = true, devis, lieuxMixtes = false, centresProposes = [], onClose,
}: Props) {
  const tr = useT()
  const grandEcran = useGrandEcran()
  const [form, setForm] = useState(formulaireInitial)
  const [surDevis, setSurDevis] = useState(() => !!devis && !!service && prestationSurDevis(service))
  // Ce que « sur devis » remplace, rendu si le laveur change d'avis avant d'enregistrer.
  const [avantDevis, setAvantDevis] = useState({ price: '', duration_minutes: formulaireInitial.duration_minutes, vehicle_price_overrides: {} as Record<string, number> })
  function basculerSurDevis() {
    if (surDevis) setForm(f => ({ ...f, ...avantDevis }))
    else {
      setAvantDevis({ price: form.price, duration_minutes: form.duration_minutes, vehicle_price_overrides: form.vehicle_price_overrides })
      // La durée se choisit devis par devis : celle de la prestation n'est qu'une valeur valable.
      setForm(f => ({ ...f, price: '0', duration_minutes: f.duration_minutes || '60', vehicle_price_overrides: {} }))
    }
    setSurDevis(!surDevis)
  }
  const [enCours, setEnCours] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const [ouvert, setOuvert] = useState<Partial<Record<Section, boolean>>>({})
  // Tant que le laveur n'a pas plié ou déplié lui-même : tout replié sur téléphone, ouvert sur ordinateur.
  const estOuvert = (cle: Section) => ouvert[cle] ?? (grandEcran && cle !== 'heures')
  const verrou = useRef(false)

  const sansCategorie = useMemo(() => (service ? sansCategorieDe(service, categories) : null), [service, categories])
  const categorie = categories.find(c => c.id === form.category_id)
  const typesDispos = categorie?.types ?? []
  const orphelins = typesOrphelins(form.vehicle_types, categorie)

  // Options : les catégories proposées sont figées à l'ouverture (elles ne se
  // réordonnent pas à chaque ajout) et s'allongent quand on en crée une.
  const [puces, setPuces] = useState(() =>
    categoriesOptionProposees(formulaireInitial.addons, services.filter(s => s.id !== service?.id)),
  )
  const [choixCategorie, setChoixCategorie] = useState<string>(() => puces[0])
  const [categorieSaisie, setCategorieSaisie] = useState('')
  const [brouillon, setBrouillon] = useState({ label: '', price: '', duration_minutes: '', description: '' })
  const [optionDecrite, setOptionDecrite] = useState<string | null>(null)
  // Option dont on tape la nouvelle rubrique (choix « Nouvelle rubrique… » du menu).
  const [optionRubrique, setOptionRubrique] = useState<{ id: string; saisie: string } | null>(null)

  function changerRubrique(id: string, rubrique: string) {
    const nom = categorieOptionNormalisee(rubrique, puces)
    setForm(f => ({ ...f, addons: f.addons.map(x => x.id === id ? { ...x, category: nom } : x) }))
    if (!puces.includes(nom)) setPuces(p => [...p, nom])
    setOptionRubrique(null)
  }

  const manques = champsManquants(form)
  const phrasesManques = [
    manques.includes('duree_max') ? ERREUR_DUREE_MAX : null,
    messageManques(manques),
  ].filter((p): p is string => !!p)
  const avertissementsDuree = phrasesDuree(availabilities, form)
  const peutEnregistrer = manques.length === 0 && !enCours

  const optionPrete = nouvelleOption(
    { ...brouillon, category: choixCategorie === NOUVELLE ? categorieSaisie : choixCategorie },
    puces,
    'apercu',
  )

  function ajouterOption() {
    const opt = nouvelleOption(
      { ...brouillon, category: choixCategorie === NOUVELLE ? categorieSaisie : choixCategorie },
      puces,
      crypto.randomUUID(),
    )
    if (!opt) return
    setForm(f => ({ ...f, addons: [...f.addons, opt] }))
    if (!puces.includes(opt.category)) setPuces(p => [...p, opt.category])
    setChoixCategorie(opt.category)
    setCategorieSaisie('')
    setBrouillon({ label: '', price: '', duration_minutes: '', description: '' })
  }

  async function enregistrer() {
    if (!peutEnregistrer || verrou.current) return
    verrou.current = true
    setEnCours(true)
    setErreur(null)
    try {
      const message = await onEnregistrer(form)
      if (message) setErreur(message)
    } finally {
      verrou.current = false
      setEnCours(false)
    }
  }

  const basculer = (cle: Section) => setOuvert(o => ({ ...o, [cle]: !estOuvert(cle) }))
  const majBrouillon = (champ: keyof BrouillonOption, valeur: string) => setBrouillon(b => ({ ...b, [champ]: valeur }))

  const pied = (
    <div>
      {avertissementsDuree.length > 0 && (
        <div className="mb-3 space-y-1">
          <Constat ton="ambre" role="status">
            {tr('Trop long pour certains de vos jours d’ouverture. Vous pouvez enregistrer quand même.')}
          </Constat>
          {avertissementsDuree.map(p => (
            <p key={p} className={`pl-[15px] text-[13px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>{p}</p>
          ))}
        </div>
      )}
      {erreur && (
        <div className="mb-3"><Constat ton="rouge" role="alert">{erreur}</Constat></div>
      )}
      {!enCours && phrasesManques.length > 0 && (
        <div className="mb-3 space-y-0.5">
          {phrasesManques.map(p => (
            <p key={p} className={`text-[13px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>{p}</p>
          ))}
        </div>
      )}
      <div className="flex gap-2.5">
        {grandEcran && service && onSupprimer && (
          <button
            type="button"
            onClick={onSupprimer}
            className={`${BOUTON} -ml-3 mr-auto !px-3 !text-[14px] hover:bg-[color:var(--v2-filet)]`}
            style={{ color: TEXTE_ROUGE, ...PRESSION }}
          >
            {tr('Supprimer cette prestation')}
          </button>
        )}
        <button
          type="button"
          onClick={onClose}
          className={`${BOUTON} ${grandEcran ? 'w-36' : 'flex-1'} ${grandEcran && !(service && onSupprimer) ? 'ml-auto' : ''} border border-[color:var(--v2-filet-fort)] text-[color:var(--v2-color-encre)]`}
          style={PRESSION}
        >
          {tr('Annuler')}
        </button>
        <button
          type="button"
          onClick={enregistrer}
          disabled={!peutEnregistrer}
          className={`${BOUTON} ${grandEcran ? 'w-52' : 'flex-[1.4]'} text-white`}
          style={{ background: 'var(--v2-color-accent)', ...PRESSION }}
        >
          {enCours ? tr('Enregistrement…') : tr('Enregistrer')}
        </button>
      </div>
    </div>
  )

  return (
    <Feuille
      titre={service ? tr('Modifier la prestation') : tr('Nouvelle prestation')}
      onClose={onClose}
      pied={pied}
      large={grandEcran}
    >
      <div className={grandEcran ? `grid grid-cols-2 ${CHAMPS_FINS}` : undefined}>
        <div className={grandEcran ? 'min-w-0 pr-7' : undefined}>
        <div className="space-y-3 pb-5">
          <Champ id="presta-nom" label={tr('Nom de la prestation')}>
            <input
              id="presta-nom"
              type="text"
              autoComplete="off"
              enterKeyHint="next"
              placeholder={tr('Lavage intérieur + extérieur')}
              value={form.name}
              onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
              className={CHAMP}
            />
          </Champ>
          {devis && (
            <div className="flex items-center gap-1">
              <div className="min-w-0 flex-1">
                <p className={`text-[15px] ${corpsFort}`}>{tr('Sur devis')}</p>
                <p className={`mt-0.5 text-[13px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>
                  {!surDevis ? tr('Pas de prix fixe : le client envoie ses photos et vous lui répondez avec un prix.')
                    : devis.allume ? tr('Votre page affiche « Sur devis » et un bouton « Faire mon devis ». Vous fixez le prix et la durée pour chaque demande.')
                    : tr('Votre page affiche « Sur devis » et un bouton « Faire mon devis ». L’onglet « Demander un devis » s’allume tout seul quand vous enregistrez.')}
                </p>
              </div>
              <Interrupteur actif={surDevis} enCours={false} libelle={tr('Mettre cette prestation sur devis')} onClick={basculerSurDevis} />
            </div>
          )}
          {!surDevis && <><div className="flex gap-3">
            <div className="min-w-0 flex-1">
              <Champ id="presta-prix" label={tr('Prix (€)')}>
                <input
                  id="presta-prix"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  placeholder="80"
                  value={form.price}
                  onChange={e => setForm(f => ({ ...f, price: e.target.value }))}
                  className={`${CHAMP} tabular-nums`}
                />
              </Champ>
            </div>
            <div className="min-w-0 flex-1">
              <Champ id="presta-duree" label={tr('Durée (min)')}>
                <input
                  id="presta-duree"
                  type="number"
                  inputMode="numeric"
                  min="15"
                  max={DUREE_MAX_MINUTES}
                  step="15"
                  placeholder="90"
                  value={form.duration_minutes}
                  onChange={e => setForm(f => ({ ...f, duration_minutes: e.target.value }))}
                  className={`${CHAMP} tabular-nums`}
                />
              </Champ>
            </div>
          </div>
          <p className={`text-[12px] ${corps} text-[color:var(--v2-color-gris)]`}>
            {tr('Durée par tranches de 15 minutes, 8 h au plus.')}
          </p>
          {!typeDemande && (
            <p className={`text-[12px] ${corps} text-[color:var(--v2-color-gris)]`}>
              {tr('Vous ne demandez pas le type de véhicule : vos clients paient ce prix, quel que soit leur véhicule.')}
            </p>
          )}</>}
        </div>

        <section className="space-y-3 border-t border-[color:var(--v2-filet)] py-5">
          <Titre>{tr('Pour quels types')}</Titre>
          {categories.length === 0 ? (
            <Constat ton="rouge">{tr('Créez d’abord une catégorie (retour à la liste, « Ajouter une catégorie »).')}</Constat>
          ) : (
            <Champ id="presta-categorie" label={tr('Catégorie')}>
              <select
                id="presta-categorie"
                value={form.category_id}
                onChange={e => setForm(f => changerCategorie(f, e.target.value, categories, sansCategorie))}
                className={CHAMP}
              >
                {sansCategorie && <option value="">{tr('— Sans catégorie —')}</option>}
                {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </Champ>
          )}

          {!categorie ? (
            form.vehicle_types.length > 0 ? (
              <p className={`text-[13px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>
                {tr('Cette prestation garde ses types actuels. Choisissez une catégorie pour les modifier.')}
              </p>
            ) : categories.length > 0 ? (
              <Constat ton="rouge">{tr('Choisissez une catégorie puis cochez au moins un type : sans type, vos clients ne peuvent pas réserver cette prestation.')}</Constat>
            ) : null
          ) : typesDispos.length === 0 ? (
            <Constat ton="rouge">{tr('Cette catégorie n’a aucun type : vos clients n’auraient rien à choisir. Ajoutez-en depuis « Modifier », sur le titre de la catégorie.')}</Constat>
          ) : (
            <>
              <div className="flex flex-wrap gap-2" role="group" aria-label={tr('Types proposés')}>
                {typesDispos.map(t => {
                  const actif = form.vehicle_types.includes(t.id)
                  return (
                    <button
                      key={t.id}
                      type="button"
                      data-testid="type-prestation"
                      aria-pressed={actif}
                      onClick={() => setForm(f => basculerType(f, t.id))}
                      className={puce(actif)}
                      style={PRESSION}
                    >
                      {t.name}
                    </button>
                  )
                })}
              </div>
              {form.vehicle_types.length === 0 && <Constat ton="rouge">{ERREUR_SANS_TYPE}</Constat>}
            </>
          )}

          {orphelins.length > 0 && (
            <div className="space-y-1">
              <Constat ton="ambre">{tr('{v0} dans « {name} » : vos clients {v2} voient sous un nom brut.', { v0: orphelins.length === 1 ? tr('Un type coché n’existe plus') : tr('{length} types cochés n’existent plus', { length: orphelins.length }), name: categorie?.name, v2: orphelins.length === 1 ? 'le' : 'les' })}</Constat>
              <button
                type="button"
                onClick={() => setForm(f => retirerOrphelins(f, categorie))}
                className={`flex min-h-11 items-center pl-[15px] text-[13.5px] ${corpsFort} text-[color:var(--v2-color-encre)] underline underline-offset-4`}
              >
                {orphelins.length === 1 ? tr('Le retirer') : tr('Les retirer')}
              </button>
            </div>
          )}
        </section>

        {!surDevis && <Repliable id="presta-prix-type" titre={tr('Prix et durée par type')} resume={resumePrixParType(form)} ouvert={estOuvert('prix')} onBascule={() => basculer('prix')}>
          {!typeDemande && (
            <p className={`mb-2 text-[13px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>
              {tr('Pas utilisés tant que vous ne demandez pas le type de véhicule. Ils reviennent si vous le redemandez.')}
            </p>
          )}
          {form.vehicle_types.length === 0 ? (
            <p className={`text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>{tr('Cochez d’abord au moins un type.')}</p>
          ) : (
            <div className="space-y-2">
              <p className={`text-[13px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>
                {tr('Laissez vide pour garder le prix et la durée de base.')} {tr('Un SUV prend plus de temps ? Indiquez sa durée en minutes : l’agenda bloquera le bon créneau.')}{devis ? ` ${tr('Mettez 0 pour un type sur devis.')}` : ''}
              </p>
              {form.vehicle_types.map(id => (
                <div key={id} className="flex items-center gap-3">
                  <label htmlFor={`prix-${id}`} className={`min-w-0 flex-1 truncate text-[14.5px] ${corps}`}>
                    {nomDuType(id, categorie)}
                  </label>
                  <input
                    id={`prix-${id}`}
                    type="number"
                    inputMode="decimal"
                    min="0"
                    value={form.vehicle_price_overrides[id] ?? ''}
                    onChange={e => setForm(f => changerPrixType(f, id, e.target.value))}
                    placeholder={form.price || tr('Base')}
                    aria-label={`${tr('Prix')} ${nomDuType(id, categorie)}`}
                    className={`${CHAMP} !w-20 shrink-0 tabular-nums`}
                  />
                  <span className={`w-3 shrink-0 text-[14px] ${corps} text-[color:var(--v2-color-gris)]`}>€</span>
                  <input
                    id={`duree-${id}`}
                    type="number"
                    inputMode="numeric"
                    min="15"
                    max={DUREE_MAX_MINUTES}
                    step="15"
                    value={form.vehicle_duration_overrides?.[id] ?? ''}
                    onChange={e => setForm(f => changerDureeType(f, id, e.target.value))}
                    placeholder={form.duration_minutes || tr('Base')}
                    aria-label={`${tr('Durée (min)')} ${nomDuType(id, categorie)}`}
                    className={`${CHAMP} !w-20 shrink-0 tabular-nums`}
                  />
                  <span className={`w-7 shrink-0 text-[14px] ${corps} text-[color:var(--v2-color-gris)]`}>min</span>
                </div>
              ))}
            </div>
          )}
        </Repliable>}
        </div>

        <div className={grandEcran ? 'min-w-0 border-l border-[color:var(--v2-filet)] pl-7 [&>section:first-child]:border-t-0' : undefined}>

        <Repliable id="presta-options" titre={tr('Options et suppléments')} resume={resumeOptions(form)} ouvert={estOuvert('options')} onBascule={() => basculer('options')}>
          <p className={`text-[13px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>
            {tr('Proposées à votre client pendant la réservation, en plus du prix de base.')}
          </p>

          {form.addons.length > 0 && (
            <ul className="mt-2 divide-y divide-[color:var(--v2-filet)]">
              {form.addons.map(a => (
                <li key={a.id} className="py-1 pl-0">
                  <div className="flex items-center gap-2">
                    <span className="min-w-0 flex-1">
                      <span className={`block truncate text-[14.5px] ${corpsFort}`}>{a.label}</span>
                    </span>
                    <span className={`shrink-0 text-right text-[13.5px] ${corps} tabular-nums`}>
                      +{a.price} €{a.duration_minutes ? <span className="text-[color:var(--v2-color-gris)]">{tr('· +{duration_minutes} min', { duration_minutes: a.duration_minutes })}</span> : null}
                    </span>
                    <button
                      type="button"
                      onClick={() => setForm(f => ({ ...f, addons: f.addons.filter(x => x.id !== a.id) }))}
                      aria-label={tr('Retirer l’option {label}', { label: a.label })}
                      className="flex h-11 w-11 shrink-0 items-center justify-center text-[color:var(--v2-color-gris)]"
                    >
                      <X size={18} strokeWidth={2} />
                    </button>
                  </div>
                  {optionRubrique?.id === a.id ? (
                    <input
                      type="text"
                      autoComplete="off"
                      autoFocus
                      aria-label={tr('Nom de la nouvelle rubrique')}
                      placeholder={tr('Ex : Extras')}
                      value={optionRubrique.saisie}
                      onChange={e => setOptionRubrique({ id: a.id, saisie: e.target.value })}
                      onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); changerRubrique(a.id, optionRubrique.saisie) } }}
                      onBlur={() => { if (optionRubrique.saisie.trim()) changerRubrique(a.id, optionRubrique.saisie); else setOptionRubrique(null) }}
                      className={`${CHAMP} mb-1`}
                    />
                  ) : (
                    <select
                      aria-label={tr('Rubrique de l’option {label}', { label: a.label })}
                      value={a.category}
                      onChange={e => e.target.value === NOUVELLE ? setOptionRubrique({ id: a.id, saisie: '' }) : changerRubrique(a.id, e.target.value)}
                      className={`${CHAMP} mb-1 !h-11 text-[13.5px]`}
                    >
                      {!puces.includes(a.category) && <option value={a.category}>{a.category}</option>}
                      {puces.map(c => <option key={c} value={c}>{c}</option>)}
                      <option value={NOUVELLE}>{tr('Nouvelle rubrique…')}</option>
                    </select>
                  )}
                  {optionDecrite === a.id ? (
                    <input
                      type="text"
                      autoComplete="off"
                      autoFocus
                      maxLength={DESCRIPTION_OPTION_MAX}
                      aria-label={tr('Description de l’option {label}', { label: a.label })}
                      placeholder={tr('Une phrase que votre client lit avant de choisir')}
                      value={a.description ?? ''}
                      onChange={e => setForm(f => ({ ...f, addons: f.addons.map(x => x.id === a.id ? { ...x, description: e.target.value } : x) }))}
                      onBlur={() => setOptionDecrite(null)}
                      className={`${CHAMP} mb-1`}
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => setOptionDecrite(a.id)}
                      className={`-mt-1 flex min-h-11 w-full items-center text-left text-[13px] leading-snug ${a.description ? corps : corpsFort} ${a.description ? 'text-[color:var(--v2-color-gris)]' : ''}`}
                      style={a.description ? undefined : { color: 'var(--v2-color-accent)' }}
                    >
                      {a.description || tr('+ Ajouter une description')}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}

          <div className="mt-4 space-y-3">
            <div>
              <p className={ETIQUETTE}>{tr('Rubrique de la nouvelle option')}</p>
              <div className="flex flex-wrap gap-2" role="group" aria-label={tr('Rubrique de l’option')}>
                {puces.map(c => (
                  <button
                    key={c}
                    type="button"
                    aria-pressed={choixCategorie === c}
                    onClick={() => setChoixCategorie(c)}
                    className={puce(choixCategorie === c)}
                    style={PRESSION}
                  >
                    {c}
                  </button>
                ))}
                <button
                  type="button"
                  aria-pressed={choixCategorie === NOUVELLE}
                  onClick={() => setChoixCategorie(NOUVELLE)}
                  className={puce(choixCategorie === NOUVELLE)}
                  style={PRESSION}
                >
                  {tr('Nouvelle rubrique')}
                </button>
              </div>
              {choixCategorie === NOUVELLE && (
                <input
                  type="text"
                  autoComplete="off"
                  aria-label={tr('Nom de la nouvelle rubrique')}
                  placeholder={tr('Ex : Extras')}
                  value={categorieSaisie}
                  onChange={e => setCategorieSaisie(e.target.value)}
                  className={`${CHAMP} mt-2.5`}
                />
              )}
            </div>

            <input
              type="text"
              autoComplete="off"
              enterKeyHint="next"
              aria-label={tr('Libellé de l’option')}
              placeholder={tr('Ex : Poils d’animaux')}
              value={brouillon.label}
              onChange={e => majBrouillon('label', e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); ajouterOption() } }}
              className={CHAMP}
            />
            <input
              type="text"
              autoComplete="off"
              maxLength={DESCRIPTION_OPTION_MAX}
              aria-label={tr('Description de l’option (facultatif)')}
              placeholder={tr('Description (facultatif) : ce que ça comprend')}
              value={brouillon.description}
              onChange={e => majBrouillon('description', e.target.value)}
              className={CHAMP}
            />
            <div className="flex items-center gap-2.5">
              <input
                type="number"
                inputMode="decimal"
                min="0"
                aria-label={tr('Prix de l’option en euros')}
                placeholder={tr('Prix €')}
                value={brouillon.price}
                onChange={e => majBrouillon('price', e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); ajouterOption() } }}
                className={`${CHAMP} !w-[5.5rem] shrink-0 tabular-nums`}
              />
              <input
                type="number"
                inputMode="numeric"
                min="5"
                step="5"
                aria-label={tr('Durée supplémentaire de l’option en minutes')}
                placeholder={tr('+ min')}
                value={brouillon.duration_minutes}
                onChange={e => majBrouillon('duration_minutes', e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); ajouterOption() } }}
                className={`${CHAMP} !w-[5.5rem] shrink-0 tabular-nums`}
              />
              <button
                type="button"
                onClick={ajouterOption}
                disabled={!optionPrete}
                className={`${BOUTON} min-w-0 flex-1 border border-[color:var(--v2-color-encre)] text-[color:var(--v2-color-encre)]`}
                style={PRESSION}
              >
                {tr('Ajouter')}
              </button>
            </div>
          </div>
        </Repliable>

        <Repliable id="presta-description" titre={tr('Description')} resume={resumeDescription(form.description)} ouvert={estOuvert('description')} onBascule={() => basculer('description')}>
          <label htmlFor="presta-desc" className={ETIQUETTE}>{tr('Visible par votre client, 750 caractères au plus.')}</label>
          <textarea
            id="presta-desc"
            rows={3}
            placeholder={tr('Ex : Lavage complet intérieur et extérieur, aspiration, nettoyage des vitres…')}
            value={form.description}
            onChange={e => setForm(f => ({ ...f, description: e.target.value.slice(0, DESCRIPTION_PRESTATION_MAX) }))}
            className={`${CHAMP} h-auto resize-none py-2.5 leading-[1.5]`}
          />
          <p className={`mt-1 text-right text-[12px] ${corps} text-[color:var(--v2-color-gris)] tabular-nums`}>{form.description.length}/{DESCRIPTION_PRESTATION_MAX}</p>
        </Repliable>

        <Repliable id="presta-heures" titre={tr('Heures de début')} resume={resumeHeures(form.heures_debut)} ouvert={estOuvert('heures')} onBascule={() => basculer('heures')}>
          <p className={`mb-3 text-[13px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>
            {tr('Pour regrouper vos journées, proposez cette prestation seulement à certaines heures. Vos horaires, congés et rendez-vous déjà pris restent respectés. Sans heure choisie, toutes les heures de vos horaires sont proposées.')}
          </p>
          {(heuresDebutValides(form.heures_debut) ?? []).length > 0 && (
            <div className="mb-3 flex flex-wrap gap-2">
              {(heuresDebutValides(form.heures_debut) ?? []).map(h => (
                <button
                  key={h}
                  type="button"
                  aria-label={`Retirer ${libelleHeure(h)}`}
                  onClick={() => setForm(f => ({ ...f, heures_debut: (heuresDebutValides(f.heures_debut) ?? []).filter(x => x !== h) }))}
                  className={`${BOUTON} !h-9 gap-1.5 border border-[color:var(--v2-color-encre)] px-3 text-[14px] text-[color:var(--v2-color-encre)]`}
                  style={PRESSION}
                >
                  {libelleHeure(h)}<X size={14} aria-hidden />
                </button>
              ))}
            </div>
          )}
          <div className="flex gap-2">
            <select
              aria-label={tr('Ajouter une heure de début')}
              value=""
              onChange={e => {
                const h = e.target.value
                if (!h) return
                setForm(f => ({ ...f, heures_debut: [...(heuresDebutValides(f.heures_debut) ?? []), h].sort() }))
              }}
              disabled={(heuresDebutValides(form.heures_debut) ?? []).length >= MAX_HEURES_DEBUT}
              className={CHAMP}
            >
              <option value="">{tr('+ Ajouter une heure')}</option>
              {HEURES_PROPOSEES.filter(h => !(heuresDebutValides(form.heures_debut) ?? []).includes(h)).map(h => (
                <option key={h} value={h}>{libelleHeure(h)}</option>
              ))}
            </select>
            {(heuresDebutValides(form.heures_debut) ?? []).length > 0 && (
              <button
                type="button"
                onClick={() => setForm(f => ({ ...f, heures_debut: null }))}
                className={`${BOUTON} shrink-0 border border-[color:var(--v2-filet-fort)] text-[color:var(--v2-color-gris)]`}
                style={PRESSION}
              >
                {tr('Toutes')}
              </button>
            )}
          </div>
        </Repliable>

        {centresProposes.length > 1 && form.lieu_restreint !== 'domicile' && (() => {
          const choisis = identifiantsCentresValides(form.centres_ids) ?? centresProposes.map(c => c.id)
          return (
            <div className="border-t border-[color:var(--v2-filet)] pt-3">
              <Titre>{tr('Dans quels centres ?')}</Titre>
              <div className="mt-2 flex flex-col gap-2" role="group" aria-label={tr('Centres de la prestation')}>
                {centresProposes.map(c => {
                  const coche = choisis.includes(c.id)
                  return (
                    <button
                      key={c.id}
                      type="button"
                      role="checkbox"
                      aria-checked={coche}
                      onClick={() => setForm(f => {
                        const actuels = identifiantsCentresValides(f.centres_ids) ?? centresProposes.map(x => x.id)
                        const suite = coche ? actuels.filter(i => i !== c.id) : [...actuels, c.id]
                        // Au moins un centre ; tous cochés = pas de restriction.
                        if (suite.length === 0) return f
                        return { ...f, centres_ids: suite.length === centresProposes.length ? null : suite }
                      })}
                      className="flex items-start gap-3 rounded-[var(--v2-radius-surface)] border px-4 py-3 text-left"
                      style={{
                        borderColor: coche ? 'var(--v2-color-accent)' : 'var(--v2-filet-fort)',
                        background: coche ? 'color-mix(in srgb, var(--v2-color-accent) 8%, transparent)' : 'transparent',
                        ...PRESSION,
                      }}
                    >
                      <span
                        aria-hidden
                        className="mt-[3px] flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[5px] border-2 text-[12px] leading-none"
                        style={{ borderColor: coche ? 'var(--v2-color-accent)' : 'var(--v2-filet-fort)', color: 'var(--v2-color-accent)' }}
                      >
                        {coche ? '✓' : ''}
                      </span>
                      <span className="min-w-0">
                        {c.nom && <span className={`block text-[15px] ${corpsFort}`}>{c.nom}</span>}
                        <span className={`block text-[13px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>{c.adresse}</span>
                      </span>
                    </button>
                  )
                })}
              </div>
              <p className={`mt-2 text-[12.5px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>
                {tr('Le client ne peut réserver cette prestation que dans les centres cochés.')}
              </p>
            </div>
          )
        })()}

        {lieuxMixtes && (
          <div className="border-t border-[color:var(--v2-filet)] pt-3">
            <Titre>{tr('Où se fait-elle ?')}</Titre>
            <div className="mt-2 flex gap-2" role="group" aria-label={tr('Lieu de la prestation')}>
              {CHOIX_LIEU_PRESTATION.map(c => {
                const choisi = lieuRestreintValide(form.lieu_restreint) === c.valeur
                return (
                  <button
                    key={c.libelle}
                    type="button"
                    aria-pressed={choisi}
                    onClick={() => setForm(f => ({ ...f, lieu_restreint: c.valeur }))}
                    className={`${BOUTON} flex-1 border px-2 text-[14px] ${
                      choisi
                        ? 'bg-[color:var(--v2-color-encre)] text-[color:var(--v2-color-surface)] border-[color:var(--v2-color-encre)]'
                        : 'bg-[color:var(--v2-color-surface)] text-[color:var(--v2-color-gris)] border-[color:var(--v2-filet-fort)]'
                    }`}
                    style={PRESSION}
                  >
                    {c.libelle}
                  </button>
                )
              })}
            </div>
            <p className={`mt-2 text-[12.5px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>
              {tr('« Les deux » : le client choisit. Sinon la prestation n’est proposée que pour ce lieu.')}
            </p>
          </div>
        )}

        <div className="flex items-center gap-3 border-t border-[color:var(--v2-filet)] pt-3">
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className={`text-[15px] ${corpsFort}`}>{tr('Prévenir le client')}</span>
            <span className={`text-[13px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>{MESSAGE_LIEU_ADAPTE}</span>
          </span>
          <Interrupteur
            actif={form.lieu_adapte === true}
            enCours={false}
            libelle={tr('Prévenir le client')}
            onClick={() => setForm(f => ({ ...f, lieu_adapte: f.lieu_adapte !== true }))}
          />
        </div>

        {service && veille && (
          <div className="border-t border-[color:var(--v2-filet)] pt-3">
            <Titre>{tr('Sur votre page de réservation')}</Titre>
            <p className={`mt-1 text-[13px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>
              {veille.enVeille
                ? tr('En veille : vos clients ne la voient pas et ne peuvent pas la réserver. Rien n’est effacé — ses rendez-vous et ses factures restent.')
                : tr('En ligne : vos clients la voient et peuvent la réserver.')}
            </p>
            {veille.refus && (
              <p className={`mt-2 text-[13px] leading-snug ${corpsFort}`} style={{ color: 'var(--v2-color-ambre)' }}>
                {veille.refus}
              </p>
            )}
            <button
              type="button"
              onClick={veille.onBasculer}
              disabled={veille.enCours}
              className={`mt-2 flex min-h-11 items-center text-[15px] ${corpsFort} disabled:opacity-50`}
              style={{ color: 'var(--v2-color-accent)' }}
            >
              {veille.enCours
                ? tr('Enregistrement…')
                : veille.enVeille ? tr('Remettre en ligne') : tr('Mettre en veille')}
            </button>
          </div>
        )}

        {!grandEcran && service && onSupprimer && (
          <div className="border-t border-[color:var(--v2-filet)] pt-2">
            <button
              type="button"
              onClick={onSupprimer}
              className={`flex min-h-11 items-center text-[15px] ${corpsFort}`}
              style={{ color: TEXTE_ROUGE }}
            >
              {tr('Supprimer cette prestation')}
            </button>
          </div>
        )}
        </div>
      </div>
    </Feuille>
  )
}
