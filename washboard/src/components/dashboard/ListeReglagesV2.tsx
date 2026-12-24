'use client'

import { resumeNotifications } from '@/components/dashboard/FeuilleNotificationsV2'
import { useNotificationsPush } from '@/hooks/useNotificationsPush'
import { usePreferenceLocale } from '@/hooks/usePreferenceLocale'
import { CLE_CARTE_CACHEE } from '@/lib/reglagesMasques'
import { CarteListe, Chevron, NonLus, TitreSection } from '@/components/dashboard/ListeV2'
import { IconeAide } from '@/components/dashboard/IconeAide'
import { PastilleNombre } from '@/components/dashboard/PastilleNombre'
import { useSupportBadges } from '@/components/dashboard/SupportBadgesContext'
import { PLAN_LABELS, type Plan } from '@/lib/plan'
import Link from 'next/link'
import { useRef, useState, useEffect } from 'react'
import { useGrandEcran } from '@/hooks/useGrandEcran'
import { annoncerNavigation } from '@/components/dashboard/BarreBasV2'
import { SITE_URL_FALLBACK } from '@/lib/plan'
import { useDesignMobile } from '@/hooks/useDesignMobile'
import { useT } from '@/components/i18n/I18nProvider'
import { police, corps, corpsFort } from '@/components/dashboard/typographieV2'

// Liste « Plus » — extraite de ParametresFormV2.tsx (passe bureau, 2026-10-06) pour être
// réutilisable À CÔTÉ du contenu de chacune des 5 destinations qu'elle ouvre (Mon profil, Mes
// liens, Prestations et prix, Horaires, Apparence de ma page) : c'est elle que
// `washboard-design/maquettes/bureau-2026/index.html` (écrans 60 et 10) montre à gauche, en
// permanence, pendant qu'un réglage s'affiche à droite — le même geste que Clients et
// l'Agenda, déjà livrés (voir `ClientsViewV2.tsx`).
//
// Jamais rendue seule hors d'un écran « grand écran » (≥880px, voir `useGrandEcran`) : sur
// téléphone (PWA ou site), chaque destination reste sa propre page plein écran, et c'est
// `ParametresFormV2` qui rend cette liste SEULE, sans colonne de droite — comportement inchangé
// par cette extraction.
//
// `selection` marque la ligne de la destination actuellement ouverte (fond `--v2-filet`, comme
// `.compte-row.selected` dans la maquette) — `null` sur `/dashboard/parametres` elle-même, où
// aucune ligne n'est ouverte (écran de repos).
//
// Chaque appelant passe ce qu'il a déjà sous la main, jamais une colonne lue en plus pour
// l'occasion (voir le rapport de la passe) : `servicesCount`/`resumeHoraires`/
// `facturationIncomplete`/`brandColor` restent `undefined` quand la page qui ouvre cet écran
// n'a pas déjà cette donnée (ex. « Mes liens » n'a jamais lu les prestations) — la ligne
// s'affiche alors sans son annotation plutôt qu'avec un chiffre ou un badge inventé, même
// règle que `ParametresFormV2` avant cette passe.
//
// `'reglages'` et `'abonnement'` (passe « Plus bureau, second lot », 2026-10-06) : les quatre
// écrans qu'ouvre la section « Mon compte » (Réglages, Abonnement, et — un niveau plus bas,
// depuis Réglages — Guide et Assistance) marquent tous la MÊME ligne sélectionnée que celle
// qu'on a cliquée pour y arriver. Guide et Assistance n'ont pas leur propre ligne ICI (elles
// vivent dans la liste « De l'aide » de `ReglagesV2`, pas dans celle-ci) : leur pane affiche
// donc `selection="reglages"` ET son propre fil d'Ariane « ‹ Réglages », exactement comme la
// maquette (écrans 63/64 : la ligne surlignée à gauche reste « Réglages », un petit lien
// « ‹ Réglages » apparaît en haut du panneau).
export type ClePlus = 'profil' | 'liens' | 'prestations' | 'remises' | 'acompte' | 'horaires' | 'apparence' | 'reglages' | 'abonnement' | 'parrainage' | null

export type ReglagesListeProps = {
  nom: string
  slug?: string | null
  brandColor?: string | null
  plan: Plan
  grandfathered?: boolean
  servicesCount?: number
  resumeHoraires?: string
  facturationIncomplete?: boolean
}

const nom2 = `${police} [font-weight:var(--v2-type-nom-poids)] [font-stretch:var(--v2-type-nom-largeur)]`

// Icônes de l'écran « Plus » sur téléphone : traits de 1,7 px, comme la barre du bas.
const ICONES = {
  liste: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  horloge: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2',
  palette: 'M12 3a9 9 0 1 0 0 18c1.5 0 2-1 1.5-2.2-.5-1.2.3-2.3 1.6-2.3H17a4 4 0 0 0 4-4C21 6.5 17 3 12 3z',
  lien: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  barres: 'M4 20V10M10 20V4M16 20v-7M2 20h20',
  document: 'M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6',
  profil: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 21c0-4 4-6 8-6s8 2 8 6',
  carte: 'M6 5h12a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3zM3 10h18',
  cadeau: 'M6 9h12a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2zM12 9v11M3 9h18M12 9c-3 0-4-4-1.5-4S12 9 12 9zM12 9c3 0 4-4 1.5-4S12 9 12 9z',
  reglages: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 5a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM8 15a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
  copier: 'M11 9h7a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2zM5 15V6a2 2 0 0 1 2-2h8',
  etiquette: 'M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9zM8 8h.01',
  globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c2.5 2.5 3.5 5.5 3.5 9s-1 6.5-3.5 9M12 3c-2.5 2.5-3.5 5.5-3.5 9s1 6.5 3.5 9',
  externe: 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5',
  loupe: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-3.5-3.5',
  billet: 'M5 6h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
} as const

function Icone({ d, taille = 22, className = '' }: { d: string; taille?: number; className?: string }) {
  return (
    <svg width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={`shrink-0 ${className}`}>
      <path d={d} />
    </svg>
  )
}

/** Tuile : grande zone de toucher, icône en haut, titre et détail en bas. */
function Tuile({ href, icone, titre, detail, pastille, nombre, cibleVisite, ouvert, onOuvrir }: { href: string; icone: string; titre: string; detail?: string; pastille?: string; nombre?: number | null; cibleVisite?: string; ouvert: boolean; onOuvrir: (href: string) => void }) {
  return (
    <Link href={href} data-visite-cible={cibleVisite} onClick={() => onOuvrir(href)} aria-busy={ouvert || undefined} className={`flex min-h-[92px] min-w-0 flex-col justify-between gap-2.5 rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] p-3.5 transition-colors duration-100 active:bg-[color:var(--v2-filet)] ${ouvert ? 'bg-[color:var(--v2-filet)]' : 'bg-[color:var(--v2-color-surface)]'}`}>
      <span className="flex items-start justify-between">
        <span className="flex h-[34px] w-[34px] items-center justify-center rounded-[11px] text-[color:var(--v2-color-accent)]" style={{ background: 'color-mix(in srgb, var(--v2-color-accent) 10%, transparent)' }}>
          <Icone d={icone} />
        </span>
        <PastilleNombre n={nombre} />
      </span>
      <span className="min-w-0">
        <span className={`flex items-center gap-1.5 text-[15px] ${corpsFort}`}>
          <span className="min-w-0 leading-tight">{titre}</span>
          {pastille && <span className="h-3 w-3 shrink-0 rounded-full border border-[color:var(--v2-filet-fort)]" style={{ backgroundColor: pastille }} aria-hidden />}
        </span>
        {detail && <span className={`block truncate text-[12.5px] ${corps} text-[color:var(--v2-color-gris)]`}>{detail}</span>}
      </span>
    </Link>
  )
}

/** Ligne de liste avec icône, pour les réglages du compte. */
function LigneIcone({ href, icone, label, valeur, signal, ouvert, onOuvrir }: { href: string; icone: string | React.ReactNode; label: string; valeur?: string; signal?: React.ReactNode; ouvert: boolean; onOuvrir: (href: string) => void }) {
  return (
    <Link href={href} onClick={() => onOuvrir(href)} aria-busy={ouvert || undefined} className={`-mx-2 flex min-h-[52px] items-center gap-3 rounded-[12px] px-2 py-1.5 transition-colors duration-100 active:bg-[color:var(--v2-filet)] ${ouvert ? 'bg-[color:var(--v2-filet)]' : ''}`}>
      {typeof icone === 'string' ? <Icone d={icone} className="text-[color:var(--v2-color-gris)]" /> : icone}
      <span className={`shrink-0 text-[15px] ${corps}`}>{label}</span>
      {valeur ? <span className={`min-w-0 flex-1 truncate text-right text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>{valeur}</span> : <span className="flex-1" />}
      {signal}
      <Chevron />
    </Link>
  )
}

// Même algorithme que ClientsViewV2.tsx / RailBureauV2.tsx — dupliqué comme eux plutôt que
// partagé, voir leur propre commentaire pour pourquoi.
function initiales(texte: string): string {
  const mots = texte.trim().split(/\s+/).filter(Boolean)
  if (mots.length === 0) return '?'
  if (mots.length === 1) return mots[0].slice(0, 2).toUpperCase()
  return (mots[0][0] + mots[mots.length - 1][0]).toUpperCase()
}

// Sur ordinateur, la même colonne de 320px sert à la page « Plus » ET à chaque écran qui ouvre
// un réglage : un seul sous-menu, la ligne ouverte allumée (l'ancien affichage sur deux colonnes
// a disparu avec la refonte du 2026-12-24).
type Props = ReglagesListeProps & { selection: ClePlus }

export default function ListeReglagesV2({
  nom, slug, brandColor, plan, grandfathered, servicesCount, resumeHoraires, facturationIncomplete, selection,
}: Props) {
  const t = useT()
  const { estEquipeSupport, unreadSupportCount, unreadTeamCount, devisATraiter } = useSupportBadges()
  const { etat: etatNotifications } = useNotificationsPush()
  const mobile = useDesignMobile()
  // Conservée telle quelle (voir ParametresFormV2 avant cette passe, 2026-09-27) : la carte
  // « Configuration de votre compte » se met de côté depuis elle-même.
  usePreferenceLocale(CLE_CARTE_CACHEE)
  const notifications = resumeNotifications(etatNotifications, mobile)
  const planLabel = grandfathered ? t('Accès complet') : PLAN_LABELS[plan]
  const grandEcran = useGrandEcran()
  const [copie, setCopie] = useState<'ok' | 'echec' | null>(null)
  const [filtre, setFiltre] = useState('')
  const minuterie = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (minuterie.current) clearTimeout(minuterie.current) }, [])
  // Destination touchée : la ligne reste grisée et le contour de la barre tourne jusqu'à l'arrivée
  // de la page (sinon rien ne dit qu'on a touché quand le serveur met du temps à répondre).
  const [ouvert, setOuvert] = useState<string | null>(null)
  useEffect(() => {
    if (!ouvert) return
    const minuteur = setTimeout(() => setOuvert(null), 15_000)
    return () => clearTimeout(minuteur)
  }, [ouvert])
  function naviguer(href: string) { setOuvert(href); annoncerNavigation() }
  async function copierLien() {
    let ok = true
    try { await navigator.clipboard.writeText(`${SITE_URL_FALLBACK}/book/${slug}`) } catch { ok = false }
    setCopie(ok ? 'ok' : 'echec')
    if (minuterie.current) clearTimeout(minuterie.current)
    minuterie.current = setTimeout(() => setCopie(null), 2500)
  }

  // Écran « Plus » au repos sur téléphone (refonte du 2026-12-07, Alexandre : « chargé et pas
  // ergonomique pour un format app ») : des tuiles pour ce qu'on règle de sa page et pour l'argent,
  // une courte liste pour le compte. Ordinateur et écrans qui ouvrent un réglage (`selection` non
  // nul) gardent la liste d'avant, inchangée. Les repères du tuto (`voir-page`, `lien`) sont gardés.
  if (!grandEcran && selection === null) {
    const nbPrestations = typeof servicesCount === 'number' ? (servicesCount > 1 ? t('{n} prestations', { n: servicesCount }) : t('{n} prestation', { n: servicesCount })) : undefined
    return (
      <div className={`flex flex-col gap-[18px] pt-4 ${police}`}>
        <div>
          <TitreSection>{t('Ma page de réservation')}</TitreSection>
          <div className="grid grid-cols-2 gap-2.5">
            <Tuile ouvert={ouvert === '/dashboard/parametres/prestations'} onOuvrir={naviguer} href="/dashboard/parametres/prestations" icone={ICONES.liste} titre={t('Prestations et prix')} detail={nbPrestations} />
            <Tuile ouvert={ouvert === '/dashboard/parametres/horaires'} onOuvrir={naviguer} href="/dashboard/parametres/horaires" icone={ICONES.horloge} titre={t('Horaires')} detail={resumeHoraires} />
            <Tuile ouvert={ouvert === '/dashboard/parametres/apparence'} onOuvrir={naviguer} href="/dashboard/parametres/apparence" icone={ICONES.palette} titre={t('Ma page')} detail={t('Logo, couleur')} pastille={brandColor ?? undefined} />
            <Tuile ouvert={ouvert === '/dashboard/parametres/liens'} onOuvrir={naviguer} href="/dashboard/parametres/liens" icone={ICONES.lien} titre={t('Mes liens')} detail={t('Réservation, réseaux')} cibleVisite="lien" />
          </div>
        </div>

        <div>
          <TitreSection>{t('Mon argent')}</TitreSection>
          <div className="grid grid-cols-2 gap-2.5">
            <Tuile ouvert={ouvert === '/dashboard/chiffres'} onOuvrir={naviguer} href="/dashboard/chiffres" icone={ICONES.barres} titre={t('Chiffres')} detail={t('Argent, clients')} />
            <Tuile ouvert={ouvert === '/dashboard/chiffres/documents'} onOuvrir={naviguer} href="/dashboard/chiffres/documents" icone={ICONES.document} titre={t('Devis et factures')} detail={devisATraiter === null ? t('Écrits à la main') : t('Demandes reçues')} nombre={devisATraiter} />
            <Tuile ouvert={ouvert === '/dashboard/parametres/acompte'} onOuvrir={naviguer} href="/dashboard/parametres/acompte" icone={ICONES.billet} titre={t('Acompte')} detail={t('À la réservation')} />
            <Tuile ouvert={ouvert === '/dashboard/parametres/remises'} onOuvrir={naviguer} href="/dashboard/parametres/remises" icone={ICONES.etiquette} titre={t('Remises et fidélité')} detail={t('Promos, créneaux')} />
          </div>
        </div>

        <CarteListe>
          <LigneIcone ouvert={ouvert === '/dashboard/parametres/profil'} onOuvrir={naviguer} href="/dashboard/parametres/profil" icone={ICONES.profil} label={t('Mon profil')} valeur={facturationIncomplete ? t('À compléter') : t('Entreprise, factures')} />
          <LigneIcone ouvert={ouvert === '/dashboard/abonnement'} onOuvrir={naviguer} href="/dashboard/abonnement" icone={ICONES.carte} label={t('Abonnement')} valeur={planLabel} />
          <LigneIcone ouvert={ouvert === '/dashboard/parrainage'} onOuvrir={naviguer} href="/dashboard/parrainage" icone={ICONES.cadeau} label={t('Parrainage')} valeur={grandfathered ? t('14 jours d’essai en plus pour vos collègues') : t('1 mois offert par collègue abonné')} />
          <LigneIcone
            ouvert={ouvert === '/dashboard/parametres/reglages'} onOuvrir={naviguer}
            href="/dashboard/parametres/reglages" icone={ICONES.reglages} label={t('Réglages')}
            signal={notifications.ton === 'ambre'
              ? <span className="h-[7px] w-[7px] shrink-0 rounded-full" style={{ background: 'var(--v2-color-ambre)' }} aria-hidden />
              : undefined}
          />
          <LigneIcone
            ouvert={ouvert === '/dashboard/assistance'} onOuvrir={naviguer}
            href="/dashboard/assistance" icone={<IconeAide className="shrink-0 text-[color:var(--v2-color-gris)]" />} label={t('Aide et assistance')}
            valeur={unreadSupportCount ? undefined : t('Écrire à l’équipe')}
            signal={<NonLus count={unreadSupportCount} />}
          />
        </CarteListe>

        <div className="rounded-[var(--v2-radius-surface)] bg-[color:var(--v2-color-surface)] border border-[color:var(--v2-filet)] p-3.5">
          <div className="flex items-center gap-3">
            <span className={`w-12 h-12 shrink-0 rounded-[14px] bg-[color:var(--v2-color-encre)] text-[color:var(--v2-color-surface)] flex items-center justify-center text-[17px] ${corpsFort} tracking-tight`} aria-hidden>{initiales(nom)}</span>
            <span className="flex-1 min-w-0 flex flex-col gap-px">
              <span className={`text-[18px] ${nom2} truncate`}>{nom}</span>
              {slug && <span className={`text-[13px] ${corps} text-[color:var(--v2-color-gris)] truncate`}>{SITE_URL_FALLBACK.replace(/^https?:\/\//, '')}/book/{slug}</span>}
            </span>
          </div>
          {slug && (
            <div className="mt-3 flex gap-2">
              <a href={`/book/${slug}`} data-visite-cible="voir-page" className={`flex-1 h-11 rounded-xl flex items-center justify-center text-[15px] ${corpsFort} text-white`} style={{ background: 'var(--v2-color-accent)' }}>{t('Voir ma page')}</a>
              <button type="button" onClick={copierLien} className={`flex-1 h-11 rounded-xl border border-[color:var(--v2-filet-fort)] flex items-center justify-center gap-1.5 text-[15px] ${corpsFort}`}>
                <Icone d={ICONES.copier} taille={18} />
                {copie === 'ok' ? t('Lien copié.') : copie === 'echec' ? t('Copie impossible') : t('Copier le lien')}
              </button>
            </div>
          )}
        </div>

        {estEquipeSupport && (
          <div className="px-1.5 text-[14px]">
            <Link href="/dashboard/support" className={`inline-flex items-center gap-2 ${corps} text-[color:var(--v2-color-gris)]`}>
              {t('Équipe')} · {t('Outil interne')}
              <NonLus count={unreadTeamCount} />
            </Link>
          </div>
        )}
      </div>
    )
  }

  // Ordinateur (refonte du 2026-12-24, Yanis : « trop fouillis, on s'y perd », piste B de la
  // maquette « Refonte de la page Plus (ordinateur) ») : un sous-menu compact, rangé par SUJET et
  // non plus par fréquence (« Une fois », « De temps en temps »), avec une recherche en tête.
  // Chiffres et Déconnexion n'y sont plus : la barre latérale les porte déjà. Les annotations
  // restent celles que l'appelant a sous la main (même règle qu'avant : rien d'inventé).
  // `selection === null` = la page « Plus » elle-même, qui montre la page de réservation.
  const groupes: GroupeMenu[] = [
    {
      titre: t('Ma page de réservation'),
      lignes: [
        {
          cle: 'page', href: '/dashboard/parametres', icone: ICONES.globe, label: t('Page de réservation'), mots: 'lien voir apercu',
          action: slug ? (
            <a href={`/book/${slug}`} data-visite-cible="voir-page" aria-label={t('Voir ma page')} title={t('Voir ma page')} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] text-[color:var(--v2-color-gris)] hover:bg-[color:var(--v2-filet)] hover:text-[color:var(--v2-color-encre)]">
              <Icone d={ICONES.externe} taille={16} />
            </a>
          ) : undefined,
        },
        {
          cle: 'apparence', href: '/dashboard/parametres/apparence', icone: ICONES.palette, label: t('Apparence de ma page'), mots: 'logo couleur message fond photo',
          droite: brandColor ? <span className="h-3 w-3 shrink-0 rounded-full border border-[color:var(--v2-filet-fort)]" style={{ backgroundColor: brandColor }} aria-hidden /> : undefined,
        },
        { cle: 'liens', href: '/dashboard/parametres/liens', icone: ICONES.lien, label: t('Mes liens'), mots: 'reseaux instagram facebook partager', cibleVisite: 'lien' },
      ],
    },
    {
      titre: t('Mon activité'),
      lignes: [
        { cle: 'prestations', href: '/dashboard/parametres/prestations', icone: ICONES.liste, label: t('Prestations et prix'), mots: 'zone intervention tarif prix duree', droite: typeof servicesCount === 'number' ? <Valeur>{String(servicesCount)}</Valeur> : undefined },
        { cle: 'horaires', href: '/dashboard/parametres/horaires', icone: ICONES.horloge, label: t('Horaires'), mots: 'jours ouverture creneaux conges', droite: resumeHoraires ? <Valeur>{resumeHoraires}</Valeur> : undefined },
        { cle: 'remises', href: '/dashboard/parametres/remises', icone: ICONES.etiquette, label: t('Remises et fidélité'), mots: 'promotion promo fidelite carte reduction' },
      ],
    },
    {
      titre: t('Mon argent'),
      lignes: [
        { cle: null, href: '/dashboard/chiffres/documents', icone: ICONES.document, label: t('Devis et factures'), mots: 'devis facture document comptabilite', droite: <PastilleNombre n={devisATraiter} /> },
        { cle: 'acompte', href: '/dashboard/parametres/acompte', icone: ICONES.billet, label: t('Acompte'), mots: 'paiement reservation avance' },
      ],
    },
    {
      titre: t('Mon compte'),
      lignes: [
        {
          cle: 'profil', href: '/dashboard/parametres/profil', icone: ICONES.profil, label: t('Mon profil'), mots: 'entreprise siret facturation email mot de passe telephone connexion',
          droite: facturationIncomplete ? <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11.5px] ${corpsFort}`} style={{ color: 'var(--v2-color-ambre)', background: 'color-mix(in srgb, var(--v2-color-ambre) 14%, transparent)' }}>{t('À compléter')}</span> : undefined,
        },
        { cle: 'abonnement', href: '/dashboard/abonnement', icone: ICONES.carte, label: t('Abonnement'), mots: 'offre plan formule paiement', droite: <Valeur>{planLabel}</Valeur> },
        { cle: 'parrainage', href: '/dashboard/parrainage', icone: ICONES.cadeau, label: t('Parrainage'), mots: 'collegue mois offert' },
        {
          cle: 'reglages', href: '/dashboard/parametres/reglages', icone: ICONES.reglages, label: t('Réglages'), mots: 'notifications langue theme guide aide',
          droite: notifications.ton === 'ambre' ? <span className="h-[7px] w-[7px] shrink-0 rounded-full" style={{ background: 'var(--v2-color-ambre)' }} aria-hidden /> : undefined,
        },
      ],
    },
  ]
  const recherche = normaliser(filtre)
  const visibles = groupes
    .map(g => ({ ...g, lignes: recherche ? g.lignes.filter(l => normaliser(`${l.label} ${l.mots}`).includes(recherche)) : g.lignes }))
    .filter(g => g.lignes.length > 0)
  const cleActive = selection ?? 'page'

  return (
    <nav aria-label={t('Plus')} className={`rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)] p-2.5 ${police}`}>
      <label className="flex h-10 items-center gap-2 rounded-[11px] border border-[color:var(--v2-filet-fort)] px-3 focus-within:border-[color:var(--v2-color-accent)]">
        <Icone d={ICONES.loupe} taille={16} className="text-[color:var(--v2-color-gris)]" />
        <span className="sr-only">{t('Rechercher un réglage')}</span>
        <input
          type="search"
          value={filtre}
          onChange={e => setFiltre(e.target.value)}
          placeholder={t('Rechercher un réglage')}
          className={`min-w-0 flex-1 bg-transparent text-[14px] outline-none ${corps} placeholder:text-[color:var(--v2-color-gris)]`}
        />
      </label>

      {visibles.length === 0 && (
        <p className={`px-2.5 py-4 text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('Aucun réglage ne correspond.')}</p>
      )}

      {visibles.map(g => (
        <div key={g.titre} className="mt-3">
          <p className={`px-2.5 pb-1 text-[12px] ${corpsFort} text-[color:var(--v2-color-gris)]`}>{g.titre}</p>
          {g.lignes.map(l => (
            <LigneMenu key={l.href} ligne={l} active={l.cle !== null && l.cle === cleActive} ouvert={ouvert === l.href} onOuvrir={naviguer} />
          ))}
        </div>
      ))}

      {estEquipeSupport && !recherche && (
        <div className="mt-3 border-t border-[color:var(--v2-filet)] px-2.5 pt-3 pb-1">
          <Link href="/dashboard/support" className={`inline-flex items-center gap-2 text-[13px] ${corps} text-[color:var(--v2-color-gris)] hover:text-[color:var(--v2-color-encre)]`}>
            {t('Outil interne')} · {t('Équipe')}
            <NonLus count={unreadTeamCount} />
          </Link>
        </div>
      )}
    </nav>
  )
}

type LigneMenuDonnees = {
  /** Destination allumée quand elle est ouverte ; `null` pour une page hors de « Plus » (Devis). */
  cle: ClePlus | 'page'
  href: string
  icone: string
  label: string
  /** Mots-clés (sans accents) pour la recherche, en plus du libellé. */
  mots: string
  droite?: React.ReactNode
  action?: React.ReactNode
  cibleVisite?: string
}
type GroupeMenu = { titre: string; lignes: LigneMenuDonnees[] }

function normaliser(texte: string): string {
  return texte.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
}

function Valeur({ children }: { children: React.ReactNode }) {
  return <span className={`min-w-0 max-w-[120px] truncate text-right text-[12.5px] ${corps} text-[color:var(--v2-color-gris)]`}>{children}</span>
}

function LigneMenu({ ligne, active, ouvert, onOuvrir }: { ligne: LigneMenuDonnees; active: boolean; ouvert: boolean; onOuvrir: (href: string) => void }) {
  const fond = active
    ? { background: 'color-mix(in srgb, var(--v2-color-accent) 10%, transparent)', color: 'var(--v2-color-accent)' }
    : undefined
  return (
    <div className={`flex items-center gap-1 rounded-[11px] ${active ? '' : 'hover:bg-[color:var(--v2-filet)]'} ${ouvert && !active ? 'bg-[color:var(--v2-filet)]' : ''}`} style={fond}>
      <Link
        href={ligne.href}
        data-visite-cible={ligne.cibleVisite}
        aria-current={active ? 'page' : undefined}
        aria-busy={ouvert || undefined}
        onClick={() => onOuvrir(ligne.href)}
        className="flex min-h-[40px] min-w-0 flex-1 items-center gap-2.5 px-2.5 py-1.5"
      >
        <Icone d={ligne.icone} taille={18} className={active ? '' : 'text-[color:var(--v2-color-gris)]'} />
        <span className={`min-w-0 flex-1 truncate text-[14px] ${active ? corpsFort : corps}`}>{ligne.label}</span>
        {ligne.droite}
      </Link>
      {ligne.action && <span className="pr-1">{ligne.action}</span>}
    </div>
  )
}
