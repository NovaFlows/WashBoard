'use client'

import Link from 'next/link'
import { ChevronLeft } from 'lucide-react'
import ListeReglagesV2, { type ClePlus, type ReglagesListeProps } from '@/components/dashboard/ListeReglagesV2'
import { useGrandEcran } from '@/hooks/useGrandEcran'
import { useT } from '@/components/i18n/I18nProvider'
import { corps, corpsFort, police } from '@/components/dashboard/typographieV2'
import './eclairee.css'

// Cartes des pages d'onglet de « Plus » sur ordinateur (refonte du 2026-12-27, étape 2 de la
// piste H) : une carte par rubrique, sur deux colonnes pleine largeur, comme la maquette
// « Refonte de la page Plus (ordinateur) ». Chaque carte porte l'`id` visé par sa pastille.

/** Bouton discret d'une carte (« Modifier », « + Ajouter… ») : 40 px de haut, facile à viser. */
export const BOUTON_CARTE = `inline-flex h-10 items-center rounded-[11px] border border-[color:var(--v2-filet-fort)] px-4 text-[13.5px] ${corpsFort} text-[color:var(--v2-color-accent)] transition-colors hover:bg-[color:var(--v2-filet)]`

/** Les cartes, empilées (maquette validée : titre à gauche, contenu à droite). Deux cartes
 *  `demi` qui se suivent se partagent une rangée (Horaires et Zone). */
export function GrilleCartes({ children }: { children: React.ReactNode }) {
  return <div className="mt-5 grid grid-cols-[repeat(auto-fill,minmax(min(480px,100%),1fr))] items-stretch gap-4">{children}</div>
}

export function CartePlus({ id, titre, sousTitre, action, ajout, etiquette, demi, empile, eclairee, className = '', children }: {
  id: string
  titre: string
  sousTitre?: string
  /** Lien « Modifier », sous le titre, vers l'écran détaillé. */
  action?: { href: string; label: string }
  /** Petit lien sur la ligne du titre, à droite (« + Ajouter une catégorie ») : ne prend pas de hauteur. */
  ajout?: { href: string; label: string }
  /** Petite étiquette à côté du titre (« À compléter »…). */
  etiquette?: React.ReactNode
  /** Moitié de la largeur : deux cartes sur une rangée. */
  demi?: boolean
  /** Titre au-dessus du contenu (colonnes étroites, comme l'éditeur Apparence). */
  empile?: boolean
  /** Halo autour de la carte, pour une nouveauté. */
  eclairee?: boolean
  /** Classes en plus sur la carte (place dans une grille). */
  className?: string
  children?: React.ReactNode
}) {
  const titreH2 = (
    <h2 id={`${id}-titre`} className={`flex flex-wrap items-center gap-2 text-[17px] ${corpsFort} tracking-tight`}>
      {titre}
      {etiquette}
    </h2>
  )
  const enTete = (
    <div className="min-w-0">
      {ajout ? (
        <div className="flex items-center justify-between gap-3">
          {titreH2}
          <Link href={ajout.href} className={`-my-1 -mr-2 inline-flex h-8 shrink-0 items-center rounded-[9px] px-2 text-[13.5px] ${corpsFort} text-[color:var(--v2-color-accent)] transition-colors hover:bg-[color:var(--v2-filet)]`}>
            {ajout.label}
          </Link>
        </div>
      ) : titreH2}
      {sousTitre && <p className={`mt-1 text-[12.5px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>{sousTitre}</p>}
      {action && (
        <Link href={action.href} className={`mt-3 ${BOUTON_CARTE}`}>
          {action.label}
        </Link>
      )}
    </div>
  )
  return (
    <section
      id={id}
      aria-labelledby={`${id}-titre`}
      className={`scroll-mt-6 rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)] p-5 ${demi ? '' : 'col-span-full'} ${eclairee ? 'wb-ecl' : ''} ${className}`}
    >
      {empile ? (
        <>{enTete}{children && <div className="mt-4">{children}</div>}</>
      ) : (
        // Comme la maquette : titre (220px) et contenu (340px mini) côte à côte quand la carte est
        // assez large, sinon le contenu passe sous le titre (demi-cartes).
        <div className="flex flex-wrap gap-x-7 gap-y-3.5">
          <div className="min-w-0 flex-[0_0_220px]">{enTete}</div>
          <div className="min-w-0 flex-[1_1_340px]">{children}</div>
        </div>
      )}
    </section>
  )
}

/** Ligne « libellé · valeur » dans une carte, avec séparateur. */
export function LigneCarte({ label, valeur, droite, href }: { label: string; valeur?: React.ReactNode; droite?: React.ReactNode; href?: string }) {
  const contenu = (
    <>
      <span className="min-w-0 flex-1">
        <span className={`block text-[14px] ${corpsFort}`}>{label}</span>
        {valeur !== undefined && <span className={`block truncate text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>{valeur}</span>}
      </span>
      {droite}
    </>
  )
  const classe = 'flex min-h-[52px] items-center gap-3 border-t border-[color:var(--v2-filet)] py-2.5 first:border-t-0 first:pt-0'
  if (href) return <Link href={href} className={`${classe} -mx-2 rounded-[10px] px-2 hover:bg-[color:var(--v2-filet)] first:pt-2.5`}>{contenu}</Link>
  return <div className={classe}>{contenu}</div>
}

/** Étiquette ambre « À compléter », verte « Activé »… */
export function Etiquette({ ton, children }: { ton: 'ambre' | 'vert' | 'gris'; children: React.ReactNode }) {
  const couleur = ton === 'ambre' ? 'var(--v2-color-ambre)' : ton === 'vert' ? 'var(--v2-color-vert, #15803d)' : 'var(--v2-color-gris)'
  return (
    <span className={`inline-flex h-6 items-center rounded-full px-2.5 text-[12px] ${corpsFort}`} style={{ color: couleur, background: `color-mix(in srgb, ${couleur} 12%, transparent)` }}>
      {children}
    </span>
  )
}

/** Bouton secondaire (contour) en lien. */
export function BoutonLien({ href, children, principal, externe }: { href: string; children: React.ReactNode; principal?: boolean; externe?: boolean }) {
  const classe = `inline-flex h-11 items-center gap-1.5 rounded-[11px] px-4 text-[14px] ${corpsFort} ${principal ? 'text-white' : 'border border-[color:var(--v2-filet-fort)] hover:bg-[color:var(--v2-filet)]'}`
  const style = principal ? { background: 'var(--v2-color-accent)' } : undefined
  if (externe) return <a href={href} className={classe} style={style}>{children}</a>
  return <Link href={href} className={classe} style={style}>{children}</Link>
}

/** Page d'un onglet de Plus : l'en-tête à onglets puis les cartes. Sur téléphone (ces pages n'y
 *  sont pas liées, mais l'adresse peut s'ouvrir), un retour vers Plus et les cartes en colonne. */
export function EcranOngletPlus({ liste, selection, children }: { liste: ReglagesListeProps; selection: ClePlus; children: React.ReactNode }) {
  const t = useT()
  const grandEcran = useGrandEcran()
  if (!grandEcran) {
    return (
      <div className={`mx-auto max-w-3xl ${police}`}>
        <Link href="/dashboard/parametres" className={`inline-flex h-11 items-center gap-1 text-[15px] ${corpsFort}`}>
          <ChevronLeft size={20} strokeWidth={2} aria-hidden />
          {t('Plus')}
        </Link>
        {children}
      </div>
    )
  }
  return (
    <div className={`space-y-1 ${police}`}>
      <ListeReglagesV2 {...liste} selection={selection} />
      {children}
    </div>
  )
}
