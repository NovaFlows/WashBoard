'use client'

import type { Etiquette, EtiquetteCle, FiltreEtiquette } from '@/lib/etiquettesClient'
import type { Traducteur } from '@/lib/i18n/traduire'
import { useT } from '@/components/i18n/I18nProvider'

// Les petites étiquettes colorées des clients (gros client, absent depuis 4 mois…) et les filtres qui
// vont avec. Le calcul est dans `lib/etiquettesClient.ts` ; ici, seulement l'affichage : un mot court,
// une couleur, jamais une phrase. La couleur dit l'urgence (vert = va bien, ambre = à relancer,
// rouge = perdu), le mot dit pourquoi.

const police = '[font-family:var(--font-archivo)]'
const corpsFort = `${police} [font-weight:var(--v2-type-corps-fort-poids)] [font-stretch:var(--v2-type-corps-largeur)]`

const COULEUR: Record<EtiquetteCle, string> = {
  gros: 'var(--v2-color-accent)',
  regulier: 'var(--v2-color-vert)',
  nouveau: 'var(--v2-color-vert)',
  absent: 'var(--v2-color-ambre)',
  perdu: 'var(--v2-color-rouge)',
  pro: 'var(--v2-color-gris)',
  rdv: 'var(--v2-color-vert)',
}

export function libelleEtiquette(e: Etiquette, t: Traducteur): string {
  switch (e.cle) {
    case 'gros': return t('Gros client')
    case 'regulier': return t('Régulier')
    case 'nouveau': return t('Nouveau')
    case 'absent': return t('Absent depuis {mois} mois', { mois: e.mois ?? 3 })
    case 'perdu': return t('Perdu de vue')
    case 'pro': return t('Entreprise')
    case 'rdv': return t('RDV à venir')
  }
}

export function libelleFiltre(f: FiltreEtiquette, t: Traducteur): string {
  switch (f) {
    case 'gros': return t('Gros clients')
    case 'regulier': return t('Réguliers')
    case 'nouveau': return t('Nouveaux')
    case 'absent': return t('Absents')
    case 'pro': return t('Entreprises')
  }
}

/** Une étiquette : fond teinté de sa couleur, texte de la même couleur (lisible en clair comme en sombre). */
export function PuceEtiquette({ etiquette }: { etiquette: Etiquette }) {
  const t = useT()
  const c = COULEUR[etiquette.cle]
  return (
    <span
      className={`inline-flex h-[22px] items-center rounded-full px-2.5 text-[12px] leading-none whitespace-nowrap ${corpsFort}`}
      style={{ color: c, backgroundColor: `color-mix(in srgb, ${c} 13%, transparent)` }}
    >
      {libelleEtiquette(etiquette, t)}
    </span>
  )
}

/** La rangée d'étiquettes d'un client ; rien du tout s'il n'en a aucune. */
export function RangeeEtiquettes({ etiquettes, max = 3 }: { etiquettes: Etiquette[]; max?: number }) {
  if (etiquettes.length === 0) return null
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {etiquettes.slice(0, max).map(e => <PuceEtiquette key={e.cle} etiquette={e} />)}
    </span>
  )
}

/** Les filtres par étiquette, avec le nombre de clients de chacune. Un filtre vide n'est pas proposé
 *  (un bouton qui ne montre rien ne sert à personne) ; le filtre actif l'est toujours, pour pouvoir le retirer. */
export function FiltresEtiquettes({ filtres, comptes, actif, onChoisir }: {
  filtres: readonly FiltreEtiquette[]
  comptes: Record<FiltreEtiquette, number>
  actif: FiltreEtiquette | null
  onChoisir: (f: FiltreEtiquette | null) => void
}) {
  const t = useT()
  const visibles = filtres.filter(f => comptes[f] > 0 || f === actif)
  if (visibles.length === 0) return null
  return (
    <div className="flex gap-2 overflow-x-auto" role="group" aria-label={t('Filtrer par étiquette')}>
      {visibles.map(f => (
        <button
          key={f}
          type="button"
          onClick={() => onChoisir(actif === f ? null : f)}
          aria-pressed={actif === f}
          className={`flex h-9 shrink-0 items-center gap-1.5 rounded-[var(--v2-radius-pilule)] px-3.5 text-[13px] ${corpsFort} transition-colors ${
            actif === f
              ? 'bg-[color:var(--v2-color-encre)] text-[color:var(--v2-color-surface)]'
              : 'border border-[color:var(--v2-filet-fort)] bg-[color:var(--v2-color-surface)] text-[color:var(--v2-color-encre)]'
          }`}
        >
          {libelleFiltre(f, t)}
          <span className="tabular-nums opacity-60">{comptes[f]}</span>
        </button>
      ))}
    </div>
  )
}
