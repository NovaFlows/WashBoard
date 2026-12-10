'use client'

import { ChevronDown } from 'lucide-react'
import type { Etiquette, FiltreEtiquette } from '@/lib/etiquettesClient'
import { OPTIONS_PAR_DEFAUT, aDesFiltres, nomClient, parLettre, type MontantClients, type OptionsListe, type PeriodeClients, type TriClients } from '@/lib/filtresListeClients'
import type { ResumeClient } from '@/lib/listeClients'
import { formatEuros } from '@/lib/plan'
import { useT } from '@/components/i18n/I18nProvider'
import { RangeeEtiquettes, libelleFiltre } from '@/components/dashboard/EtiquettesClientV2'

// Les trois morceaux qui évitent de faire défiler 500 clients : l'ACCUEIL (ce qu'il y a à faire,
// puis des groupes avec leur nombre), les FILTRES d'un groupe (tri, dernière visite, montant,
// prestation) et la liste de A à Z avec ses lettres. Le calcul est dans `lib/filtresListeClients.ts`
// et `lib/etiquettesClient.ts` ; ici, seulement l'affichage.

const police = '[font-family:var(--font-archivo)]'
const corps = `${police} [font-weight:var(--v2-type-corps-poids)] [font-stretch:var(--v2-type-corps-largeur)]`
const corpsFort = `${police} [font-weight:var(--v2-type-corps-fort-poids)] [font-stretch:var(--v2-type-corps-largeur)]`
const nom = `${police} [font-weight:var(--v2-type-nom-poids)] [font-stretch:var(--v2-type-nom-largeur)]`

const COULEUR_GROUPE: Record<FiltreEtiquette, string> = {
  gros: 'var(--v2-color-accent)',
  regulier: 'var(--v2-color-vert)',
  nouveau: 'var(--v2-color-vert)',
  absent: 'var(--v2-color-ambre)',
  pro: 'var(--v2-color-gris)',
}

const GROUPES: readonly FiltreEtiquette[] = ['gros', 'regulier', 'nouveau', 'absent', 'pro']

function descriptionGroupe(f: FiltreEtiquette, t: ReturnType<typeof useT>): string {
  switch (f) {
    case 'gros': return t('Les 10 % qui rapportent le plus')
    case 'regulier': return t('Reviennent souvent')
    case 'nouveau': return t('Premier lavage récent')
    case 'absent': return t('Plus de 3 mois sans revenir')
    case 'pro': return t('Garages, flottes, pros')
  }
}

/** L'écran d'arrivée : à faire en premier, puis les groupes. Aucune liste de clients ici. */
export function AccueilClientsV2({ comptes, nbARelancer, nbGrosARelancer, nbEntreprises, total, onGroupe, onARelancer, onEntreprises, onTous, nbProspects = null, onProspects }: {
  comptes: Record<FiltreEtiquette, number>
  /** Absent si le laveur n'a pas réglé de relance (pas d'onglet « À relancer »). */
  nbARelancer: number | null
  nbGrosARelancer: number
  nbEntreprises: number
  total: number
  onGroupe: (f: FiltreEtiquette) => void
  onARelancer: () => void
  onEntreprises: () => void
  onTous: () => void
  /** Prospects à rappeler ; `null` = fonction pas ouverte, pas de tuile. */
  nbProspects?: number | null
  onProspects?: () => void
}) {
  const t = useT()
  return (
    <div className="space-y-5">
      {nbARelancer !== null && nbARelancer > 0 && (
        <button
          type="button"
          onClick={onARelancer}
          className="block w-full rounded-[var(--v2-radius-surface)] bg-[color:var(--v2-color-encre)] p-4 text-left text-[color:var(--v2-color-surface)]"
        >
          <span className={`block text-[12px] uppercase tracking-wide opacity-70 ${corpsFort}`}>{t('À faire en premier')}</span>
          <span className={`mt-1.5 block text-[19px] ${nom}`}>
            {nbARelancer > 1 ? t('{n} clients à relancer', { n: nbARelancer }) : t('1 client à relancer')}
          </span>
          {nbGrosARelancer > 0 && (
            <span className={`mt-1 block text-[13px] opacity-75 ${corps}`}>{t('dont {n} parmi les gros clients', { n: nbGrosARelancer })}</span>
          )}
        </button>
      )}

      <section aria-label={t('Par groupe')}>
        <h2 className={`mb-2.5 text-[13px] uppercase tracking-wide text-[color:var(--v2-color-gris)] ${corpsFort}`}>{t('Par groupe')}</h2>
        <div className="grid grid-cols-2 gap-2.5">
          {GROUPES.filter(f => comptes[f] > 0).map(f => (
            <button
              key={f}
              type="button"
              onClick={() => onGroupe(f)}
              className="flex flex-col gap-1 rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)] p-3.5 text-left"
            >
              <span className={`text-[30px] leading-none tabular-nums ${nom}`} style={{ color: COULEUR_GROUPE[f] }}>{comptes[f]}</span>
              <span className={`mt-1 text-[15px] ${nom}`}>{libelleFiltre(f, t)}</span>
              <span className={`text-[12px] leading-snug text-[color:var(--v2-color-gris)] ${corps}`}>{descriptionGroupe(f, t)}</span>
            </button>
          ))}
          {nbProspects !== null && (
            <button
              type="button"
              onClick={onProspects}
              className="flex flex-col gap-1 rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)] p-3.5 text-left"
            >
              <span className={`text-[30px] leading-none tabular-nums ${nom}`} style={{ color: 'var(--v2-color-accent)' }}>{nbProspects}</span>
              <span className={`mt-1 text-[15px] ${nom}`}>{t('Prospects')}</span>
              <span className={`text-[12px] leading-snug text-[color:var(--v2-color-gris)] ${corps}`}>{t('Ont laissé leurs coordonnées sans réserver')}</span>
            </button>
          )}
          {nbEntreprises > 0 && (
            <button
              type="button"
              onClick={onEntreprises}
              className="flex flex-col gap-1 rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)] p-3.5 text-left"
            >
              <span className={`text-[30px] leading-none tabular-nums text-[color:var(--v2-color-gris)] ${nom}`}>{nbEntreprises}</span>
              <span className={`mt-1 text-[15px] ${nom}`}>{t('Fiches entreprise')}</span>
              <span className={`text-[12px] leading-snug text-[color:var(--v2-color-gris)] ${corps}`}>{t('Plusieurs contacts, plusieurs sites')}</span>
            </button>
          )}
        </div>
      </section>

      <button
        type="button"
        onClick={onTous}
        className={`flex h-[52px] w-full items-center justify-between rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet-fort)] bg-[color:var(--v2-color-surface)] px-4 text-[15px] ${nom}`}
      >
        <span>{t('Tous les clients, de A à Z')}</span>
        <span className={`tabular-nums text-[color:var(--v2-color-gris)] ${corps}`}>{total} ›</span>
      </button>
    </div>
  )
}

const CLASSE_SELECT = `h-9 shrink-0 appearance-none rounded-[var(--v2-radius-pilule)] border border-[color:var(--v2-filet-fort)] bg-[color:var(--v2-color-surface)] pl-3.5 pr-8 text-[13px] ${corpsFort} text-[color:var(--v2-color-encre)] focus:outline-none focus:ring-2 focus:ring-[color:var(--v2-color-accent)]/40`

function Selecteur({ valeur, onChange, etiquette, actif, children }: {
  valeur: string; onChange: (v: string) => void; etiquette: string; actif: boolean; children: React.ReactNode
}) {
  return (
    <span className="relative shrink-0">
      <select
        value={valeur}
        onChange={e => onChange(e.target.value)}
        aria-label={etiquette}
        className={`${CLASSE_SELECT} ${actif ? '!border-[color:var(--v2-color-encre)] !bg-[color:var(--v2-color-encre)] !text-[color:var(--v2-color-surface)]' : ''}`}
      >
        {children}
      </select>
      <ChevronDown size={14} aria-hidden className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 opacity-70" />
    </span>
  )
}

/** Tri et filtres propres à un groupe : une rangée de menus, qui passe à la ligne plutôt que de déborder. */
export function FiltresListeClientsV2({ options, onChange, prestations }: {
  options: OptionsListe
  onChange: (o: OptionsListe) => void
  prestations: string[]
}) {
  const t = useT()
  const maj = (p: Partial<OptionsListe>) => onChange({ ...options, ...p })
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t('Trier et filtrer')}>
      <Selecteur valeur={options.tri} onChange={v => maj({ tri: v as TriClients })} etiquette={t('Trier')} actif={false}>
        <option value="gros">{t('Les plus gros d’abord')}</option>
        <option value="recent">{t('Les plus récents')}</option>
        <option value="az">{t('De A à Z')}</option>
      </Selecteur>
      <Selecteur valeur={options.periode} onChange={v => maj({ periode: v as PeriodeClients })} etiquette={t('Dernière visite')} actif={options.periode !== 'toutes'}>
        <option value="toutes">{t('Dernière visite : toutes')}</option>
        <option value="moins3">{t('moins de 3 mois')}</option>
        <option value="3a6">{t('de 3 à 6 mois')}</option>
        <option value="6a12">{t('de 6 à 12 mois')}</option>
        <option value="plus12">{t('plus d’un an')}</option>
      </Selecteur>
      <Selecteur valeur={options.montant} onChange={v => maj({ montant: v as MontantClients })} etiquette={t('Montant')} actif={options.montant !== 'tous'}>
        <option value="tous">{t('Montant : tous')}</option>
        <option value="moins100">{t('moins de 100 €')}</option>
        <option value="100a300">{t('de 100 à 300 €')}</option>
        <option value="plus300">{t('plus de 300 €')}</option>
      </Selecteur>
      {prestations.length > 1 && (
        <Selecteur valeur={options.prestation ?? ''} onChange={v => maj({ prestation: v || null })} etiquette={t('Prestation')} actif={options.prestation !== null}>
          <option value="">{t('Prestation : toutes')}</option>
          {prestations.map(p => <option key={p} value={p}>{p}</option>)}
        </Selecteur>
      )}
      {aDesFiltres(options) && (
        <button
          type="button"
          onClick={() => onChange({ ...OPTIONS_PAR_DEFAUT, tri: options.tri })}
          className={`h-9 px-2 text-[13px] text-[color:var(--v2-color-gris)] underline ${corps}`}
        >
          {t('Réinitialiser les filtres')}
        </button>
      )}
    </div>
  )
}

/** Liste de A à Z : une ligne fine par client, la lettre en tête de section, l'alphabet sur le côté. */
export function ListeAZV2({ clients, etiquettes, ouvert, onOuvrir }: {
  clients: ResumeClient[]
  etiquettes: Map<string, Etiquette[]>
  ouvert: string | null
  onOuvrir: (cle: string) => void
}) {
  const t = useT()
  const groupes = parLettre(clients)
  return (
    <div className="relative">
      <div className="space-y-3 pr-6">
        {groupes.map(g => (
          <section key={g.lettre} id={`clients-lettre-${g.lettre === '#' ? 'autre' : g.lettre}`} className="scroll-mt-4">
            <h3 className={`mb-1 px-1 text-[12px] text-[color:var(--v2-color-gris)] ${corpsFort}`}>{g.lettre}</h3>
            <ul className="divide-y divide-[color:var(--v2-filet)] overflow-hidden rounded-[var(--v2-radius-surface)] bg-[color:var(--v2-color-surface)]">
              {g.clients.map(c => (
                <li key={c.cle}>
                  <button
                    type="button"
                    onClick={() => onOuvrir(c.cle)}
                    aria-current={ouvert === c.cle ? 'true' : undefined}
                    className={`flex min-h-12 w-full items-center justify-between gap-3 px-4 py-2 text-left transition-colors hover:bg-[color:var(--v2-filet)] ${ouvert === c.cle ? 'bg-[color:var(--v2-filet)]' : ''}`}
                  >
                    <span className="min-w-0">
                      <span className={`block truncate text-[15px] ${nom}`}>{nomClient(c)}</span>
                      <span className={`block text-[12.5px] tabular-nums text-[color:var(--v2-color-gris)] ${corps}`}>
                        {c.honoredCount} {c.honoredCount > 1 ? t('lavages') : t('lavage')} · {formatEuros(c.totalRevenue)}
                      </span>
                    </span>
                    <RangeeEtiquettes etiquettes={(etiquettes.get(c.cle) ?? []).filter(e => e.cle !== 'rdv')} max={1} />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <nav aria-label={t('Aller à une lettre')} className="fixed right-1 top-1/2 z-10 flex -translate-y-1/2 flex-col items-center text-[10.5px] leading-[1.15] text-[color:var(--v2-color-accent)]">
        {groupes.map(g => (
          <button
            key={g.lettre}
            type="button"
            className={`px-1.5 py-px ${corpsFort}`}
            aria-label={t('Aller à la lettre {l}', { l: g.lettre })}
            onClick={() => document.getElementById(`clients-lettre-${g.lettre === '#' ? 'autre' : g.lettre}`)?.scrollIntoView({ block: 'start' })}
          >
            {g.lettre}
          </button>
        ))}
      </nav>
    </div>
  )
}

/** Grand écran : les groupes en colonne à gauche, avec leur nombre. Un groupe vide n'est pas proposé
 *  (sauf s'il est actif, pour pouvoir en sortir). */
export function GroupesBureauV2({ elements }: {
  elements: { id: string; libelle: string; n: number; actif: boolean; choisir: () => void; toujours?: boolean }[]
}) {
  const t = useT()
  return (
    <nav aria-label={t('Par groupe')} className="flex w-[190px] shrink-0 flex-col gap-0.5">
      {elements.filter(e => e.n > 0 || e.actif || e.toujours).map(e => (
        <button
          key={e.id}
          type="button"
          onClick={e.choisir}
          aria-current={e.actif ? 'true' : undefined}
          className={`flex h-10 items-center justify-between rounded-[var(--v2-radius-carte)] px-3 text-[14px] ${corpsFort} transition-colors ${
            e.actif
              ? 'bg-[color:var(--v2-color-encre)] text-[color:var(--v2-color-surface)]'
              : 'text-[color:var(--v2-color-encre)] hover:bg-[color:var(--v2-filet)]'
          }`}
        >
          <span className="truncate">{e.libelle}</span>
          <span className="tabular-nums opacity-60">{e.n}</span>
        </button>
      ))}
    </nav>
  )
}
