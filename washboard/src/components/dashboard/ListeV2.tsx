'use client'

import Link from 'next/link'
import { useT } from '@/components/i18n/I18nProvider'
import { corps, corpsFort } from '@/components/dashboard/typographieV2'

// Kit visuel des listes de « Plus » (lignes, cartes, titres), sorti de ParametresFormV2.tsx :
// ParametresFormV2 importe ListeReglagesV2, ApercuPageV2, DiagnosticPwa et lib/facture, que
// tout écran voulant seulement une `Chevron` ou une `CarteListe` embarquait avec lui, et il
// formait une boucle d'import avec ListeReglagesV2. ParametresFormV2 ré-exporte ces éléments.

export function Chevron() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden style={{ stroke: 'var(--v2-color-gris)', opacity: 0.55 }}>
      <path d="m9.5 5.5 6.5 6.5-6.5 6.5" />
    </svg>
  )
}

/** Bout de ligne sur ordinateur : l'aspect d'un bouton, dans une ligne déjà cliquable en entier
 *  (d'où un `span`, jamais un bouton dans un bouton). La ligne porte la classe `group`. */
export function ActionLigne({ children }: { children: React.ReactNode }) {
  return (
    <span className={`inline-flex h-9 shrink-0 items-center rounded-[10px] border border-[color:var(--v2-filet-fort)] px-3.5 text-[13.5px] ${corpsFort} text-[color:var(--v2-color-accent)] transition-colors group-hover:bg-[color:var(--v2-filet)]`}>
      {children}
    </span>
  )
}

// Messages non lus du canal d'assistance : point plein + le mot, jamais une
// pastille colorée (tableau des tics d'IA, refonte.md). Même seuil de
// troncature que UnreadCountBadge (« 9+ ») — un « 47 » n'apprend rien de plus
// qu'un « beaucoup » à quelqu'un qui n'a pas ouvert ses messages. `null`/`0` :
// rien ne s'affiche, jamais un « 0 non lu ».
export function NonLus({ count }: { count: number | null | undefined }) {
  const t = useT()
  if (!count || count <= 0) return null
  return (
    <span className={`inline-flex items-center gap-1.5 text-[12.5px] ${corpsFort} shrink-0`} style={{ color: 'var(--v2-color-accent)' }}>
      <span aria-hidden className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: 'var(--v2-color-accent)' }} />
      {count > 9 ? '9+' : count} {t('non lu')}{count > 1 ? 's' : ''}
    </span>
  )
}

type LigneProps = {
  label: string
  valeur?: string | null
  sousLabel?: string
  /** Signal à droite du libellé (ex. `NonLus`), avant le chevron. */
  signal?: React.ReactNode
  href?: string
  onClick?: () => void
  chevron?: boolean
  /** Passe bureau (2026-10-06) : la destination que cette ligne ouvre est celle affichée à
   *  droite en ce moment (voir `ListeReglagesV2.tsx`) — fond `--v2-filet`, comme
   *  `.compte-row.selected` dans la maquette. Toujours `false` ailleurs (défaut), où `Ligne`
   *  n'a jamais porté de notion de sélection avant cette passe.
   *
   *  Le gris va de bord à bord de la carte sans toucher à la mise en page : `LIGNE_SELECTIONNEE`
   *  prolonge le fond par deux ombres pleines de 16px (le padding de `CarteListe`) que
   *  `overflow-hidden` coupe au bord et aux coins arrondis. Une marge négative (`-mx-4 px-4`)
   *  a été essayée puis abandonnée : elle changeait la largeur de `sousLabel` et le tronquait. */
  selected?: boolean
  /** Repère de la visite guidée (`VisiteGuidee.tsx`), quand cette ligne mène à
   *  un écran que le tuto présente — ex. « Mes liens », qui porte le lien de
   *  réservation (onglet « Page client » côté site). */
  cibleVisite?: string
}

// Fond de la ligne ouverte : `--v2-filet` + ombres latérales de 16px (voir `selected`).
export const LIGNE_SELECTIONNEE = 'bg-[color:var(--v2-filet)] shadow-[-16px_0_0_var(--v2-filet),16px_0_0_var(--v2-filet)]'

// Une ligne du menu. `href` → lien (navigation), `onClick` sans `href` →
// bouton (action sur place, ex. le thème). `chevron` par défaut vrai, mis à
// faux quand la ligne n'ouvre rien ailleurs (Déconnexion, Apparence — cette
// dernière bascule sur place plutôt que de naviguer vers un écran qui
// n'existe pas encore, déviation assumée par rapport à la maquette qui
// pointe vers l'artboard de référence `Sombre.dc.html`).
export function Ligne({ label, valeur, sousLabel, signal, href, onClick, chevron = true, selected = false, cibleVisite }: LigneProps) {
  const contenu = (
    <>
      {/* La valeur peut être longue (le résumé des horaires) : c'est elle qui rétrécit et se
          termine par « … », jamais l'intitulé, et le chevron reste visible. Sans ça, la ligne
          débordait de la carte et le texte se coupait au milieu d'un chiffre (2026-09-27). */}
      <span className={`shrink-0 text-[15px] ${corps}`}>{label}</span>
      {sousLabel && <span className={`min-w-0 flex-1 truncate text-right text-[12.5px] ${corps} text-[color:var(--v2-color-gris)]`}>{sousLabel}</span>}
      {valeur && <span className={`min-w-0 ${sousLabel ? 'shrink-0' : 'flex-1'} truncate text-right text-[13.5px] ${corps} text-[color:var(--v2-color-gris)]`}>{valeur}</span>}
      {!sousLabel && !valeur && <span className="flex-1" />}
      {signal}
      {chevron && <Chevron />}
    </>
  )
  const classe = `flex items-center gap-2.5 min-h-[46px] sm:min-h-[54px] py-1.5 w-full text-left ${selected ? LIGNE_SELECTIONNEE : ''}`
  if (href) {
    return <Link href={href} data-visite-cible={cibleVisite} className={classe}>{contenu}</Link>
  }
  return (
    <button type="button" data-visite-cible={cibleVisite} onClick={onClick} className={classe}>
      {contenu}
    </button>
  )
}

// Une carte-liste : fond surface, filet, rayon de surface, lignes séparées
// par un filet fin — planche Système, mêmes jetons que ChiffresArgent.tsx.
export function CarteListe({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`rounded-[var(--v2-radius-surface)] bg-[color:var(--v2-color-surface)] border border-[color:var(--v2-filet)] overflow-hidden ${className}`}>
      <div className="px-4 divide-y divide-[color:var(--v2-filet)]">
        {children}
      </div>
    </div>
  )
}

export function TitreSection({ children }: { children: React.ReactNode }) {
  return (
    <p className={`text-[13px] ${corpsFort} text-[color:var(--v2-color-gris)] px-0.5 pb-2`}>
      {children}
    </p>
  )
}

// Fil d'Ariane du panneau de droite, grand écran UNIQUEMENT (planche Système, écrans 63/64 de
// la maquette bureau) : Guide et Assistance n'ont pas leur propre ligne dans `ListeReglagesV2`
// (elles s'ouvrent depuis la liste « De l'aide » de `ReglagesV2`, un niveau plus bas) — la
// ligne surlignée à gauche reste donc « Réglages », et c'est CE petit lien qui dit où l'on est
// vraiment. Absent sur téléphone : le chevron de retour de l'en-tête mobile joue déjà ce rôle.
export function FilAriane({ label, href }: { label: string; href: string }) {
  return (
    <Link
      href={href}
      className={`mb-1.5 inline-flex items-center gap-1.5 text-[12.5px] ${corps} text-[color:var(--v2-color-gris)] hover:text-[color:var(--v2-color-encre)]`}
    >
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="m14.5 5.5-6.5 6.5 6.5 6.5" />
      </svg>
      {label}
    </Link>
  )
}
