'use client'

import { useSyncExternalStore } from 'react'
import { usePathname } from 'next/navigation'
import { ChevronLeft } from 'lucide-react'
import ListeReglagesV2, { type ClePlus } from '@/components/dashboard/ListeReglagesV2'
import AuraAccueil from '@/components/dashboard/AuraAccueil'
import { EnteteParametres } from '@/components/dashboard/EnteteParametres'
import { useFicheListe } from '@/components/dashboard/FicheListeContext'
import { useGrandEcran } from '@/hooks/useGrandEcran'
import { useLocale, useT } from '@/components/i18n/I18nProvider'
import { corps, police, titre } from '@/components/dashboard/FeuilleV2'

// Silhouette de l'écran qui arrive, affichée dès le toucher (les `loading.tsx` du tableau de bord), dans le cadre commun.
//
// Ce qui est connu d'avance est écrit en vrai (titre, liste « Plus », nom du laveur) ; ce qui vient de la base est gris,
// à la taille du vrai contenu pour que rien ne saute. Jamais de faux nom ni de faux chiffre.

const ENVELOPPE = 'pb-6 bg-[color:var(--v2-color-fond)] text-[color:var(--v2-color-encre)]'
const TELEPHONE = 'max-w-3xl mx-auto -mx-3 sm:-mx-4 -mt-6 px-3 sm:px-4'
const PULSE = 'animate-pulse motion-reduce:animate-none'

/** Bloc gris. `carte` : la surface blanche d'une vraie carte, avec ses barres dedans. */
function Barre({ className = '' }: { className?: string }) {
  return <div className={`${className.includes('rounded') ? '' : 'rounded-full'} bg-[color:var(--v2-filet)] ${className}`} />
}
function Carte({ className = '', children }: { className?: string; children?: React.ReactNode }) {
  return <div className={`rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)] p-4 ${className}`}>{children}</div>
}
function LigneRdv() {
  return (
    <Carte className="flex h-[98px] items-start gap-4">
      <Barre className="mt-1 h-4 w-12" />
      <div className="flex-1 space-y-2.5"><Barre className="h-4 w-1/2" /><Barre className="h-3 w-3/4" /><Barre className="h-3 w-1/3" /></div>
    </Carte>
  )
}
function Lignes({ nombre }: { nombre: number }) {
  return (
    <Carte className="space-y-6 py-5">
      {Array.from({ length: nombre }, (_, i) => <div key={i} className="flex items-center justify-between gap-6"><Barre className="h-3.5 w-2/5" /><Barre className="h-3 w-1/5" /></div>)}
    </Carte>
  )
}

const sAbonnerRien = () => () => {}
/** Salut du soir : lu dans le navigateur seulement, le serveur ne connaît pas l'heure de la personne. */
const useSoir = () => useSyncExternalStore(sAbonnerRien, () => new Date().getHours() >= 18, () => false)

function Accueil({ grandEcran }: { grandEcran: boolean }) {
  const t = useT()
  const nom = useFicheListe()?.nom
  const soir = useSoir()
  const gauche = (
    <div className={`space-y-4 ${PULSE}`}>
      <Barre className="mt-6 h-3 w-32" />
      <Carte className="space-y-4">
        <div className="flex items-center gap-5"><Barre className="h-10 w-28" /><div className="flex-1 space-y-2.5"><Barre className="h-4 w-2/3" /><Barre className="h-3 w-4/5" /><Barre className="h-3 w-1/3" /></div></div>
        <Barre className="h-3 w-3/5" />
        <div className="flex gap-2.5"><Barre className="h-12 flex-1 rounded-xl" /><Barre className="h-12 flex-1 rounded-xl" /></div>
      </Carte>
      <Lignes nombre={3} />
    </div>
  )
  return (
    <div className={`relative isolate ${grandEcran ? '' : `${TELEPHONE} pt-6`} ${ENVELOPPE} ${police}`}>
      <AuraAccueil />
      {/* Marge à droite : la place des boutons du vrai en-tête, pour que le nom passe à la ligne au même endroit. */}
      <h1 className={`${grandEcran ? 'pr-11' : 'pr-[84px]'} text-[27px] leading-[1.1] ${titre} break-words`}>{soir ? t('Bonsoir') : t('Bonjour')}{nom ? ` ${nom}` : ''}</h1>
      <div className={PULSE}><Barre className="mt-3 h-3.5 w-36" /><Barre className="mt-2.5 h-3 w-28" /></div>
      {grandEcran
        ? <div className="grid grid-cols-[minmax(0,1fr)_340px] items-start gap-[26px]">{gauche}<div className={`space-y-4 pt-6 ${PULSE}`}><Carte className="h-[76px]" /><Lignes nombre={4} /></div></div>
        : <><Carte className={`mt-4 h-[72px] ${PULSE}`} />{gauche}</>}
    </div>
  )
}

function Agenda({ grandEcran }: { grandEcran: boolean }) {
  const t = useT()
  const loc = useLocale()
  // Le mois ne s'écrit que dans le navigateur : autour de minuit, le serveur pourrait en écrire un autre.
  const mois = useSyncExternalStore(sAbonnerRien, () => new Date().toLocaleDateString(loc, { month: 'long' }), () => '')
  return (
    <div className={`${grandEcran ? '' : `${TELEPHONE} pt-6`} space-y-5 ${ENVELOPPE} ${police}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className={`${grandEcran ? 'text-[22px]' : 'text-[21px] capitalize'} ${titre}`}>{grandEcran ? t('Agenda') : mois || ' '}</h1>
          <Barre className={`mt-2.5 h-3 w-40 ${PULSE}`} />
        </div>
        <div className={`flex gap-2 ${PULSE}`}><Barre className="h-11 w-11" /><Barre className="h-11 w-11" /></div>
      </div>
      <div className={`grid grid-cols-7 gap-1.5 ${PULSE}`}>{Array.from({ length: 7 }, (_, i) => <Barre key={i} className="h-16 rounded-2xl" />)}</div>
      {grandEcran
        ? <Carte className={`h-[420px] ${PULSE}`} />
        : <div className={`space-y-3 ${PULSE}`}><LigneRdv /><LigneRdv /><LigneRdv /></div>}
    </div>
  )
}

function Clients({ grandEcran }: { grandEcran: boolean }) {
  const t = useT()
  return (
    <div className={`${grandEcran ? '' : `${TELEPHONE} pt-6`} space-y-5 ${ENVELOPPE} ${police}`}>
      <div><h1 className={`text-[21px] ${titre}`}>{t('Clients')}</h1><Barre className={`mt-2 h-3 w-20 ${PULSE}`} /></div>
      <Barre className={`h-11 ${PULSE}`} />
      {grandEcran
        ? (
          <div className={`grid grid-cols-[180px_minmax(0,1fr)_minmax(0,1.9fr)] items-start gap-5 ${PULSE}`}>
            <Lignes nombre={5} /><div className="space-y-3">{Array.from({ length: 6 }, (_, i) => <Carte key={i} className="h-[62px]"><Barre className="h-3.5 w-1/2" /></Carte>)}</div><Carte className="h-[420px]" />
          </div>
        )
        : (
          <div className={`space-y-5 ${PULSE}`}>
            <div className="h-[108px] rounded-[var(--v2-radius-surface)] bg-[color:var(--v2-filet-fort)]" />
            <div className="grid grid-cols-2 gap-2.5">{Array.from({ length: 4 }, (_, i) => <Carte key={i} className="h-[126px]"><Barre className="h-6 w-10" /><Barre className="mt-4 h-3.5 w-3/4" /></Carte>)}</div>
          </div>
        )}
    </div>
  )
}

function Chiffres({ grandEcran }: { grandEcran: boolean }) {
  const t = useT()
  return (
    <div className={`${grandEcran ? '' : `${TELEPHONE} pt-6`} space-y-5 ${ENVELOPPE} ${police}`}>
      <div>
        <h1 className={`text-[21px] ${titre}`}>{t('Chiffres')}</h1>
        <p className={`mt-1 text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('Argent, acquisition et clients — au même endroit')}</p>
      </div>
      <div className={`space-y-5 ${PULSE}`}>
        <Barre className={`h-11 ${grandEcran ? 'w-72' : ''}`} />
        <div className={grandEcran ? 'grid grid-cols-[260px_minmax(0,1fr)] items-start gap-5' : 'space-y-5'}>
          <div className="space-y-4"><Barre className="h-3 w-24" /><Barre className="h-9 w-40" /><Lignes nombre={3} /></div>
          <Carte><Barre className="h-[200px] rounded-2xl" /></Carte>
        </div>
      </div>
    </div>
  )
}

/** Ligne de « Plus » allumée pour chaque adresse. Guide, fidélité et promotions s'ouvrent depuis une autre ligne. */
const LIGNE_PLUS: Record<string, ClePlus> = {
  '/dashboard/abonnement': 'abonnement', '/dashboard/parrainage': 'parrainage', '/dashboard/guide': 'reglages',
  '/dashboard/parametres/profil': 'profil', '/dashboard/parametres/liens': 'liens', '/dashboard/parametres/prestations': 'prestations',
  '/dashboard/parametres/acompte': 'acompte', '/dashboard/parametres/horaires': 'horaires', '/dashboard/parametres/apparence': 'apparence',
  '/dashboard/parametres/reglages': 'reglages', '/dashboard/parametres/remises': 'remises', '/dashboard/parametres/fidelite': 'remises',
  '/dashboard/parametres/promotions': 'remises', '/dashboard/parametres/argent': 'argent', '/dashboard/parametres/compte': 'compte', '/dashboard/parametres/outils': 'outils',
}

function SousEcran({ grandEcran, chemin }: { grandEcran: boolean; chemin: string }) {
  const fiche = useFicheListe()
  const contenu = (
    <div className={`space-y-5 ${PULSE}`}>
      <div className="flex items-center gap-2 text-[color:var(--v2-filet-fort)]"><ChevronLeft size={22} strokeWidth={2} aria-hidden className="-ml-1" /><Barre className="h-5 w-40" /></div>
      <Lignes nombre={4} />
      <Lignes nombre={3} />
    </div>
  )
  if (!grandEcran) return <div className={`${TELEPHONE} pt-6 ${ENVELOPPE}`}>{contenu}</div>
  if (!fiche || !(chemin in LIGNE_PLUS)) return <div className={ENVELOPPE}>{contenu}</div>
  return (
    <div className={`flex flex-col gap-5 ${ENVELOPPE}`}>
      <div className="w-full"><ListeReglagesV2 {...fiche} selection={LIGNE_PLUS[chemin]} /></div>
      <div className="min-w-0 w-full">{contenu}</div>
    </div>
  )
}

function Plus({ grandEcran }: { grandEcran: boolean }) {
  const fiche = useFicheListe()
  if (!fiche) return <SousEcran grandEcran={grandEcran} chemin="" />
  if (!grandEcran) return <><EnteteParametres /><div className={`max-w-3xl mx-auto space-y-6 ${police}`}><ListeReglagesV2 {...fiche} selection={null} /></div></>
  return (
    <>
    <EnteteParametres />
    <div className={`flex flex-col gap-5 ${ENVELOPPE} ${police}`}>
      <div className="w-full"><ListeReglagesV2 {...fiche} selection={null} /></div>
      {/* Les cartes de l'onglet « Ma page » : deux colonnes, comme le vrai écran. */}
      <div className={`grid grid-cols-[repeat(auto-fill,minmax(min(440px,100%),1fr))] gap-5 ${PULSE}`}><Carte className="h-[220px]" /><Carte className="h-[220px]" /><Carte className="h-[180px]" /><Carte className="h-[180px]" /></div>
    </div>
    </>
  )
}

export default function SqueletteEcran() {
  const t = useT()
  const chemin = usePathname() ?? ''
  const grandEcran = useGrandEcran()
  const Ecran = chemin === '/dashboard' ? Accueil
    : chemin === '/dashboard/calendrier' ? Agenda
    : chemin === '/dashboard/clients' ? Clients
    : chemin === '/dashboard/chiffres' ? Chiffres
    : chemin === '/dashboard/parametres' ? Plus
    : null
  return (
    <div data-squelette aria-busy>
      <span role="status" className="sr-only">{t('Chargement…')}</span>
      {Ecran ? <Ecran grandEcran={grandEcran} /> : <SousEcran grandEcran={grandEcran} chemin={chemin} />}
    </div>
  )
}
