'use client'

import { useState, useEffect, useLayoutEffect, useMemo, useCallback, useRef } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { BarreBasV2 } from './BarreBasV2'
import { RailBureauV2 } from './RailBureauV2'
import { iaOuverte } from '@/lib/ia/services'
import ConfirmationEnvoiV2 from './ConfirmationEnvoiV2'
import GesteRefuseV2 from './GesteRefuseV2'
import RetourGesteV2 from './RetourGesteV2'
import VisiteGuidee from './VisiteGuidee'
import NouveauDevisV2 from './NouveauDevisV2'
import NouvelleEquipeV2 from '@/components/ia/NouvelleEquipeV2'
import { CLE_ANNONCE_EQUIPE } from '@/lib/ia/annonce'
import WashE from '@/components/washE/WashE'
import { FeuilleRetourCompte } from './EspaceTest'
import { estEspaceTest } from '@/lib/espaceTest'
import { SupportBadgesContext } from './SupportBadgesContext'
import { VisiteContext, type SignalDeVisite } from './VisiteContext'
import { FicheListeContext } from './FicheListeContext'
import { OffreContext } from './OffreContext'
import { useProOffert } from './ProOffertContext'
import { PLAN_LABELS, PLAN_COULEURS, planEffectif, doitChoisirFormule, accesComplet, hasFeature, type Plan, type Feature } from '@/lib/plan'
import { isCardRegistered, formatDateFR } from '@/lib/subscription'
import { useSupportUnreadBadge } from '@/lib/useSupportUnreadBadge'
import { useSupportUnreadTeamBadge } from '@/lib/useSupportUnreadTeamBadge'
import { useDemandesDevisATraiter } from '@/hooks/useDemandesDevisATraiter'
import { usePastilleIcone } from '@/hooks/usePastilleIcone'
import { devisEnLigneOuvert } from '@/lib/demandesDevis'
import { useEstEquipeSupport } from '@/lib/useEstEquipeSupport'
import { usePreferenceLocale } from '@/hooks/usePreferenceLocale'
import { usePwaStandalone } from '@/hooks/usePwaStandalone'
import { useNotificationsPush } from '@/hooks/useNotificationsPush'
import { prechargerAgenda } from '@/lib/agendaMemoire'
import { agendaRapideOuvert } from '@/lib/agendaRapide'
import { isPwaStandalone } from '@/lib/pwaStandalone'
import { useEcranRail } from '@/hooks/useEcranRail'
import { useDesignMobile } from '@/hooks/useDesignMobile'
import SuiviPwa from '@/components/dashboard/SuiviPwa'
import SuiviConnexion from '@/components/dashboard/SuiviConnexion'
import { useLocale, useT } from '@/components/i18n/I18nProvider'
import { formaterDuree, type EvenementAvancement } from '@/lib/avancementRdv'

type Props = {
  // Absent pour un compte qui n'a pas de fiche laveur (ex. un membre du
  // support sans compte laveur associé, voir `/dashboard/support`) : dans ce
  // cas, ni le nom ni le badge d'abonnement ne peuvent être affichés — voir
  // plus bas où `washerName` conditionne leur rendu.
  washerName?: string
  children: React.ReactNode
  trialEndsAt?: string | null
  subscriptionStatus?: string | null
  plan?: Plan
  grandfathered?: boolean
  abonnementStripe?: boolean
  cancelsAt?: string | null
  /** Date de création de la fiche : décide si ce compte suit la règle 2026
   *  (retour sur Découverte à la fin de l'essai) ou l'ancienne (suspension). */
  createdAt?: string | null
  /** L'équipe est dans ce compte par un accès support : l'icône de SON appareil ne prend pas le chiffre du laveur. */
  accesSupport?: boolean
  /** Lien public du laveur, pour la liste de bascule anticipée (COMPTES_TEST_RETOUR_GRATUIT). */
  slug?: string | null
  /** Fin de la période payée (colonne écrite par le webhook Stripe) : décide du délai de grâce avant le retour sur Découverte. */
  subscriptionEndsAt?: string | null
  /** Couleur de la marque, pour la liste « Plus » montrée pendant un chargement. */
  brandColor?: string | null
}

// ── Bandeaux d'information : une forme par version ─────────────────────────
//
// Les bandeaux (fin d'essai, paiement en retard, annonce des offres, bêta de
// l'application) restent affichés dans la PWA : c'est de l'information
// commerciale, on ne la retire pas à celui qui est justement en train de
// choisir son offre. Mais ils arrivaient tels quels du site — bleu pleine
// largeur, texte centré, liens soulignés — posés au-dessus du papier de la
// refonte. Alexandre l'a dit le 2026-09-29 en voyant l'écran : « ça n'a rien à
// voir ». D'où cette forme v2 : une carte de la même famille que les autres,
// alignée à gauche, filet de la couleur du ton plutôt qu'un aplat.
//
type TonBandeau = 'accent' | 'vert' | 'ambre' | 'rouge' | 'nouveau'

const V2_POLICE = '[font-family:var(--font-archivo)]'
const V2_FORT = `${V2_POLICE} [font-weight:var(--v2-type-corps-fort-poids)] [font-stretch:var(--v2-type-corps-largeur)]`

/** Couleur v2 d'un ton. « nouveau » n'existe pas dans les jetons : c'est
 *  l'accent, réservé ici aux annonces produit. */
const couleurTon = (ton: TonBandeau) =>
  ton === 'nouveau' ? 'var(--v2-color-accent)' : `var(--v2-color-${ton})`

/** « Nouveau », « Bêta » : pastille teintée, commune aux bandeaux téléphone et ordinateur. */
function PastilleEtiquette({ couleur = 'var(--v2-color-accent)', children }: { couleur?: string; children: React.ReactNode }) {
  return (
    <span
      className="inline-block shrink-0 rounded-full px-[9px] py-1 text-[10px] font-black uppercase leading-none tracking-[0.14em]"
      style={{ color: couleur, background: `color-mix(in srgb, ${couleur} 10%, transparent)` }}
    >
      {children}
    </span>
  )
}

function BandeauV2({ etiquette, ton, children, lien, libelleLien, action, onDismiss }: {
  etiquette?: string
  ton: TonBandeau
  children: React.ReactNode
  lien?: string
  libelleLien?: string
  /** Une action à la place d'un lien (ex. demander l'autorisation des notifications, qui exige un geste du laveur). */
  action?: () => void
  onDismiss?: () => void
}) {
  const t = useT()
  const couleur = couleurTon(ton)
  return (
    <div className="px-3 pt-3 sm:px-4">
      <div
        className="flex items-start gap-2.5 rounded-[var(--v2-radius-carte)] border bg-[color:var(--v2-color-surface)] px-3.5 py-3"
        style={{ borderColor: `color-mix(in srgb, ${couleur} 35%, transparent)` }}
      >
        <span className="min-w-0 flex-1">
          {etiquette && (
            <span className="mb-1.5 block">
              <PastilleEtiquette couleur={couleur}>{etiquette}</PastilleEtiquette>
            </span>
          )}
          <span className={`block text-[13.5px] leading-snug ${V2_FORT} text-[color:var(--v2-color-encre)]`}>
            {children}
          </span>
          {lien && libelleLien && (
            <Link
              href={lien}
              className={`mt-1 inline-block text-[12.5px] ${V2_FORT}`}
              style={{ color: couleur }}
            >
              {libelleLien} →
            </Link>
          )}
          {action && libelleLien && (
            <button
              type="button"
              onClick={action}
              className={`mt-1 inline-block text-left text-[12.5px] ${V2_FORT}`}
              style={{ color: couleur }}
            >
              {libelleLien} →
            </button>
          )}
        </span>
        {onDismiss && (
          <button
            onClick={onDismiss}
            aria-label={t('Fermer')}
            className="-mr-1 -mt-1 shrink-0 p-1 text-[color:var(--v2-color-gris)] transition-opacity hover:opacity-70"
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        )}
      </div>
    </div>
  )
}

// Rhabillage du châssis bureau (passe « bureau », 2026-10-05, décision d'Alexandre) : plus de
// carte posée sur le papier, une simple ligne discrète — le bloc de verre/carte de BandeauV2
// se voyait trop sur un écran déjà dense (menu + rail + contenu large). Ryan, 2026-11-05 : la
// ligne collée en haut faisait « rectangle sec » et touchait le menu — elle devient une carte
// fine décollée du bord, alignée sur le contenu, ombre légère, toujours discrète. Le texte à l'encre
// QUEL QUE SOIT LE TON (pas d'ambre, pas de rouge ici : « une ligne discrète », pas une alerte)
// — seul le lien reste en accent, pour qu'il reste le seul élément qui invite au clic. Le
// padding horizontal reprend celui du `<main>` du châssis bureau (34px, voir plus bas) pour que
// le texte s'aligne avec le contenu qu'il surplombe, au lieu de partir du bord de l'écran.
//
// Le téléphone garde BandeauV2 — ce composant n'est utilisé QUE derrière `showRailBureau`.
function BandeauBureauV2({ etiquette, children, lien, libelleLien, action, onDismiss }: {
  etiquette?: string
  children: React.ReactNode
  lien?: string
  libelleLien?: string
  action?: () => void
  onDismiss?: () => void
}) {
  const t = useT()
  return (
    <div className="px-[34px] pt-[14px]">
      <div className="flex items-center gap-3 rounded-[var(--v2-radius-carte)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)] py-2.5 pl-3.5 pr-3 shadow-[0_1px_2px_rgba(22,22,26,.04),0_6px_18px_rgba(22,22,26,.06)] dark:shadow-[0_1px_3px_rgba(0,0,0,.4)]">
        {etiquette && <PastilleEtiquette>{etiquette}</PastilleEtiquette>}
        <span className={`min-w-0 flex-1 text-[13.5px] leading-snug ${V2_POLICE} text-[color:var(--v2-color-encre)]`}>
          {children}
        </span>
        {lien && libelleLien && (
          <Link
            href={lien}
            className={`shrink-0 rounded-[var(--v2-radius-bouton)] border px-3 py-1.5 text-[13px] ${V2_FORT} transition-opacity hover:opacity-80`}
            style={{ color: 'var(--v2-color-accent)', borderColor: 'color-mix(in srgb, var(--v2-color-accent) 30%, transparent)' }}
          >
            {libelleLien}
          </Link>
        )}
        {action && libelleLien && (
          <button
            type="button"
            onClick={action}
            className={`shrink-0 rounded-[var(--v2-radius-bouton)] border px-3 py-1.5 text-[13px] ${V2_FORT} transition-opacity hover:opacity-80`}
            style={{ color: 'var(--v2-color-accent)', borderColor: 'color-mix(in srgb, var(--v2-color-accent) 30%, transparent)' }}
          >
            {libelleLien}
          </button>
        )}
        {onDismiss && (
          <button
            onClick={onDismiss}
            aria-label={t('Fermer')}
            className="shrink-0 p-1 text-[color:var(--v2-color-gris)] transition-opacity hover:opacity-70"
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        )}
      </div>
    </div>
  )
}

// Arrivées et fins de lavage des laveurs (offre Business), en direct pour le manager devant son ordinateur :
// « [laveur] est arrivé à son rendez-vous », « [laveur] a terminé le lavage ». Un clic mène à la fiche du rendez-vous.
// Sur téléphone, le même événement arrive en notification (voir /api/employe/rdv/[id]/avancement).
//
// Contrairement aux annonces ci-dessous, ce n'est pas un message qu'on range par priorité : c'est une alerte du
// moment, elle s'affiche toujours, et chaque événement une seule fois (la clé est retenue dans le navigateur).
// L'écran interroge le serveur toutes les 45 s, onglet visible seulement : la réponse est minuscule.
const CLE_AVANCEMENTS_VUS = 'wb_avancements_vus'
const INTERVALLE_AVANCEMENTS_MS = 45_000
const AVANCEMENTS_MAX = 2

function lireVus(): string[] {
  try {
    const brut = JSON.parse(localStorage.getItem(CLE_AVANCEMENTS_VUS) ?? '[]')
    return Array.isArray(brut) ? brut.filter((x): x is string => typeof x === 'string') : []
  } catch { return [] }
}

function AvancementLaveursBanner({ bureau, actif }: { bureau: boolean; actif: boolean }) {
  const t = useT()
  const [evenements, setEvenements] = useState<EvenementAvancement[]>([])
  const [vus, setVus] = useState<string[]>([])

  useEffect(() => {
    if (!actif) return
    let vivant = true
    // eslint-disable-next-line react-hooks/set-state-in-effect -- lecture initiale du stockage du navigateur
    setVus(lireVus())
    async function lire() {
      if (document.visibilityState === 'hidden') return
      try {
        const r = await fetch('/api/equipe/avancements', { cache: 'no-store' })
        if (!r.ok) return
        const j = await r.json()
        if (vivant) setEvenements((j.evenements ?? []) as EvenementAvancement[])
      } catch { /* alerte facultative : la notification du téléphone reste le canal sûr */ }
    }
    void lire()
    const minuteur = window.setInterval(() => void lire(), INTERVALLE_AVANCEMENTS_MS)
    const auRetour = () => { if (document.visibilityState === 'visible') void lire() }
    document.addEventListener('visibilitychange', auRetour)
    return () => { vivant = false; window.clearInterval(minuteur); document.removeEventListener('visibilitychange', auRetour) }
  }, [actif])

  if (!actif) return null
  const aMontrer = evenements.filter(e => !vus.includes(e.cle)).slice(0, AVANCEMENTS_MAX)
  if (aMontrer.length === 0) return null

  function marquerVu(cle: string) {
    const suivants = [...vus.filter(c => c !== cle), cle].slice(-100)
    setVus(suivants)
    try { localStorage.setItem(CLE_AVANCEMENTS_VUS, JSON.stringify(suivants)) } catch { /* rien à faire */ }
  }

  return (
    <>
      {aMontrer.map(e => {
        const lien = `/dashboard/calendrier?rdv=${e.rdvId}`
        const texte = e.etape === 'arrive'
          ? t('{laveur} est arrivé à son rendez-vous', { laveur: e.laveur })
          : t('{laveur} a terminé le lavage', { laveur: e.laveur })
        const detail = e.etape === 'termine' && e.duree !== null
          ? `${e.client} · ${t('{duree} de prestation', { duree: formaterDuree(e.duree) })}`
          : e.client
        const contenu = (
          <Link href={lien} onClick={() => marquerVu(e.cle)} className="block">
            <span className="font-semibold">{texte}</span>
            <span className="text-[color:var(--v2-color-gris)]"> · {detail}</span>
          </Link>
        )
        return bureau ? (
          <BandeauBureauV2 key={e.cle} etiquette={e.etape === 'arrive' ? t('Sur place') : t('Terminé')} lien={lien} libelleLien={t('Voir le rendez-vous')} onDismiss={() => marquerVu(e.cle)}>
            {contenu}
          </BandeauBureauV2>
        ) : (
          <BandeauV2 key={e.cle} etiquette={e.etape === 'arrive' ? t('Sur place') : t('Terminé')} ton={e.etape === 'arrive' ? 'accent' : 'vert'} lien={lien} libelleLien={t('Voir le rendez-vous')} onDismiss={() => marquerVu(e.cle)}>
            {contenu}
          </BandeauV2>
        )
      })}
    </>
  )
}

// Invitation à activer les notifications, une seule fois (Alexandre, 2026-12-20), pour qui a installé l'application
// mais n'a pas encore autorisé les notifications. Toucher le bandeau lance l'activation elle-même (c'est le geste du
// laveur qui permet au navigateur de demander l'autorisation) : pas de détour par un réglage.
//
// « Une seule fois » : le bandeau reste jusqu'à ce que le laveur l'ait fermé OU touché, puis ne revient plus — même
// si l'autorisation est refusée (alors seuls les réglages du téléphone peuvent la rendre : inutile d'insister).
// Il ne s'affiche que dans l'application installée, et jamais à qui a déjà les notifications.
const CLE_VU_NOTIFICATIONS_PWA = 'wb_invite_notifications_pwa_vue'
const JOURS_AVANT_INVITATION = 5

function NotificationsPwaBanner({ bureau, actif, onDisponibiliteChange, createdAt }: PropsBandeau & { createdAt?: string | null }) {
  const t = useT()
  const { etat, activer } = useNotificationsPush()
  const [vu, setVu] = useState(true) // masqué tant qu'on n'a pas lu le stockage du navigateur
  const [installee, setInstallee] = useState(false)
  const [assezAncien, setAssezAncien] = useState(false)

  useEffect(() => {
    // Un nouvel inscrit a ses premiers jours pour activer les notifications de lui-même : le bandeau n'arrive qu'au
    // bout de JOURS_AVANT_INVITATION jours (les clients actuels, tous plus anciens, le voient tout de suite).
    const inscrit = createdAt ? new Date(createdAt).getTime() : NaN
    setAssezAncien(Number.isFinite(inscrit) && Date.now() - inscrit >= JOURS_AVANT_INVITATION * 86_400_000)
    let dejaVu = false
    try { dejaVu = !!localStorage.getItem(CLE_VU_NOTIFICATIONS_PWA) } catch { /* affichée quand même */ }
    setInstallee(isPwaStandalone())
    setVu(dejaVu)
  }, [createdAt])

  const visible = installee && assezAncien && !vu && etat === 'inactif'
  useEffect(() => { onDisponibiliteChange(visible) }, [visible, onDisponibiliteChange])

  if (!visible || !actif) return null

  function marquerVu() {
    setVu(true)
    try { localStorage.setItem(CLE_VU_NOTIFICATIONS_PWA, '1') } catch { /* rien à faire */ }
  }
  function activerEtOublier() {
    marquerVu()
    void activer()
  }

  const texte = t('Activez vos notifications pour être prévenu dès qu’un client réserve.')
  const libelle = t('Activer les notifications')
  if (bureau) {
    return (
      <BandeauBureauV2 etiquette={t('Notifications')} libelleLien={libelle} action={activerEtOublier} onDismiss={marquerVu}>
        {texte}
      </BandeauBureauV2>
    )
  }
  return (
    <BandeauV2 etiquette={t('Notifications')} ton="accent" libelleLien={libelle} action={activerEtOublier} onDismiss={marquerVu}>
      {texte}
    </BandeauV2>
  )
}

// Annonce de l'application mobile, en bêta.
//
/** Copie d'essai d'un compte (lib/espaceTest) : toujours affiché, jamais fermable, pour ne pas la prendre pour le vrai compte. */
function BandeauEspaceTest({ bureau }: { bureau: boolean }) {
  const t = useT()
  const [retour, setRetour] = useState(false)
  const texte = t('Vous êtes sur une copie de votre compte, avec des clients inventés.')
  const props = { etiquette: t('Espace de test'), libelleLien: t('Revenir à mon compte'), action: () => setRetour(true) }
  return (
    <>
      {bureau ? <BandeauBureauV2 {...props}>{texte}</BandeauBureauV2> : <BandeauV2 ton="ambre" {...props}>{texte}</BandeauV2>}
      {retour && <FeuilleRetourCompte onClose={() => setRetour(false)} />}
    </>
  )
}

// Deux règles pour qu'un bandeau d'annonce ne devienne pas un meuble qu'on ne
// voit plus :
//   1. il ne s'affiche pas à qui a DÉJÀ activé les notifications — annoncer une
//      nouveauté à quelqu'un qui s'en sert est le meilleur moyen d'apprendre à
//      ignorer les bandeaux ;
//   2. il se ferme, et la fermeture est retenue d'une visite à l'autre.
//
// Il s'affiche en revanche AUSSI sur ordinateur, contrairement à un premier
// réflexe. L'installation se fait certes sur un téléphone, mais le bandeau
// informe, il ne demande pas d'agir sur-le-champ : un laveur qui gère son
// activité depuis son PC n'apprendrait jamais que l'application existe, et
// n'ouvrirait donc jamais le tableau de bord sur son mobile — précisément
// parce qu'il ignore que c'est possible.
const CLE_FERME = 'wb_annonce_app_beta_fermee'

/** Props communes aux quatre bandeaux, pour la coordination « un seul à la fois » (Alexandre,
 *  2026-10-05) et le rhabillage bureau — voir `BandeauBureauV2` et le commentaire au-dessus de
 *  `ORDRE_BANDEAUX` dans `DashboardShell`. Chaque bandeau continue de décider lui-même, comme
 *  avant, s'il A ENVIE de s'afficher (son propre `localStorage`, ses propres conditions) ; ce
 *  qui change, c'est qu'il le SIGNALE au châssis (`onDisponibiliteChange`) au lieu de s'afficher
 *  directement, et n'affiche réellement son contenu que si `actif` le confirme — c'est-à-dire
 *  si aucun bandeau de priorité plus haute n'est lui-même disponible. */
type PropsBandeau = {
  bureau: boolean
  actif: boolean
  onDisponibiliteChange: (dispo: boolean) => void
}

function AppBetaBanner({ bureau, actif, onDisponibiliteChange }: PropsBandeau) {
  const t = useT()
  // On part de « masqué » : ce qui décide de l'affichage n'existe que dans le
  // navigateur, et un rendu serveur différent provoquerait un clignotement.
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    let annule = false
    ;(async () => {
      // Dans l'application installée, l'annonce n'a plus de sens (elle y est déjà) : l'invitation à activer
      // les notifications la remplace.
      if (isPwaStandalone()) return
      try {
        if (localStorage.getItem(CLE_FERME)) return
      } catch {
        // Stockage bloqué (navigation privée, réglage du navigateur) : on
        // affiche quand même, quitte à le remontrer. Mieux vaut un bandeau de
        // trop qu'une annonce que personne ne voit jamais.
      }

      // Déjà abonné aux notifications : il n'a rien à apprendre ici.
      try {
        if ('serviceWorker' in navigator && 'PushManager' in window) {
          const reg = await navigator.serviceWorker.getRegistration()
          if (await reg?.pushManager.getSubscription()) return
        }
      } catch {
        // Impossible de savoir : on affiche, le guide ne fera de mal à personne.
      }

      if (!annule) setVisible(true)
    })()
    return () => { annule = true }
  }, [])

  // Signalé même quand ce bandeau n'est pas celui qu'on montre : c'est ce qui permet au
  // suivant, dans l'ordre de priorité, de savoir qu'il doit rester caché.
  useEffect(() => { onDisponibiliteChange(visible) }, [visible, onDisponibiliteChange])

  if (!visible || !actif) return null

  function fermer() {
    setVisible(false)
    try { localStorage.setItem(CLE_FERME, '1') } catch { /* rien à faire */ }
  }

  if (bureau) {
    return (
      <BandeauBureauV2 etiquette={t('Bêta')} lien="/dashboard/guide#guide-application" libelleLien={t('En savoir plus')} onDismiss={fermer}>
        {t('Recevez vos réservations en notification sur votre téléphone.')}
      </BandeauBureauV2>
    )
  }

  return (
    <BandeauV2
      etiquette={t('Bêta')}
      ton="accent"
      lien="/dashboard/guide#guide-application"
      libelleLien={t('En savoir plus')}
      onDismiss={fermer}
    >
      {t('Recevez vos réservations en notification sur votre téléphone.')}
    </BandeauV2>
  )
}

// Annonce des rappels de rendez-vous par email (2026-11-15), une seule fois par laveur : ils sont
// actifs par défaut (24 h et 3 h avant), réglables dans Messages automatiques. Même règle de fermeture
// que les autres annonces : une fois fermée, on ne la remontre plus.
const CLE_FERMEE_RAPPELS_RDV = 'wb_annonce_rappels_rdv_fermee'

/** Annonce qui se ferme une fois pour toutes (rappels de rendez-vous, nouvelles offres) : `cle` retient la
 *  fermeture sur l'appareil. Étiquette, lien et texte arrivent déjà traduits. Stockage bloqué (navigation
 *  privée) : on affiche quand même, un bandeau de trop plutôt qu'une annonce que personne ne voit. */
function AnnonceFermable({ cle, etiquette, lien, libelleLien, texte, bureau, actif, onDisponibiliteChange }: PropsBandeau & {
  cle: string; etiquette: string; lien: string; libelleLien: string; texte: string
}) {
  // On part de « masqué » : ce qui décide de l'affichage n'existe que dans le navigateur.
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    let fermee = false
    try { fermee = !!localStorage.getItem(cle) } catch { /* affichée quand même */ }
    if (!fermee) setVisible(true)
  }, [cle])

  useEffect(() => { onDisponibiliteChange(visible) }, [visible, onDisponibiliteChange])

  if (!visible || !actif) return null

  function fermer() {
    setVisible(false)
    try { localStorage.setItem(cle, '1') } catch { /* rien à faire */ }
  }

  if (bureau) {
    return (
      <BandeauBureauV2 etiquette={etiquette} lien={lien} libelleLien={libelleLien} onDismiss={fermer}>
        {texte}
      </BandeauBureauV2>
    )
  }
  return (
    <BandeauV2 etiquette={etiquette} ton="nouveau" lien={lien} libelleLien={libelleLien} onDismiss={fermer}>
      {texte}
    </BandeauV2>
  )
}

// Fermer le bandeau d'essai le fermait pour CETTE page seulement : chaque écran rend son
// propre châssis, et il revenait au changement d'onglet (Alexandre, 2026-09-27). Le choix est
// donc retenu sur l'appareil, et repéré par ce que le bandeau ANNONCE — « 23 jours restants ».
// Il se rouvre de lui-même quand ce repère change, c'est-à-dire quand un jour tombe : le
// laveur n'a pas à le revoir dix fois par jour, mais il ne peut pas non plus l'oublier
// jusqu'à l'expiration.
const CLE_BANDEAU_ESSAI = 'wb-bandeau-essai'

// Annonce des 4 offres 2026, une seule fois par laveur.
//
// Même règle de fermeture que AppBetaBanner : une fois fermé, on ne le
// remontre plus. Contrairement à celui-ci, il n'y a pas de condition de
// masquage automatique (« déjà activé les notifications ») — l'information
// concerne tout le monde, y compris un client historique à l'accès complet,
// qui garde le même accès quoi qu'il arrive mais peut vouloir savoir que
// l'offre existe désormais pour en parler à un confrère.
const CLE_FERMEE_OFFRES_2026 = 'wb_annonce_offres_2026_fermee'

function TrialBanner({ trialEndsAt, subscriptionStatus, abonnementStripe, cancelsAt, choisirFormule, grandfathered, subscriptionEndsAt, bureau, actif, onDisponibiliteChange }: {
  trialEndsAt?: string | null; subscriptionStatus?: string | null; abonnementStripe?: boolean; cancelsAt?: string | null; choisirFormule?: boolean; grandfathered?: boolean; subscriptionEndsAt?: string | null
} & PropsBandeau) {
  const t = useT()
  const loc = useLocale()
  const [ferme, setFerme] = usePreferenceLocale(CLE_BANDEAU_ESSAI)
  const [now] = useState(() => Date.now())

  /** Rend le bandeau, ou rien s'il a déjà été fermé pour ce repère. */
  const bandeau = (repere: string, contenu: (fermer: () => void) => React.ReactElement) =>
    (ferme === repere ? null : contenu(() => setFerme(repere)))

  /** Un état du bandeau, dans la forme de la version en cours. Tout bandeau se ferme
   *  (demandé par Alexandre, 2026-09-30) : la porte vers les offres reste dans le menu. */
  const etat = (
    ton: TonBandeau, texte: React.ReactNode, libelleLien: string, fermer?: () => void,
  ) => bureau
    ? (
      <BandeauBureauV2 lien="/dashboard/abonnement" libelleLien={t(libelleLien)} onDismiss={fermer}>
        {texte}
      </BandeauBureauV2>
    )
    : (
      <BandeauV2 ton={ton} lien="/dashboard/abonnement" libelleLien={t(libelleLien)} onDismiss={fermer}>
        {texte}
      </BandeauV2>
    )

  // Toute la logique ci-dessous décide seulement CE QUE ce bandeau voudrait montrer
  // (`contenu`, nullable) — jamais si on l'affiche vraiment : ça, c'est `actif` (coordination
  // « un seul à la fois », voir `PropsBandeau`) qui en décide, plus bas. Repliée dans une
  // fonction plutôt que des `return` directs dans `TrialBanner`, pour pouvoir signaler le
  // résultat (`onDisponibiliteChange`) avant de rendre quoi que ce soit.
  const contenu = ((): React.ReactElement | null => {
    // Essai terminé, aucune formule choisie, et le compte suit la règle 2026 :
    // il tourne sur Découverte. Rien n'est cassé — donc pas de rouge, pas de
    // « votre compte va être suspendu ». Cette branche passe AVANT les autres :
    // sans elle, le laveur lirait « Votre période d'essai a expiré » en rouge
    // alors que sa page de réservation fonctionne toujours.
    if (choisirFormule) {
      return bandeau('choisir-formule', fermer => etat(
        'accent',
        t('Essai terminé — vous êtes sur l’offre Découverte, gratuite. Choisissez votre formule quand vous voulez.'),
        t('Voir les offres'), fermer,
      ))
    }

    // Résiliation programmée : abonnement encore actif jusqu'à la date de fin
    if (cancelsAt && (subscriptionStatus === 'active' || subscriptionStatus === 'trial')) {
      return bandeau(`resilie-${cancelsAt}`, fermer => etat(
        'rouge',
        t('Abonnement résilié — valable jusqu’au {date}', { date: formatDateFR(cancelsAt, loc) }),
        t('Réactiver'), fermer,
      ))
    }

    if (!subscriptionStatus || subscriptionStatus === 'active') return null

    // Client historique dont la période payée court encore (`subscription_ends_at` dans le futur) :
    // son statut peut dire « expired » (reliquat de l'ancien essai), mais il a tout ouvert et rien
    // n'est échu — lui afficher « votre essai a expiré » serait faux (constaté sur AutoNett,
    // 2026-09-30 : grandfathered, échéance au 14 octobre).
    if (grandfathered && subscriptionEndsAt && new Date(subscriptionEndsAt).getTime() > now) return null

    if (subscriptionStatus === 'expired') {
      // Un abonné (client historique ou abonnement déjà réglé) dont l'échéance est passée n'est PAS en
      // « période d'essai » : il a 30 jours de grâce pour régler, calés sur son échéance d'origine
      // (voir `graceEnded` dans lib/plan.ts, qui garde son accès ouvert jusque-là).
      const echeanceBase = subscriptionEndsAt ?? (grandfathered ? trialEndsAt : null)
      if (echeanceBase) {
        const finGrace = new Date(echeanceBase)
        finGrace.setDate(finGrace.getDate() + 30)
        return bandeau(`echeance-${echeanceBase}`, fermer => etat(
          'rouge',
          t('Votre abonnement est arrivé à échéance. Réglez-le d’ici le {date} pour continuer à utiliser WashBoard.', { date: formatDateFR(finGrace.toISOString(), loc) }),
          t('Voir les offres'), fermer,
        ))
      }
      return bandeau('expire', fermer => etat(
        'rouge',
        t('Votre période d’essai a expiré. Activez votre abonnement pour continuer à utiliser WashBoard.'),
        t('Voir les offres'), fermer,
      ))
    }

    if (subscriptionStatus === 'trial' && trialEndsAt) {
      const daysLeft = Math.ceil((new Date(trialEndsAt).getTime() - now) / (1000 * 60 * 60 * 24))
      const isUrgent = daysLeft <= 7

      // Carte enregistrée, facturation différée
      if (isCardRegistered(abonnementStripe, subscriptionStatus)) {
        return bandeau(`carte-${daysLeft}`, fermer => etat(
          'vert',
          daysLeft > 1 ? t('✓ Carte enregistrée — facturation dans {n} jours', { n: daysLeft }) : t('✓ Carte enregistrée — facturation dans {n} jour', { n: daysLeft }),
          t('Gérer'), fermer,
        ))
      }

      if (daysLeft <= 0) {
        return bandeau('essai-expire', fermer => etat('rouge', t('Votre période d’essai a expiré.'), 'Activer mon abonnement', fermer))
      }

      return bandeau(`essai-${daysLeft}`, fermer => etat(
        isUrgent ? 'ambre' : 'accent',
        daysLeft > 1 ? t('Essai gratuit — {n} jours restants', { n: daysLeft }) : t('Essai gratuit — {n} jour restant', { n: daysLeft }),
        t('Voir l’abonnement'), fermer,
      ))
    }

    return null
  })()

  const dispo = contenu !== null
  useEffect(() => { onDisponibiliteChange(dispo) }, [dispo, onDisponibiliteChange])

  return actif ? contenu : null
}

const RELECTURE_CADRE_MS = 15 * 60_000

export function DashboardShell({ washerName, children, trialEndsAt, subscriptionStatus, plan, grandfathered, abonnementStripe, cancelsAt, createdAt, slug, subscriptionEndsAt, brandColor, accesSupport = false }: Props) {
  const t = useT()
  const router = useRouter()
  const pathname = usePathname() ?? ''
  const [visite, setVisite] = useState<SignalDeVisite | null>(null)
  // Le cadre reste en place d'un écran à l'autre : c'est à lui d'ouvrir le nouvel écran en haut. Sur ordinateur, c'est
  // `<main>` qui défile ; sur téléphone, la fenêtre — sauf bouton Précédent (le navigateur rend la position) ou ancre.
  const zoneContenu = useRef<HTMLElement>(null)
  const ecranAffiche = useRef(pathname)
  const retourArriere = useRef(false)
  useEffect(() => {
    const surRetour = () => { retourArriere.current = true }
    window.addEventListener('popstate', surRetour)
    return () => window.removeEventListener('popstate', surRetour)
  }, [])
  useLayoutEffect(() => {
    if (ecranAffiche.current === pathname) return
    ecranAffiche.current = pathname
    if (zoneContenu.current) zoneContenu.current.scrollTop = 0
    if (!retourArriere.current && !window.location.hash) window.scrollTo({ top: 0, behavior: 'instant' })
    retourArriere.current = false
  }, [pathname])
  // Le cadre n'est pas recalculé quand on change d'écran : au bout d'un quart d'heure, l'offre et les bandeaux sont relus.
  const cadreLuLe = useRef(0)
  useEffect(() => {
    const maintenant = Date.now()
    if (cadreLuLe.current && maintenant - cadreLuLe.current > RELECTURE_CADRE_MS) router.refresh()
    else if (cadreLuLe.current) return
    cadreLuLe.current = maintenant
  }, [pathname, router])
  const ficheListe = useMemo(
    () => (washerName && plan ? { nom: washerName, slug, brandColor, plan, grandfathered } : null),
    [washerName, slug, brandColor, plan, grandfathered],
  )
  // Reconstitué ici plutôt que calculé dans chacune des douze pages : une
  // règle recopiée douze fois est une règle qui finit par diverger.
  const proOffertJusquAu = useProOffert()
  const fiche = {
    plan, grandfathered, slug,
    pro_offert_jusqu_au: proOffertJusquAu,
    created_at: createdAt,
    subscription_status: subscriptionStatus,
    trial_ends_at: trialEndsAt,
    subscription_ends_at: subscriptionEndsAt,
  }
  const offreEffective = planEffectif(fiche)
  const equipeIA = iaOuverte(slug) && hasFeature(fiche, 'assistants_ia')

  const complet = accesComplet(fiche)
  const offreCourante = useMemo(
    () => ({ offre: offreEffective, peut: (f: Feature) => hasFeature(fiche, f) }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [offreEffective, plan, grandfathered, slug, createdAt, subscriptionStatus, trialEndsAt, subscriptionEndsAt, proOffertJusquAu],
  )
  const choisirFormule = doitChoisirFormule(fiche)
  // Design mobile (téléphone, installé ou dans le navigateur) : décide du châssis.
  // Installation réelle : décide seulement de la couleur de la barre d'état (cookie plus bas).
  const isPwa = useDesignMobile()
  const installee = usePwaStandalone()
  // Châssis (2026-11-02) : rail sur tout ce qui n'est pas un téléphone (voir grandEcran.ts),
  // barre du bas sur téléphone. Au rendu serveur, ni l'un ni l'autre : bandeaux et contenu seuls.
  const ecranRail = useEcranRail()
  const showBarreBas = isPwa && !ecranRail
  const showRailBureau = ecranRail
  // La classe `wb-pwa` est posée sur <html> avant React ; si React réécrit `className`
  // (changement de thème, rafraîchissement du layout), elle disparaît et des règles CSS de la
  // refonte cessent de s'appliquer. On la remet dès qu'elle manque.
  //
  // `wb-barre-bas` / `wb-bureau` disent aux règles CSS laquelle des deux navs v2 est à l'écran
  // (papier de fond, voir globals.css). Ce repère était auparavant lu directement dans le DOM
  // (`body:has(.wb-barre-bas-verre)`) : Turbopack, qui construit les déploiements, abandonne
  // TOUT le fichier CSS à partir du premier `:has()` rencontré — la refonte partait donc en
  // production sans ses couleurs.
  useEffect(() => {
    const html = document.documentElement
    html.classList.toggle('wb-barre-bas', showBarreBas)
    html.classList.toggle('wb-bureau', showRailBureau)
    if (!isPwa) return
    const remettre = () => { if (!html.classList.contains('wb-pwa')) html.classList.add('wb-pwa') }
    remettre()
    const obs = new MutationObserver(remettre)
    obs.observe(html, { attributes: true, attributeFilter: ['class'] })
    return () => {
      obs.disconnect()
      // Dans le navigateur d'un téléphone, la classe ne vaut que pour l'espace laveur : en
      // quittant (déconnexion vers la landing), le site public retrouve son apparence.
      if (!installee) html.classList.remove('wb-pwa')
    }
  }, [isPwa, showBarreBas, showRailBureau, installee])
  // Décoratif (voir useSupportUnreadBadge) : relu au plus une fois par minute, partagé avec l'écran
  // « Plus » (via SupportBadgesContext).
  const unreadSupportCount = useSupportUnreadBadge(slug)
  // Gardé 10 minutes d'un écran à l'autre (voir memoirePastilles).
  const { estEquipe: estEquipeSupport, reponse: reponseEquipe } = useEstEquipeSupport(slug)
  // Pendant équipe : nombre de messages de laveurs non lus par l'équipe. N'appelle le
  // serveur que pour un compte confirmé de l'équipe (voir useSupportUnreadTeamBadge).
  const unreadTeamCount = useSupportUnreadTeamBadge(estEquipeSupport, slug)
  const devisATraiter = useDemandesDevisATraiter(slug)
  usePastilleIcone(accesSupport ? null : slug, (devisATraiter ?? 0) + (unreadSupportCount ?? 0))
  const supportBadges = useMemo(
    () => ({ estEquipeSupport, unreadSupportCount, unreadTeamCount, reponseEquipe, devisATraiter }),
    [estEquipeSupport, unreadSupportCount, unreadTeamCount, reponseEquipe, devisATraiter],
  )

  // Socle mobile (refonte 2026, passe 0) : pose sur <body> la classe qui
  // neutralise le rebond de défilement (voir globals.css,
  // `body.wb-dashboard-active`), tant que ce composant est monté. Limité au
  // dashboard : le reste du site (landing, blog, /book/[slug]) doit garder
  // le tirer-pour-rafraîchir natif.
  useEffect(() => {
    document.body.classList.add('wb-dashboard-active')
    // L'agenda se lit en avance, le temps que l'écran se pose : au premier toucher sur « Agenda », il est déjà là.
    const minuteur = setTimeout(() => { if (agendaRapideOuvert(slug)) prechargerAgenda() }, 800)
    return () => { clearTimeout(minuteur); document.body.classList.remove('wb-dashboard-active') }
  }, [slug])

  // PWA en bêta : la barre d'état du téléphone prend le papier de la refonte, pour que le
  // beige (ou le gris foncé) monte jusqu'en haut de l'écran (demande d'Alexandre, 2026-09-25).
  //
  // La couleur elle-même est écrite par le SERVEUR dans le HTML de la page (voir
  // `generateViewport`, layout.tsx) : iOS ne lit `theme-color` qu'à ce moment-là, une balise
  // posée ensuite par JavaScript n'était prise en compte qu'au changement d'onglet suivant.
  // Comme le serveur ne peut pas savoir qu'on tourne dans l'application installée, c'est ce
  // cookie qui le lui dit — il prend donc effet au lancement SUIVANT.
  //
  // Le cookie est RETIRÉ hors de l'application installée : sur Android, le navigateur et
  // l'application partagent leurs cookies, et le site doit garder ses couleurs à lui.
  useEffect(() => {
    if (!installee) {
      document.cookie = 'wb_pwa_beta=; path=/; max-age=0; samesite=lax'
      return
    }
    document.cookie = `wb_pwa_beta=1; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`
    // Rien à changer dans la page en cours : Next réécrit ses propres balises `theme-color`
    // (essayé, ça ne tient pas), et de toute façon iOS ne relit la couleur qu'au lancement.
    // Changer de thème en séance se voit donc au lancement suivant, lui aussi.
  }, [installee])

  // Contenu de page, identique quel que soit le châssis — isolé une seule fois pour ne pas
  // dupliquer les deux Providers entre la branche téléphone et la branche bureau.
  const pageContent = (
    <>
      <SuiviPwa />
      <SuiviConnexion />
      <SupportBadgesContext.Provider value={supportBadges}>
        <OffreContext.Provider value={offreCourante}>
          <VisiteContext.Provider value={setVisite}>
            <FicheListeContext.Provider value={ficheListe}>{children}</FicheListeContext.Provider>
          </VisiteContext.Provider>
        </OffreContext.Provider>
      </SupportBadgesContext.Provider>
    </>
  )

  // Un seul bandeau visible à la fois, par ordre de priorité (Alexandre, 2026-10-05 : « je veux
  // qu'elle apparaisse qu'une seule fois ») — avant cette passe, jusqu'à trois des quatre
  // pouvaient s'empiler (fin d'essai + annonce PWA + nouvelles offres), trois lignes bleues
  // en haut du châssis bureau. Chaque bandeau garde EXACTEMENT sa logique d'avant (sa propre
  // clé `localStorage`, ses propres conditions d'affichage) : ce qui change, c'est qu'il
  // signale sa disponibilité ici plutôt que de s'afficher directement dès qu'il le peut, et
  // `estBandeauActif` ci-dessous ne laisse passer que le premier disponible dans cet ordre.
  // Priorité : l'essai/la facturation (ça touche à l'argent) d'abord, puis les annonces
  // produit, dans l'ordre où elles apparaissaient déjà.
  const ORDRE_BANDEAUX = ['trial', 'notifPwa', 'offres2026', 'rappelsRdv', 'appBeta'] as const
  const [dispoBandeaux, setDispoBandeaux] = useState<Record<(typeof ORDRE_BANDEAUX)[number], boolean>>({
    trial: false, notifPwa: false, offres2026: false, rappelsRdv: false, appBeta: false,
  })
  // Identité stable (deps vides) : sans ça, chaque bandeau recevrait une fonction différente à
  // chaque rendu de DashboardShell et redéclencherait son effet de signalement en boucle.
  const rapporterTrial = useCallback((d: boolean) => setDispoBandeaux(s => (s.trial === d ? s : { ...s, trial: d })), [])
  const rapporterNotifPwa = useCallback((d: boolean) => setDispoBandeaux(s => (s.notifPwa === d ? s : { ...s, notifPwa: d })), [])
  const rapporterOffres2026 = useCallback((d: boolean) => setDispoBandeaux(s => (s.offres2026 === d ? s : { ...s, offres2026: d })), [])
  const rapporterRappelsRdv = useCallback((d: boolean) => setDispoBandeaux(s => (s.rappelsRdv === d ? s : { ...s, rappelsRdv: d })), [])
  const rapporterAppBeta = useCallback((d: boolean) => setDispoBandeaux(s => (s.appBeta === d ? s : { ...s, appBeta: d })), [])
  const estBandeauActif = (cle: (typeof ORDRE_BANDEAUX)[number]): boolean => {
    const rang = ORDRE_BANDEAUX.indexOf(cle)
    return dispoBandeaux[cle] && ORDRE_BANDEAUX.slice(0, rang).every(c => !dispoBandeaux[c])
  }

  // `bureau` choisit la forme de chaque bandeau : la ligne discrète (BandeauBureauV2) avec le
  // rail, la carte (BandeauV2) sinon.
  const bandeaux = (
    <>
      {estEspaceTest(slug) && <BandeauEspaceTest bureau={showRailBureau} />}
      <AvancementLaveursBanner bureau={showRailBureau} actif={offreEffective === 'business'} />
      <TrialBanner
        trialEndsAt={trialEndsAt} subscriptionStatus={subscriptionStatus} abonnementStripe={abonnementStripe}
        cancelsAt={cancelsAt} choisirFormule={choisirFormule} grandfathered={grandfathered} subscriptionEndsAt={subscriptionEndsAt}
        bureau={showRailBureau} actif={estBandeauActif('trial')} onDisponibiliteChange={rapporterTrial}
      />
      <NotificationsPwaBanner bureau={showRailBureau} actif={estBandeauActif('notifPwa')} onDisponibiliteChange={rapporterNotifPwa} createdAt={createdAt} />
      <AnnonceFermable
        cle={CLE_FERMEE_OFFRES_2026} etiquette={t('Nouveau')} lien="/dashboard/abonnement" libelleLien={t('Voir les offres')}
        texte={t('WashBoard passe à 4 offres — Découverte, Starter, Pro, Business.')}
        bureau={showRailBureau} actif={estBandeauActif('offres2026')} onDisponibiliteChange={rapporterOffres2026}
      />
      <AnnonceFermable
        cle={CLE_FERMEE_RAPPELS_RDV} etiquette={t('Nouveau')} lien="/dashboard/clients/messages" libelleLien={t('Régler les rappels')}
        texte={t('Nouveau : vos clients reçoivent un rappel de rendez-vous par email, activé par défaut 24 h et 3 h avant. Vous pouvez le régler ou le désactiver.')}
        bureau={showRailBureau} actif={estBandeauActif('rappelsRdv')} onDisponibiliteChange={rapporterRappelsRdv}
      />
      <AppBetaBanner bureau={showRailBureau} actif={estBandeauActif('appBeta')} onDisponibiliteChange={rapporterAppBeta} />
    </>
  )

  return (
    // Tout le fond de l'écran est le papier de la refonte (`--v2-color-fond`), pas seulement le
    // rectangle que dessine chaque écran v2 — sinon les bords et le bas de la page restent
    // gris-bleu autour d'un rectangle beige (signalé par Alexandre, 2026-09-25, pour la barre du
    // bas ; même raisonnement pour le rail).
    <div
      className="min-h-screen overflow-x-hidden wb-dashboard-shell bg-[color:var(--v2-color-fond)]"
    >
      {showBarreBas && <BarreBasV2 devisATraiter={devisATraiter} />}
      <ConfirmationEnvoiV2 />
      <GesteRefuseV2 />
      {showBarreBas && <RetourGesteV2 />}

      {showRailBureau ? (
        // Châssis bureau (passe « bureau », 2026-10-05) : le rail remplace l'en-tête ET le
        // menu latéral — plus de hamburger, plus d'ancien en-tête. Rangée plutôt que colonne
        // empilée : le rail doit occuper toute la hauteur disponible à côté du contenu, pas
        // être poussé par lui (voir RailBureauV2.tsx pour ce qu'il porte).
        //
        // `h-screen` ici, PAS `min-h-screen` : un `min-height` ne fait que poser un plancher,
        // il n'empêche pas la ligne de grandir au-delà si son contenu le demande. Avec
        // `min-h-screen` (bug trouvé en capturant cette passe), le panneau de fiche de
        // Clients (600px) + les bandeaux poussaient la colonne de droite, donc CETTE ligne,
        // au-delà de la hauteur de l'écran — ce qui repoussait « Documents » et le pied du
        // rail hors du cadre visible, qui lui s'étire pour suivre (`align-items: stretch`,
        // par défaut). `h-screen` fixe la hauteur une fois pour toutes ; c'est `min-h-0` sur
        // la colonne de droite et sur `<main>` (overflow-y-auto) qui fait le reste : eux
        // défilent, le rail jamais.
        <div className="flex h-screen overflow-hidden">
          <RailBureauV2
            washerName={washerName}
            isPwa={isPwa}
            offreLabel={complet ? t('Accès complet') : PLAN_LABELS[offreEffective]}
            offreCouleur={complet ? null : PLAN_COULEURS[offreEffective]}
            nonLus={unreadSupportCount}
            devis={devisEnLigneOuvert(slug) && hasFeature(fiche, 'facturation')}
            devisATraiter={devisATraiter}
            equipe={equipeIA}
          />
          {/* `min-w-0`/`min-h-0` : sans eux, un enfant flex refuse de rétrécir sous la taille
              de son contenu (ex. une ligne de tableau large, ou le panneau de fiche) et
              pousserait le rail hors de l'écran au lieu de laisser `<main>` défiler seul. */}
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            {bandeaux}
            {/* Plus de `max-w-3xl mx-auto` : c'est tout le but de cette passe — donner au
                contenu la largeur restante, en particulier au panneau de fiche de Clients
                (ClientsViewV2.tsx, qui perd ici son propre plafond interne pour en profiter
                réellement — voir son en-tête). */}
            <main ref={zoneContenu} id="main-content" className="relative min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-[34px] pt-[26px] pb-10">
              {pageContent}
            </main>
          </div>
        </div>
      ) : (
        <>
          {/* Téléphone, et rendu serveur tant que l'écran n'est pas connu : bandeaux puis contenu. */}
          {bandeaux}

          <main
            id="main-content"
            className="max-w-3xl mx-auto px-3 sm:px-4 pt-6 pb-24 sm:pb-6 overflow-x-hidden"
            // La barre du bas flotte par-dessus le contenu (position: fixed) :
            // sans réserve explicite, elle couvrirait les dernières lignes d'une
            // longue page. `pb-24`/`sm:pb-6` ci-dessus ne suffisent pas :
            // la barre est plus haute (66px + 14px d'écart + encoche)
            // — d'où ce style qui prend le pas sur les deux classes Tailwind quand
            // elle est affichée (PWA sur téléphone uniquement : sur ordinateur, voir
            // la branche `showRailBureau` ci-dessus, qui n'a plus cette barre).
            style={showBarreBas ? { paddingBottom: 'calc(66px + 14px + 8px + env(safe-area-inset-bottom, 0px))' } : undefined}
          >
            {pageContent}
          </main>
        </>
      )}

      {/* Tuto de la NOUVELLE version seulement : téléphone (barre du bas) et ordinateur (colonne
          de gauche, tuto refait le 2026-10-12 — mêmes arrêts que le téléphone, disposition
          adaptée). L'ancien site n'en a plus : son tuto visait des chemins qui n'existent plus. */}
      {(isPwa || showRailBureau) && (
        <VisiteGuidee aFaire={visite?.aFaire} avancement={visite?.avancement} bureau={showRailBureau} />
      )}
      {(isPwa || showRailBureau) && slug && devisEnLigneOuvert(slug) && hasFeature(fiche, 'facturation') && <NouveauDevisV2 slug={slug} avant={equipeIA ? CLE_ANNONCE_EQUIPE : undefined} masquer={visite ? !!visite.aFaire?.[showRailBureau ? 'ordinateur' : 'mobile'] : pathname === '/dashboard'} />}
      {(isPwa || showRailBureau) && slug && equipeIA && <NouvelleEquipeV2 slug={slug} masquer={visite ? !!visite.aFaire?.[showRailBureau ? 'ordinateur' : 'mobile'] : pathname === '/dashboard'} />}
      {(isPwa || showRailBureau) && <WashE slug={slug ?? null} bureau={showRailBureau} offre={complet ? t('Accès complet') : PLAN_LABELS[offreEffective]} masquer={visite ? !!visite.aFaire?.[showRailBureau ? 'ordinateur' : 'mobile'] : pathname === '/dashboard'} />}

    </div>
  )
}
