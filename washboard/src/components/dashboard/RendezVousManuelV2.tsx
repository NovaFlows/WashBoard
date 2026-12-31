'use client'

import { COLONNES } from '@/components/dashboard/FeuilleV2'
import { useEffect, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react'
import AdresseV2 from '@/components/dashboard/AdresseV2'
import AddressAutocomplete from '@/components/ui/AddressAutocomplete'
import type { ServiceFull } from '@/components/dashboard/calendrierTypes'
import { VEHICLE_TYPES, refusClientRendezVous, refusSiretRendezVous, type ManualBooking } from '@/hooks/useRendezVousManuel'
import { centreParAdresse, centresDe, type CentreAutoPublic } from '@/lib/centreAuto'
import { formatPrice } from '@/lib/pricing'
import { montantNombre } from '@/lib/depenses'
import { Feuille, BOUTON, CHAMP, ETIQUETTE, PRESSION, corps, corpsFort } from '@/components/dashboard/FeuilleV2'
import { useT } from '@/components/i18n/I18nProvider'
import ChampTelephone from '@/components/ui/ChampTelephone'
import { useIndicatifLaveur } from '@/components/TelephoneLaveurContext'
import { X } from 'lucide-react'
import { MAX_AUTRES_OPTIONS, NOM_AUTRE_OPTION_MAX, cleOption, optionsDuService, prixAvantRemise, refusAutresOptions } from '@/lib/optionsRendezVousManuel'

// Ajout d'un rendez-vous à la main, présentation v2 (voir CalendrierDashboardV2.tsx). Passe 7,
// sous-lot 3. Toute la logique (validation, capacité d'équipe, avertissement de faisabilité du
// trajet, création) vient de `useRendezVousManuel`
// (`src/hooks/useRendezVousManuel.ts`) : ce fichier ne contient que de la
// présentation. Mêmes champs, mêmes libellés d'erreur, mêmes obligations
// (l'email est facultatif depuis le 2026-10-10 : un rendez-vous pris par téléphone
// n'en a pas toujours).
//
// Trois étapes depuis le 2026-12-10, comme le devis (FeuilleDocumentV2.tsx) : « il y a trop de
// scroll » (Alexandre). Le client, la prestation, puis le jour.
//
// Pas dans la maquette `Agenda.dc.html` : construit avec les conventions v2
// déjà posées. Les titres de section en capitales espacées de v1 disparaissent
// (« titre de section en phrase, ou rien ») au profit de filets et d'espace ;
// les erreurs et l'avertissement de faisabilité sont un point plein + le mot,
// jamais un bandeau pastel — le texte reste en encre : le rouge et l'ambre
// seuls, sur le fond sombre, ne donnent pas un contraste lisible pour du texte.

function Titre({ children }: { children: string }) {
  return <h3 className={`text-[15px] ${corpsFort}`}>{children}</h3>
}

function Champ({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <label id={`${id}-label`} htmlFor={id} className={ETIQUETTE}>{label}</label>
      {children}
    </div>
  )
}

/** Ce que le client paiera, avec le prix normal rappelé à côté quand il y a une remise. */
function Total({ prix, normal }: { prix: number; normal: number }) {
  const tr = useT()
  return (
    <div className="flex items-baseline justify-between gap-3 border-t border-[color:var(--v2-filet)] pt-3">
      <span className={`text-[13.5px] ${corps} text-[color:var(--v2-color-gris)]`}>{tr('Total à payer')}</span>
      <span className="flex items-baseline gap-2">
        {prix < normal && <span className={`text-[14px] ${corps} text-[color:var(--v2-color-gris)] line-through tabular-nums`}>{formatPrice(normal)}</span>}
        <span className={`text-[22px] ${corpsFort} tabular-nums`}>{formatPrice(prix)}</span>
      </span>
    </div>
  )
}

export default function RendezVousManuelV2({
  form,
  setForm,
  centreAuto = null,
  services,
  serviceTypes,
  updateManual,
  saving,
  err,
  feasibilityWarn,
  onAnnulerAvertissement,
  onConfirmerQuandMeme,
  onSubmit,
  onClose,
}: {
  form: ManualBooking
  setForm: Dispatch<SetStateAction<ManualBooking | null>>
  /** Centre auto du laveur : `null` = à domicile seulement, pas de choix du lieu. */
  centreAuto?: CentreAutoPublic | null
  services: ServiceFull[]
  serviceTypes: (serviceId: string) => { id: string; name: string }[]
  updateManual: <K extends keyof ManualBooking>(key: K, value: ManualBooking[K]) => void
  saving: boolean
  err: string | null
  feasibilityWarn: string | null
  onAnnulerAvertissement: () => void
  onConfirmerQuandMeme: () => void
  onSubmit: () => void
  onClose: () => void
}) {
  const tr = useT()
  const indicatifLaveur = useIndicatifLaveur()
  const [etape, setEtape] = useState(0)
  const [erreur, setErreur] = useState<string | null>(null)
  const haut = useRef<HTMLDivElement>(null)
  // Chaque étape se lit depuis le haut, même si la précédente avait été fait défiler.
  useEffect(() => { haut.current?.scrollIntoView({ block: 'nearest' }) }, [etape])

  // La remise se tape à part, comme sur un devis ; le prix envoyé est le prix normal moins elle.
  // Le texte vit ici : « 12, » n'est pas encore un nombre. Changer de prestation garde la remise.
  const [remise, setRemise] = useState('')
  const svcChoisi = services.find(s => s.id === form.service_id)
  // Prix au catalogue, options cochées et « autres options » comprises (lib/optionsRendezVousManuel.ts).
  const normal = prixAvantRemise(svcChoisi, form) ?? form.booked_price
  const prix = Math.max(0, Math.round((normal - Math.max(0, montantNombre(remise) || 0)) * 100) / 100)
  useEffect(() => {
    if (form.booked_price !== prix) updateManual('booked_price', prix)
  }, [prix, form.booked_price, updateManual])

  function maj<K extends keyof ManualBooking>(cle: K, valeur: ManualBooking[K]) {
    setErreur(null)
    updateManual(cle, valeur)
  }

  // Options de la prestation choisie, à cocher ; « Autre option » : un nom et un prix libres.
  const optionsProposees = optionsDuService(svcChoisi)
  const rubriques = [...new Set(optionsProposees.map(o => o.category?.trim() ?? ''))]
  const avecRubriques = rubriques.filter(Boolean).length > 1
  const prochaineAutre = useRef(0)
  function basculerOption(cle: string) {
    maj('options', form.options.includes(cle) ? form.options.filter(c => c !== cle) : [...form.options, cle])
  }
  function majAutre(cle: string, champ: 'nom' | 'prix', valeur: string) {
    maj('autres_options', form.autres_options.map(o => (o.cle === cle ? { ...o, [champ]: valeur } : o)))
  }
  function ajouterAutre() {
    prochaineAutre.current += 1
    maj('autres_options', [...form.autres_options, { cle: `autre-${prochaineAutre.current}`, nom: '', prix: '' }])
  }

  function refus(n: number): string | null {
    if (n === 0) return refusClientRendezVous(form, centreAuto) ?? refusSiretRendezVous(form)
    if (n === 1) return form.service_id ? refusAutresOptions(form.autres_options) : 'Sélectionnez une prestation'
    return form.date && form.time ? null : 'Choisissez une date et une heure'
  }

  function avancer() {
    const r = refus(etape)
    if (r) { setErreur(r); return }
    setErreur(null)
    if (etape < 2) setEtape(etape + 1)
    else onSubmit()
  }

  function reculer() {
    setErreur(null)
    if (etape === 0) onClose()
    else setEtape(etape - 1)
  }

  // Le refus du serveur ou du planning (`err`) ne concerne que la création : dernière étape.
  const message = erreur ?? (etape === 2 ? err : null)
  const typesDuService = serviceTypes(form.service_id)
  const optionsType = typesDuService.length > 0
    ? typesDuService.map(t => ({ value: t.id, label: t.name }))
    : VEHICLE_TYPES

  const pied = feasibilityWarn ? (
    <div>
      <p className="flex items-start gap-2">
        <span className="mt-[7px] h-[7px] w-[7px] shrink-0 rounded-full" style={{ background: 'var(--v2-color-ambre)' }} aria-hidden />
        <span className={`text-[14.5px] ${corpsFort}`}>{tr('Problème de faisabilité détecté')}</span>
      </p>
      <p role="alert" className={`mt-1 text-[13.5px] leading-snug ${corps} text-[color:var(--v2-color-encre)]`}>{feasibilityWarn}</p>
      <p className={`mt-2 text-[13.5px] ${corps} text-[color:var(--v2-color-gris)]`}>{tr('Créer ce rendez-vous quand même ?')}</p>
      <div className="mt-3 flex gap-2.5">
        <button
          type="button"
          onClick={onAnnulerAvertissement}
          className={`${BOUTON} flex-1 border border-[color:var(--v2-filet-fort)] text-[color:var(--v2-color-encre)]`}
          style={PRESSION}
        >
          {tr('Annuler')}
        </button>
        <button
          type="button"
          onClick={onConfirmerQuandMeme}
          disabled={saving}
          className={`${BOUTON} flex-1 text-white`}
          style={{ background: 'var(--v2-color-accent)', ...PRESSION }}
        >
          {saving ? tr('Création…') : tr('Créer quand même')}
        </button>
      </div>
    </div>
  ) : (
    <div>
      {message && (
        <p role="alert" className="mb-3 flex items-start gap-2">
          <span className="mt-[7px] h-[7px] w-[7px] shrink-0 rounded-full" style={{ background: 'var(--v2-color-rouge)' }} aria-hidden />
          <span className={`text-[14px] ${corpsFort}`}>{tr(message)}</span>
        </p>
      )}
      <div className="flex gap-2.5">
        <button
          type="button"
          onClick={reculer}
          className={`${BOUTON} flex-1 border border-[color:var(--v2-filet-fort)] text-[color:var(--v2-color-encre)]`}
          style={PRESSION}
        >
          {etape === 0 ? tr('Annuler') : tr('Retour')}
        </button>
        <button
          type="button"
          onClick={avancer}
          disabled={saving}
          className={`${BOUTON} flex-[1.6] text-white`}
          style={{ background: 'var(--v2-color-accent)', ...PRESSION }}
        >
          {saving ? tr('Création…') : etape === 2 ? tr('Créer le rendez-vous') : tr('Suivant')}
        </button>
      </div>
    </div>
  )

  return (
    <Feuille titre={tr('Nouveau rendez-vous')} onClose={onClose} pied={pied} deuxColonnes>
      <div ref={haut} className="mb-4 flex items-center gap-1.5" aria-label={tr('Étape {n} sur 3', { n: etape + 1 })} role="group">
        {[0, 1, 2].map(i => (
          <span
            key={i}
            aria-hidden
            className="h-1 flex-1 rounded-full"
            style={{ background: i <= etape ? 'var(--v2-color-accent)' : 'var(--v2-filet-fort)' }}
          />
        ))}
      </div>

      <div className="space-y-5">
        {etape === 0 && (<>
          <section className="space-y-3">
            <Titre>{tr('Le client')}</Titre>
            <div className={`space-y-3 min-[880px]:space-y-0 ${COLONNES}`}>
            <div className="space-y-3">
            <Champ id="rdvm-nom" label={tr('Nom complet *')}>
              <input
                id="rdvm-nom"
                type="text"
                autoComplete="off"
                placeholder={tr('Jean Dupont')}
                value={form.client_name}
                onChange={e => maj('client_name', e.target.value)}
                className={CHAMP}
              />
            </Champ>
            <Champ id="rdvm-tel" label={tr('Téléphone *')}>
              <ChampTelephone
                id="rdvm-tel"
                variante="v2"
                valeurInitiale={form.client_phone}
                codeParDefaut={indicatifLaveur}
                onChange={r => maj('client_phone', r.valeur)}
              />
            </Champ>
            </div>
            <div className="space-y-3">
            {centreAuto && (
              <div>
                <p className={ETIQUETTE} id="rdvm-lieu-label">{tr('Lieu')}</p>
                <div className="flex gap-2.5" role="group" aria-labelledby="rdvm-lieu-label">
                  {(['domicile', 'centre'] as const).map(l => {
                    const actif = form.lieu === l
                    return (
                      <button
                        key={l}
                        type="button"
                        aria-pressed={actif}
                        onClick={() => maj('lieu', l)}
                        className={`flex h-11 flex-1 items-center justify-center rounded-[var(--v2-radius-bouton)] border text-[15px] ${corpsFort} transition-transform active:scale-[.97] ${
                          actif
                            ? 'border-[color:var(--v2-color-encre)] text-[color:var(--v2-color-encre)]'
                            : 'border-[color:var(--v2-filet-fort)] text-[color:var(--v2-color-gris)]'
                        }`}
                        style={PRESSION}
                      >
                        {l === 'domicile' ? tr('À domicile') : tr('En centre auto')}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
            {centreAuto && form.lieu === 'centre' ? (
              centresDe(centreAuto).length > 1 ? (
                <div role="radiogroup" aria-label={tr('Centre auto')} className="flex flex-col gap-2">
                  {centresDe(centreAuto).map(c => {
                    const choisi = centreParAdresse(centreAuto, form.centre).adresse === c.adresse
                    return (
                      <button
                        key={c.adresse}
                        type="button"
                        role="radio"
                        aria-checked={choisi}
                        onClick={() => maj('centre', c.adresse)}
                        className={`rounded-[var(--v2-radius-bouton)] border px-3.5 py-2.5 text-left text-[14px] ${corps} ${
                          choisi
                            ? 'border-[color:var(--v2-color-encre)] text-[color:var(--v2-color-encre)]'
                            : 'border-[color:var(--v2-filet-fort)] text-[color:var(--v2-color-gris)]'
                        }`}
                        style={PRESSION}
                      >
                        {c.nom && <span className={`block ${corpsFort}`}>{c.nom}</span>}
                        <span className="block">{c.adresse}</span>
                      </button>
                    )
                  })}
                </div>
              ) : (
                <p className={`text-[14px] ${corps} text-[color:var(--v2-color-encre)]`}>{tr('Au centre auto · {adresse}', { adresse: centreAuto.adresse })}</p>
              )
            ) : (
              <div role="group" aria-labelledby="rdvm-adresse-label">
                <p id="rdvm-adresse-label" className={ETIQUETTE}>{tr('Adresse d’intervention *')}</p>
                <AddressAutocomplete
                  value={form.address}
                  onChange={v => maj('address', v)}
                  onSelectWithCoords={(label, lat, lng) => { setErreur(null); setForm(m => (m ? { ...m, address: label, lat, lng } : m)) }}
                  placeholder={tr('12 rue de la Paix, 75001 Paris')}
                  className={CHAMP}
                />
              </div>
            )}
            <Champ id="rdvm-email" label={tr('Email (facultatif)')}>
              <input
                id="rdvm-email"
                type="email"
                inputMode="email"
                autoComplete="off"
                placeholder={tr('jean@exemple.com')}
                value={form.client_email}
                onChange={e => maj('client_email', e.target.value)}
                className={CHAMP}
              />
            </Champ>
            </div>
            </div>
          </section>

          <section className="border-t border-[color:var(--v2-filet)] pt-3">
            <button
              type="button"
              role="switch"
              aria-checked={form.is_professional}
              onClick={() => maj('is_professional', !form.is_professional)}
              className="flex min-h-11 w-full items-center justify-between gap-3 text-left"
            >
              <span className={`text-[15px] ${corpsFort}`}>{tr('Client professionnel')}</span>
              <span
                aria-hidden
                className="relative h-7 w-12 shrink-0 rounded-full transition-colors"
                style={{
                  background: form.is_professional ? 'var(--v2-color-accent)' : 'var(--v2-filet-fort)',
                  transitionDuration: 'var(--v2-duration-press)',
                  transitionTimingFunction: 'var(--v2-ease-out)',
                }}
              >
                <span
                  className="absolute top-[3px] h-[22px] w-[22px] rounded-full bg-white shadow-sm transition-transform"
                  style={{
                    transform: form.is_professional ? 'translateX(23px)' : 'translateX(3px)',
                    transitionDuration: 'var(--v2-duration-press)',
                    transitionTimingFunction: 'var(--v2-ease-out)',
                  }}
                />
              </span>
            </button>
            {form.is_professional && (
              <div className="mt-2 space-y-3">
                <Champ id="rdvm-societe" label={tr('Nom de l’entreprise')}>
                  <input
                    id="rdvm-societe"
                    type="text"
                    placeholder={tr('Ma Société SAS')}
                    value={form.company_name}
                    onChange={e => maj('company_name', e.target.value)}
                    className={CHAMP}
                  />
                </Champ>
                <Champ id="rdvm-siret" label={tr('SIRET (14 chiffres)')}>
                  <input
                    id="rdvm-siret"
                    type="text"
                    inputMode="numeric"
                    placeholder="12345678901234"
                    value={form.siret}
                    onChange={e => maj('siret', e.target.value.replace(/\D/g, '').slice(0, 14))}
                    className={`${CHAMP} tabular-nums`}
                  />
                </Champ>
                <Champ id="rdvm-facturation" label={tr('Adresse de facturation')}>
                  <AdresseV2
                    id="rdvm-facturation"
                    placeholder={tr('Identique à l’adresse d’intervention si vide')}
                    valeur={form.billing_address}
                    onChange={v => maj('billing_address', v)}
                  />
                </Champ>
              </div>
            )}
          </section>
        </>)}

        {etape === 1 && (
          <section className="space-y-3">
            <Titre>{tr('La prestation')}</Titre>
            <div className={`space-y-3 min-[880px]:space-y-0 ${COLONNES}`}>
            <div className="space-y-3">
            <Champ id="rdvm-service" label={tr('Service')}>
              <select id="rdvm-service" value={form.service_id} onChange={e => maj('service_id', e.target.value)} className={CHAMP}>
                {services.map(s => <option key={s.id} value={s.id}>{s.name} — {s.price}€</option>)}
              </select>
            </Champ>
            <div className="flex gap-3">
              <div className="min-w-0 flex-1">
                <Champ id="rdvm-type" label={tr('Type')}>
                  <select id="rdvm-type" value={form.vehicle_type} onChange={e => maj('vehicle_type', e.target.value)} className={CHAMP}>
                    {optionsType.map(v => <option key={v.value} value={v.value}>{v.label}</option>)}
                  </select>
                </Champ>
              </div>
              <div className="w-24 shrink-0">
                <Champ id="rdvm-qte" label={tr('Quantité')}>
                  <input
                    id="rdvm-qte"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={99}
                    value={form.vehicle_count}
                    onChange={e => maj('vehicle_count', Math.max(1, parseInt(e.target.value) || 1))}
                    className={CHAMP}
                  />
                </Champ>
              </div>
            </div>
            {optionsProposees.length > 0 && (
              <div role="group" aria-labelledby="rdvm-options-label">
                <p id="rdvm-options-label" className={ETIQUETTE}>{tr('Options')}</p>
                <div className="space-y-3">
                  {rubriques.map(rubrique => (
                    <div key={rubrique || '-'} className="flex flex-col gap-2">
                      {avecRubriques && rubrique && <p className={`text-[12.5px] ${corpsFort} text-[color:var(--v2-color-gris)]`}>{rubrique}</p>}
                      {optionsProposees.filter(o => (o.category?.trim() ?? '') === rubrique).map(o => {
                        const cle = cleOption(o)
                        const coche = form.options.includes(cle)
                        return (
                          <button
                            key={cle}
                            type="button"
                            role="checkbox"
                            aria-checked={coche}
                            onClick={() => basculerOption(cle)}
                            className={`flex min-h-11 w-full items-center gap-3 rounded-[var(--v2-radius-bouton)] border px-3.5 py-2 text-left text-[14.5px] ${corps} text-[color:var(--v2-color-encre)] transition-transform active:scale-[.98] ${
                              coche ? 'border-[color:var(--v2-color-encre)]' : 'border-[color:var(--v2-filet-fort)]'
                            }`}
                            style={PRESSION}
                          >
                            <span
                              aria-hidden
                              className="flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] border"
                              style={coche ? { background: 'var(--v2-color-accent)', borderColor: 'var(--v2-color-accent)' } : { borderColor: 'var(--v2-filet-fort)' }}
                            >
                              {coche && (
                                <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                  <path d="M3.5 8.5l3 3 6-7" />
                                </svg>
                              )}
                            </span>
                            <span className="min-w-0 flex-1">{o.label}</span>
                            {Number(o.price) > 0 && <span className={`shrink-0 tabular-nums ${corpsFort}`}>+{formatPrice(Number(o.price))}</span>}
                          </button>
                        )
                      })}
                    </div>
                  ))}
                </div>
                {form.vehicle_count > 1 && form.options.length > 0 && (
                  <p className={`mt-2 text-[12.5px] ${corps} text-[color:var(--v2-color-gris)]`}>
                    {tr('Options comptées pour chacun des {n} véhicules.', { n: form.vehicle_count })}
                  </p>
                )}
              </div>
            )}
            <div className="space-y-2">
              {form.autres_options.map(o => (
                <div key={o.cle} className="flex items-end gap-2">
                  <div className="min-w-0 flex-1">
                    <label htmlFor={`rdvm-autre-nom-${o.cle}`} className={ETIQUETTE}>{tr('Autre option')}</label>
                    <input
                      id={`rdvm-autre-nom-${o.cle}`}
                      type="text"
                      autoComplete="off"
                      maxLength={NOM_AUTRE_OPTION_MAX}
                      placeholder={tr('Ex. shampoing des sièges')}
                      value={o.nom}
                      onChange={e => majAutre(o.cle, 'nom', e.target.value)}
                      className={CHAMP}
                    />
                  </div>
                  <div className="w-24 shrink-0">
                    <label htmlFor={`rdvm-autre-prix-${o.cle}`} className={ETIQUETTE}>{tr('Prix (€)')}</label>
                    <input
                      id={`rdvm-autre-prix-${o.cle}`}
                      type="text"
                      inputMode="decimal"
                      placeholder="0,00"
                      value={o.prix}
                      onChange={e => majAutre(o.cle, 'prix', e.target.value)}
                      className={`${CHAMP} text-right tabular-nums`}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => maj('autres_options', form.autres_options.filter(a => a.cle !== o.cle))}
                    aria-label={tr('Retirer « {nom} »', { nom: o.nom.trim() || tr('Autre option') })}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--v2-radius-bouton)] text-[color:var(--v2-color-gris)] transition-colors hover:bg-[color:var(--v2-filet)]"
                  >
                    <X className="h-[18px] w-[18px]" aria-hidden />
                  </button>
                </div>
              ))}
              {form.autres_options.length < MAX_AUTRES_OPTIONS && (
                <button
                  type="button"
                  onClick={ajouterAutre}
                  className={`inline-flex min-h-11 items-center text-[14.5px] ${corpsFort} text-[color:var(--v2-color-accent)]`}
                >
                  + {tr('Autre option')}
                </button>
              )}
            </div>
            </div>
            <div className="space-y-3">
            <Champ id="rdvm-remise" label={tr('Remise (facultative)')}>
              <div className="relative">
                <input
                  id="rdvm-remise"
                  type="text"
                  inputMode="decimal"
                  placeholder="0,00"
                  value={remise}
                  onChange={e => { setErreur(null); setRemise(e.target.value) }}
                  className={`${CHAMP} pr-8 text-right tabular-nums`}
                />
                <span aria-hidden className={`pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[14px] ${corps} text-[color:var(--v2-color-gris)]`}>€</span>
              </div>
            </Champ>
            <Total prix={prix} normal={normal} />
            </div>
            </div>
          </section>
        )}

        {etape === 2 && (<>
          <section className="space-y-3">
            <Titre>{tr('Quand')}</Titre>
            <div className="flex gap-3">
              <div className="min-w-0 flex-1">
                <Champ id="rdvm-date" label={tr('Date')}>
                  <input id="rdvm-date" type="date" value={form.date} onChange={e => maj('date', e.target.value)} className={CHAMP} />
                </Champ>
              </div>
              <div className="w-32 shrink-0">
                <Champ id="rdvm-heure" label={tr('Heure')}>
                  <input id="rdvm-heure" type="time" value={form.time} onChange={e => maj('time', e.target.value)} className={CHAMP} />
                </Champ>
              </div>
            </div>
          </section>

          <section className="space-y-3 border-t border-[color:var(--v2-filet)] pt-5">
                      <div>
              <p className={ETIQUETTE} id="rdvm-statut-label">{tr('Statut initial')}</p>
              <div className="flex gap-2.5" role="radiogroup" aria-labelledby="rdvm-statut-label">
                {(['confirmed', 'pending'] as const).map(s => {
                  const actif = form.status === s
                  const couleur = s === 'confirmed' ? 'var(--v2-color-vert)' : 'var(--v2-color-ambre)'
                  return (
                    <button
                      key={s}
                      type="button"
                      role="radio"
                      aria-checked={actif}
                      onClick={() => maj('status', s)}
                      className={`flex h-11 flex-1 items-center justify-center gap-2 rounded-[var(--v2-radius-bouton)] border text-[15px] ${corpsFort} transition-transform active:scale-[.97] ${
                        actif
                          ? 'border-[color:var(--v2-color-encre)] text-[color:var(--v2-color-encre)]'
                          : 'border-[color:var(--v2-filet-fort)] text-[color:var(--v2-color-gris)]'
                      }`}
                      style={PRESSION}
                    >
                      <span className="h-[7px] w-[7px] shrink-0 rounded-full" style={{ background: couleur }} aria-hidden />
                      {s === 'confirmed' ? tr('Confirmé') : tr('En attente')}
                    </button>
                  )
                })}
              </div>
            </div>
            <Champ id="rdvm-notes" label={tr('Notes internes')}>
              <textarea
                id="rdvm-notes"
                rows={2}
                placeholder={tr('Code portail, instructions particulières…')}
                value={form.notes}
                onChange={e => maj('notes', e.target.value)}
                className={`${CHAMP} h-auto py-2.5 resize-none`}
              />
            </Champ>
          </section>

          <Total prix={prix} normal={normal} />
        </>)}
      </div>
    </Feuille>
  )
}
