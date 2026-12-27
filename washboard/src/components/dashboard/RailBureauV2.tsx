'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState } from 'react'
import ChoixNouveauV2 from '@/components/dashboard/ChoixNouveauV2'
import { ThemeToggle } from '@/components/ui/ThemeToggle'
import { LogOut } from 'lucide-react'
import { useT } from '@/components/i18n/I18nProvider'
import { IconeAide, PointNonLu } from '@/components/dashboard/IconeAide'
import { PastilleNombre } from '@/components/dashboard/PastilleNombre'
import { useAttenteNavigation } from '@/lib/useAttenteNavigation'
import SelecteurLangue from '@/components/i18n/SelecteurLangue'
import { police, nom, corps, corpsFort } from '@/components/dashboard/typographieV2'

// Rail de navigation — passe « châssis bureau » (2026-10-05, Alexandre, 2026-10-03). Ce que
// deviennent, sur grand écran, les 5 destinations de BarreBasV2.tsx + « Documents » épinglé :
// voir `washboard-design/maquettes/bureau-2026/index.html` (`.rail`) et son README (« Documents »
// épinglé sous les cinq, séparé par un filet). Monté par DashboardShell quand l'écran n'est pas
// un téléphone (`useEcranRail()`) ; sur téléphone, BarreBasV2 prend sa place — voir
// DashboardShell.tsx, `showBarreBas`/`showRailBureau`.
//
// Pas de `badgesOffre` : comme BarreBasV2, ce rail reste une
// liste de 5 destinations + 1 épinglée, jamais un sous-menu détaillé par fonctionnalité —
// chaque écran (Chiffres, Plus) sait déjà lui-même ce que son offre ne couvre pas
// (`OffreContext`), le rail n'a pas à le deviner en double.
//
// « Documents », comme « Chiffres », pointe toujours vers `/dashboard/chiffres/documents`. Les
// autres entrées (Aujourd'hui, Agenda, Clients, Plus) gardent les mêmes adresses depuis toujours.

// Initiales d'avatar — même algorithme que ClientsViewV2.tsx / ParametresFormV2.tsx
// (dupliqué comme eux plutôt que partagé : une poignée de lignes de présentation, pas de
// la logique métier à centraliser).
function initiales(texte: string): string {
  const mots = texte.trim().split(/\s+/).filter(Boolean)
  if (mots.length === 0) return '?'
  if (mots.length === 1) return mots[0].slice(0, 2).toUpperCase()
  return (mots[0][0] + mots[mots.length - 1][0]).toUpperCase()
}

type Destination = {
  href: string
  label: string
  actif: (p: string) => boolean
  icone: React.ReactNode
  /** Repère du tuto ordinateur (`data-visite-cible`, voir `lib/visiteGuidee.ts`). */
  cibleVisite?: string
}

// Icônes reprises du sprite de la maquette bureau (même style que BarreBasV2 : trait 1.8px,
// pas d'épaisseur qui change avec l'état actif — ici c'est le fond de la ligne qui porte
// l'état, voir `.rail-item.active` dans la maquette).
const ICONE_MAISON = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1z" />
  </svg>
)
const ICONE_AGENDA = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
    <path d="M8 3v4M16 3v4M3.5 10h17" />
  </svg>
)
const ICONE_CLIENTS = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M3.5 20v-1.5A4.5 4.5 0 0 1 8 14h3a4.5 4.5 0 0 1 4.5 4.5V20" />
    <circle cx="9.5" cy="8" r="3.5" />
    <path d="M17 14.2a4.5 4.5 0 0 1 3.5 4.3V20" />
    <path d="M16 4.6a3.5 3.5 0 0 1 0 6.8" />
  </svg>
)
const ICONE_EQUIPE = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M12 3.5v3M6.5 6.5h11A2.5 2.5 0 0 1 20 9v7a2.5 2.5 0 0 1-2.5 2.5h-6L7 21.5v-3h-.5A2.5 2.5 0 0 1 4 16V9a2.5 2.5 0 0 1 2.5-2.5z" />
    <path d="M9 11.5v1.5M15 11.5v1.5" />
  </svg>
)
const ICONE_CHIFFRES = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M5 20V11M12 20V4M19 20v-7" />
  </svg>
)
const ICONE_PLUS_DESTINATION = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <circle cx="5" cy="12" r="1.4" fill="currentColor" />
    <circle cx="12" cy="12" r="1.4" fill="currentColor" />
    <circle cx="19" cy="12" r="1.4" fill="currentColor" />
  </svg>
)
const ICONE_DOCUMENT = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M7 3.5h7l4 4V19a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 19V5a1.5 1.5 0 0 1 1.5-1.5z" />
    <path d="M14 3.5V8h4" />
    <path d="M9 13h6M9 16.5h6" />
  </svg>
)

const ASSISTANTS = '/dashboard/parametres/assistants'

function destinations(employe = false, equipe = false): Destination[] {
  // Un employé (offre Business) n'a que son tableau de bord et son agenda : ni clients, ni chiffres, ni réglages.
  if (employe) {
    return [
      { href: '/employe', label: 'Aujourd’hui', actif: p => p === '/employe', icone: ICONE_MAISON },
      { href: '/employe/calendrier', label: 'Agenda', actif: p => p.startsWith('/employe/calendrier'), icone: ICONE_AGENDA },
    ]
  }
  return [
    { href: '/dashboard', label: 'Aujourd’hui', actif: p => p === '/dashboard', icone: ICONE_MAISON },
    { href: '/dashboard/calendrier', label: 'Agenda', actif: p => p.startsWith('/dashboard/calendrier'), icone: ICONE_AGENDA },
    { href: '/dashboard/clients', label: 'Clients', actif: p => p.startsWith('/dashboard/clients'), icone: ICONE_CLIENTS },
    {
      href: '/dashboard/chiffres',
      label: 'Chiffres',
      actif: p =>
        (p.startsWith('/dashboard/chiffres') && !p.startsWith('/dashboard/chiffres/documents') && !p.startsWith('/dashboard/chiffres/devis'))
        || p.startsWith('/dashboard/crm')
        || p.startsWith('/dashboard/compta'),
      icone: ICONE_CHIFFRES,
    },
    // « Mon équipe » (Alexandre, 2026-12-27) : les collègues IA, et la connexion de Claude ou ChatGPT, sortis de « Plus ».
    ...(equipe ? [{ href: `${ASSISTANTS}/agents`, label: 'Mon équipe', actif: (p: string) => p.startsWith(ASSISTANTS), icone: ICONE_EQUIPE }] : []),
    { href: '/dashboard/parametres', label: 'Plus', actif: p => p.startsWith('/dashboard/parametres') && !(equipe && p.startsWith(ASSISTANTS)), icone: ICONE_PLUS_DESTINATION, cibleVisite: 'rail-plus' },
  ]
}

// « Devis » : les demandes reçues en ligne et les devis, avec le nombre de demandes à traiter. Seulement pour un laveur à qui
// « Demander un devis » est ouvert (lib/demandesDevis.ts).
const DEVIS: Destination = {
  href: '/dashboard/chiffres/devis',
  label: 'Devis',
  actif: p => p.startsWith('/dashboard/chiffres/devis'),
  icone: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M3.5 12.5v-8a1 1 0 0 1 1-1h8l8 8-9 9z" />
      <circle cx="8" cy="8" r="1.2" />
    </svg>
  ),
}

function destinationDocuments(): Destination {
  return {
    // Toujours `/dashboard/chiffres/documents` : voir le commentaire plus haut.
    href: '/dashboard/chiffres/documents',
    label: 'Documents',
    actif: p => p.startsWith('/dashboard/chiffres/documents') || p.startsWith('/dashboard/chiffres/contrats') || p.startsWith('/dashboard/factures'),
    icone: ICONE_DOCUMENT,
  }
}

const AIDE: Destination = {
  href: '/dashboard/assistance',
  label: 'Aide et assistance',
  actif: p => p.startsWith('/dashboard/assistance'),
  icone: <IconeAide taille={19} trait={1.8} />,
}

// Rail RÉDUIT sous 1024px (audit du 2026-10-10) : entre 880 et 1023px de fenêtre — un écran de
// 1366px affiché à 150 % dans Windows n'en donne que ~910 au navigateur — le rail ne garde que ses
// icônes (`--bureau-rail-largeur` passe à 76px, globals.css) pour laisser aux écrans la place de
// leur mise en page ordinateur. Les libellés restent lus par les lecteurs d'écran (`sr-only`) et
// apparaissent au survol (`title`).
const COMPACT_MASQUE = 'max-[1023px]:sr-only'

function LigneRail({ item, actif, onViser, nonLus = 0, nombre }: { item: Destination; actif: boolean; onViser: (href: string) => void; nonLus?: number; nombre?: number | null }) {
  const t = useT()
  return (
    <Link
      href={item.href}
      // `onNavigate` et non `onClick` : un clic qui ouvre un nouvel onglet n'allume rien ici.
      onNavigate={() => onViser(item.href)}
      title={t(item.label)}
      data-visite-cible={item.cibleVisite}
      aria-current={actif ? 'page' : undefined}
      // Fenêtre basse (portable, zoom Windows) : lignes resserrées, tout le menu tient sans défiler.
      className={`flex h-[42px] shrink-0 items-center gap-[11px] [@media(max-height:680px)]:h-9 rounded-[var(--v2-radius-bouton)] px-3 max-[1023px]:justify-center max-[1023px]:px-0 text-[13.5px] ${corpsFort} transition-[color,background-color,box-shadow,scale] duration-[var(--v2-duration-press)] active:scale-[.98] motion-reduce:active:scale-100 ${
        actif
          ? 'bg-[color:var(--v2-color-surface)] text-[color:var(--v2-color-encre)] shadow-[0_1px_3px_rgba(22,22,26,.08)] dark:shadow-[0_1px_3px_rgba(0,0,0,.4)]'
          : 'text-[color:var(--v2-color-gris)] hover:text-[color:var(--v2-color-encre)]'
      }`}
    >
      <span className="relative shrink-0 [&>svg]:block [&>svg]:h-[19px] [&>svg]:w-[19px]">
        {item.icone}
        {nonLus > 0 && <PointNonLu className="-right-[6px] -top-[6px] min-[1024px]:hidden" fond="var(--v2-color-surface)" />}
        <PastilleNombre n={nombre} className="absolute -right-[13px] -top-[9px] min-[1024px]:hidden" />
      </span>
      <span className={COMPACT_MASQUE}>{t(item.label)}</span>
      <PastilleNombre n={nombre} className="ml-auto max-[1023px]:hidden" />
      {nonLus > 0 && (
        <span className="ml-auto flex items-center gap-1.5 text-[12.5px] text-[color:var(--v2-color-accent)] max-[1023px]:sr-only">
          <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-[color:var(--v2-color-accent)]" />
          {nonLus > 9 ? '9+' : nonLus}<span className="sr-only"> {t('non lu')}{nonLus > 1 ? 's' : ''}</span>
        </span>
      )}
    </Link>
  )
}

type Props = {
  /** Nom tel qu'enregistré sur la fiche laveur (`washer.name`) — un seul champ, pas de
   *  distinction société/personne comme dans la maquette (« Éclat Mobile » / « Julien
   *  Roussel ») : le schéma réel n'a qu'un nom. Absent pour un compte sans fiche laveur
   *  (ex. support) — voir DashboardShell.tsx, `washerName`. */
  washerName?: string
  /** PWA installée (téléphone ou ordinateur) — décide de l'ajout déconnexion/thème
   *  ci-dessous. */
  isPwa: boolean
  /** Déjà calculé par DashboardShell (`planEffectif`/`accesComplet`, PlanBadge) : pas
   *  recalculé ici, pour ne jamais diverger de ce que montre le reste du châssis. */
  offreLabel: string
  offreCouleur: string | null
  /** Rail d'un employé : deux destinations, sans « Nouveau », sans Documents, sans offre ; déconnexion toujours visible. */
  employe?: boolean
  /** Réponses de l'équipe pas encore lues. Reçu en prop : le rail est hors de `SupportBadgesContext`. */
  nonLus?: number | null
  /** « Demander un devis » ouvert à ce laveur : une ligne de plus. */
  devis?: boolean
  devisATraiter?: number | null
  /** « Mon équipe » ouverte à ce laveur (lib/ia/equipe.ts) : une destination de plus. */
  equipe?: boolean
}

export function RailBureauV2({ washerName, isPwa, offreLabel, offreCouleur, employe = false, nonLus, devis = false, devisATraiter, equipe = false }: Props) {
  const t = useT()
  const pathname = usePathname() ?? ''
  const [enAttente, viser] = useAttenteNavigation()
  // La ligne touchée s'allume tout de suite, sans attendre que sa page soit prête.
  const adresse = enAttente ?? pathname
  const items = destinations(employe, equipe)
  const docs = destinationDocuments()
  const [choixOuvert, setChoixOuvert] = useState(false)

  return (
    <>
    <nav
      aria-label={t('Navigation')}
      className={`wb-rail-verre m-3.5 mr-0 flex shrink-0 flex-col rounded-[var(--bureau-radius-chassis)] p-3.5 ${police}`}
      style={{ width: 'var(--bureau-rail-largeur)', margin: '14px 0 14px 14px' }}
    >
      {/* Marque — remplace ce que montrait l'ancien en-tête (« WashBoard » + le nom de la
          fiche laveur en gris dessous, voir DashboardShell.tsx) : même paire d'informations,
          pas la paire société/personne de la maquette, que le schéma ne porte pas. */}
      <div className="flex items-center gap-2.5 px-1.5 pb-[18px] pt-1 max-[1023px]:justify-center max-[1023px]:px-0">
        <span className="block h-[34px] w-[34px] shrink-0 overflow-hidden rounded-[9px]">
          {/* eslint-disable-next-line @next/next/no-img-element -- logo statique, taille gérée par CSS */}
          <img src="/LogoWashBoard.png" alt="" className="h-full w-full object-cover" />
        </span>
        <span className={`min-w-0 leading-[1.15] ${COMPACT_MASQUE}`}>
          <span className={`block truncate text-[13.5px] ${nom} text-[color:var(--v2-color-encre)]`}>{t('WashBoard')}</span>
          {washerName && (
            <span className={`block truncate text-[11px] ${corps} text-[color:var(--v2-color-gris)]`}>{washerName}</span>
          )}
        </span>
      </div>

      {/* Nouveau — même choix que le bouton central de BarreBasV2.tsx (rendez-vous, ou devis
          et facture). */}
      {!employe && <button
        type="button"
        title={t('Ajouter')}
        aria-haspopup="dialog"
        data-visite-cible="rail-nouveau"
        onClick={() => setChoixOuvert(true)}
        className={`mx-0.5 mb-[18px] flex h-11 shrink-0 items-center justify-center gap-2 rounded-[var(--v2-radius-pilule)] text-[13.5px] ${corpsFort} shadow-[0_4px_14px_rgba(48,96,144,.35)] dark:shadow-[0_4px_14px_rgba(110,159,208,.35)]`}
        style={{ background: 'var(--v2-color-accent)', color: 'var(--v2-color-sur-accent)' }}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" aria-hidden>
          <path d="M12 5v14M5 12h14" />
        </svg>
        <span className={COMPACT_MASQUE}>{t('Nouveau')}</span>
      </button>}

      {/* Les 5 destinations */}
      <div className="flex flex-1 flex-col gap-0.5">
        {items.map(item => (
          <LigneRail key={item.label} item={item} actif={item.actif(adresse)} onViser={viser} />
        ))}
      </div>

      {/* Documents, épinglé à part — un filet au-dessus, pas fondu dans la liste
          (Alexandre, 2026-10-03). */}
      {!employe && (
        <div className="mt-2.5 flex flex-col gap-0.5 border-t border-[color:var(--v2-filet)] pt-2.5">
          {devis && <LigneRail item={DEVIS} actif={DEVIS.actif(adresse)} onViser={viser} nombre={devisATraiter} />}
          <LigneRail item={docs} actif={docs.actif(adresse)} onViser={viser} />
          <LigneRail item={AIDE} actif={AIDE.actif(adresse)} onViser={viser} nonLus={nonLus ?? 0} />
        </div>
      )}

      {/* Pied : l'offre du laveur, et — ajout hors maquette — déconnexion/thème côté site. */}
      <div className="mt-2 border-t border-[color:var(--v2-filet)] pt-3">
        {washerName && (
          <div className="flex items-center gap-2 px-2.5 py-1.5 text-[12px] max-[1023px]:justify-center max-[1023px]:px-0" title={`${washerName} · ${offreLabel}`}>
            <span
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] bg-[color:var(--v2-color-encre)] text-[11px] ${corpsFort} text-[color:var(--v2-color-surface)]`}
              aria-hidden
            >
              {initiales(washerName)}
            </span>
            <span className={`truncate ${corpsFort} text-[color:var(--v2-color-encre)] ${COMPACT_MASQUE}`}>{washerName}</span>
            {!employe && <span
              className={`${COMPACT_MASQUE} ml-auto shrink-0 whitespace-nowrap rounded-full border px-[7px] py-[2px] text-[10.5px] font-bold uppercase tracking-[0.06em] ${corps}`}
              style={{ borderColor: 'var(--v2-filet-fort)', color: offreCouleur ?? 'var(--v2-color-gris)' }}
            >
              {offreLabel}
            </span>}
          </div>
        )}

        {/* Absente de la maquette (ses captures restent côté application installée, où « Plus »
            porte déjà déconnexion/thème — ParametresFormV2.tsx) : le rail retire l'ancien
            en-tête EN ENTIER (consigne de la passe), donc sans cette ligne un laveur sur
            ordinateur n'aurait aucun moyen de se déconnecter. Masqué côté application
            installée : redondant, Plus l'a déjà. */}
        {(!isPwa || employe) && (
          <div className="mt-1 flex items-center justify-between gap-1 px-2.5 max-[1023px]:flex-col max-[1023px]:px-0">
            <form action="/api/auth/logout" method="POST">
              <button type="submit" title={t('Déconnexion')} aria-label={t('Déconnexion')} className={`flex items-center text-[12px] ${corpsFort}`} style={{ color: 'var(--v2-color-rouge)' }}>
                <LogOut size={17} strokeWidth={2} aria-hidden className="min-[1024px]:hidden" />
                <span className="max-[1023px]:hidden">{t('Déconnexion')}</span>
              </button>
            </form>
            <span className="flex items-center"><SelecteurLangue direction="haut" /><ThemeToggle nav /></span>
          </div>
        )}
      </div>
    </nav>
    {/* Hors du rail : son effet de verre enfermerait la fenêtre dans sa largeur. */}
    {choixOuvert && <ChoixNouveauV2 onClose={() => setChoixOuvert(false)} onNaviguer={href => viser(href.split('?')[0])} />}
    </>
  )
}
