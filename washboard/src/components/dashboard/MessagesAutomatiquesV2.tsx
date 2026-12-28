'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { ReglageAvisV2, ReglageRappelV2, ReglageRelanceV2, VoletExpediteur } from '@/components/dashboard/ReglageAutomatismeV2'
import { Interrupteur } from '@/components/dashboard/PrestationsUiV2'
import { ChampExpediteurSms } from '@/components/dashboard/FeuillesReglagesV2'
import { Feuille } from '@/components/dashboard/FeuilleV2'
import { useGrandEcran } from '@/hooks/useGrandEcran'
import { enregistrerReglages } from '@/lib/enregistrerReglages'
import { enregistrerProfil } from '@/lib/profilApi'
import {
  avisActif, blocageAvis, relanceActive, nombreActifs, libelleCanal, DELAI_RELANCE_DEFAUT_JOURS,
  messagesPartis, messagesProgrammes, messageRelanceSuggere,
  type LigneMessage, type RdvMessage, type ReglagesMessages,
} from '@/lib/messagesAutomatiques'
import { cleClient } from '@/lib/clientProfile'
import FeuilleMessageProgrammeV2, { type ResultatMessage } from '@/components/dashboard/FeuilleMessageProgrammeV2'
import { requiredPlanLabel } from '@/lib/plan'
import { normaliserHeures, rappelsActifs } from '@/lib/rappelsRdv'
import { useT } from '@/components/i18n/I18nProvider'
import { police, corps, corpsFort, nom, titre } from '@/components/dashboard/typographieV2'
import { lienReservationPublic } from '@/lib/slug'

// « Messages automatiques » — refonte 2026, planche `project/ARelancer.dc.html`.
// L'ancien formulaire `ParametresFormV1` règle aussi ces deux automatismes
// (cartes « Avis Google » et « Relances clients »), sur `/dashboard/parametres/tout`.
//
// Le principe de la planche : on règle le délai UNE fois, ensuite ça part tout
// seul — l'écran montre ce qui est programmé et ce qui est parti, il ne demande
// rien à valider.
//
// CE QUE LES DONNÉES PERMETTENT (le détail et ses limites : lib/messagesAutomatiques.ts) :
//  · les deux interrupteurs et leur résumé : réels (`review_*`, `followup_*`) ;
//  · « Programmé » : calculé avec la règle exacte des deux crons ;
//  · « Parti » : les envois de la semaine, dont une partie DÉDUITE (aucun accusé
//    d'envoi n'est enregistré pour l'email ni pour la relance) — l'écran le dit ;
//  · résultats : « a réservé depuis » pour une relance, oui ; « 5 étoiles reçues »
//    et « pas de réponse », non — la base ne les connaît pas.
//
// COUPÉ, faute de donnée : le lien « passer » (aucun moyen d'annuler l'envoi d'un
// message précis), le canal WhatsApp.
//
// « Ne plus contacter » A une trace depuis le 2026-09-28 (table `clients`, proposition de
// Yanis) — mais son fichier vit dans « Clients », pas ici : c'est là qu'on choisit un client
// précis, cet écran-ci règle les DEUX automatismes pour tout le monde. Conséquence non
// corrigée : un client opposé dont un rendez-vous vient d'être clos peut apparaître ici, dans
// « Parti », comme si sa relance avait été envoyée — `followup_sent_at` ne distingue pas les
// deux cas (voir `api/cron/send-followups`). Aucun message n'est réellement envoyé, seul ce
// libellé serait trompeur.
//
// PASSE BUREAU (2026-10-06) : ce composant sert aussi le grand écran — même contenu, même logique, deux
// adaptations de présentation pilotées par `useGrandEcran()` (le seuil de la fiche Clients,
// 880px) : le conteneur perd son plafond et ses marges négatives pensés pour le `<main>`
// mobile (le `<main>` du rail bureau, lui, n'a pas le padding qu'il fallait annuler — même
// raisonnement que ClientsViewV2.tsx) ; « Programmé » et « Parti » passent côte à côte plutôt
// qu'empilés (maquette, écrans 31/32), la place existant pour les deux à la fois. Le reste —
// les deux interrupteurs, les listes, les feuilles de réglage — ne change pas : `Feuille`
// (FeuilleV2.tsx) se présente déjà en boîte de dialogue centrée au-delà de 640px, sans rien à
// faire ici.

const NB_LIGNES = 5

function initiales(texte: string): string {
  const mots = texte.trim().split(/\s+/).filter(Boolean)
  if (mots.length === 0) return '?'
  if (mots.length === 1) return mots[0].slice(0, 2).toUpperCase()
  return (mots[0][0] + mots[mots.length - 1][0]).toUpperCase()
}

export type MessagesAutomatiquesProps = {
  reglages: ReglagesMessages
  smsAutorise: boolean
  /** Le plan autorise l'ACTIVATION de la demande d'avis (Pro) — la route refuse sinon. */
  avisAutorise: boolean
  libellePlanAvis: string
  /** Le plan autorise l'ACTIVATION des relances (Pro) — la route refuse sinon. */
  relanceAutorisee: boolean
  libellePlanRelance: string
  nomLaveur: string
  /** Nom d'expéditeur des SMS (vide = le nom commun de WashBoard). */
  expediteurSms: string
  expediteurStatut: string | null
  /** Téléphone du laveur : destinataire du SMS test. */
  telephone: string
  slug: string
  rdvs: RdvMessage[]
  /** Clés (`cleClient`) des clients marqués « ne plus contacter » : les crons ne leur envoient
   *  rien, ils ne doivent donc pas apparaître dans « Programmé » ni dans l'aperçu. */
  clesSansContact?: string[]
  /** La lecture des rendez-vous a échoué ou s'est arrêtée en route. */
  lectureIncomplete: boolean
}

type FeuilleOuverte = { quoi: 'avis' | 'relance' | 'rappel'; activer: boolean } | { quoi: 'expediteur'; activer?: false } | null

function LigneAutomatisme({
  libelle, resume, avertissement, actif, enCours, onBasculer, onOuvrir, href, verrouille,
}: {
  libelle: string
  resume: string
  /** Pourquoi rien ne part alors que c'est allumé — remplace le résumé, en ambre. */
  avertissement?: string | null
  actif: boolean
  enCours: boolean
  onBasculer: () => void
  onOuvrir?: () => void
  href?: string
  verrouille?: boolean
}) {
  const t = useT()
  const texte = (
    <span className="flex min-w-0 flex-col gap-0.5">
      <span className={`text-[15.5px] ${corpsFort}`}>{libelle}</span>
      <span
        className={`text-[12.5px] ${corps} ${avertissement ? '' : 'text-[color:var(--v2-color-gris)]'}`}
        style={avertissement ? { color: 'var(--v2-color-ambre)' } : undefined}
      >
        {avertissement ?? resume}
      </span>
    </span>
  )
  const zone = 'flex min-h-[60px] min-w-0 flex-1 items-center py-2 text-left'
  return (
    <div className="flex items-center gap-1">
      {href ? (
        <Link href={href} className={zone}>{texte}</Link>
      ) : (
        <button type="button" onClick={onOuvrir} className={zone}>{texte}</button>
      )}
      <Interrupteur actif={actif} enCours={enCours} libelle={libelle} onClick={onBasculer} verrouille={verrouille} />
      {href ? (
        <Link href={href} aria-label={t('Réglages : {nom}', { nom: libelle })} className="flex h-11 w-8 shrink-0 items-center justify-center text-[color:var(--v2-color-encre-pale)]">
          <ChevronRight size={17} strokeWidth={2} />
        </Link>
      ) : (
        <button type="button" onClick={onOuvrir} aria-label={t('Réglages : {nom}', { nom: libelle })} className="flex h-11 w-8 shrink-0 items-center justify-center text-[color:var(--v2-color-encre-pale)]">
          <ChevronRight size={17} strokeWidth={2} />
        </button>
      )}
    </div>
  )
}

function Section({
  titre: intitule, nombre, children,
}: { titre: string; nombre: number; children: React.ReactNode }) {
  return (
    <section className="mt-[22px]">
      <div className="flex items-baseline justify-between px-0.5 pb-2">
        <h2 className={`text-[13px] ${corpsFort} text-[color:var(--v2-color-gris)]`}>{intitule}</h2>
        <span className={`text-[12.5px] ${corps} text-[color:var(--v2-color-gris)] tabular-nums`}>{nombre}</span>
      </div>
      {children}
    </section>
  )
}

function Carte({ children, liste }: { children: React.ReactNode; liste?: boolean }) {
  const Corps = liste ? 'ul' : 'div'
  return (
    <div className="overflow-hidden rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)]">
      <Corps className="divide-y divide-[color:var(--v2-filet)] px-4">{children}</Corps>
    </div>
  )
}

function Point({ type }: { type: LigneMessage['type'] }) {
  return (
    <span
      aria-hidden
      className="h-[7px] w-[7px] shrink-0 rounded-full"
      style={{ backgroundColor: type === 'avis' ? 'var(--v2-color-ambre)' : 'var(--v2-color-accent)' }}
    />
  )
}

function LigneMessageV2({ ligne, avecType, onOuvrir }: { ligne: LigneMessage; avecType: boolean; onOuvrir?: (l: LigneMessage) => void }) {
  const t = useT()
  const couleur =
    ligne.ton === 'ok' ? 'var(--v2-color-vert)' : ligne.ton === 'neutre' ? 'var(--v2-color-encre)' : 'var(--v2-color-gris)'
  const contenu = (
    <>
      <span
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[color:var(--v2-filet)] text-[13px] ${corpsFort} text-[color:var(--v2-color-gris)]`}
        aria-hidden
      >
        {initiales(ligne.nom)}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
        <span className={`truncate text-[15px] ${nom}`}>{ligne.nom}</span>
        <span className={`flex items-start gap-2 text-[12.5px] leading-[1.35] ${corps} text-[color:var(--v2-color-gris)]`}>
          <span className="mt-[5px] flex"><Point type={ligne.type} /></span>
          <span className="min-w-0">
            {avecType && <><span className={corpsFort}>{ligne.type === 'avis' ? t('Avis') : t('Relance')}</span>{' · '}</>}
            {ligne.detail}
          </span>
        </span>
      </span>
      <span className={`max-w-[36%] shrink-0 text-right leading-[1.3] text-[12.5px] ${corpsFort}`} style={{ color: couleur }}>
        {ligne.droite}
      </span>
      {onOuvrir && <ChevronRight size={16} className="shrink-0 text-[color:var(--v2-color-gris)]" aria-hidden />}
    </>
  )
  // Cliquable dans « Programmé » seulement : un message parti ne se décale plus.
  if (onOuvrir && ligne.rdvId) {
    return (
      <li className="list-none">
        <button type="button" onClick={() => onOuvrir(ligne)} className="flex w-full items-center gap-3 py-[11px] text-left">
          {contenu}
        </button>
      </li>
    )
  }
  return <li className="flex items-center gap-3 py-[11px]">{contenu}</li>
}

function ListeMessages({
  lignes, avecType, vide, onOuvrir,
}: { lignes: LigneMessage[]; avecType: boolean; vide: string; onOuvrir?: (l: LigneMessage) => void }) {
  const t = useT()
  const [toutes, setToutes] = useState(false)
  if (lignes.length === 0) {
    return (
      <div className="rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)] px-4 py-4">
        <p className={`text-[13.5px] ${corps} text-[color:var(--v2-color-gris)] leading-[1.55]`}>{vide}</p>
      </div>
    )
  }
  const visibles = toutes ? lignes : lignes.slice(0, NB_LIGNES)
  const reste = lignes.length - NB_LIGNES
  return (
    <Carte liste>
      {visibles.map(l => <LigneMessageV2 key={l.cle} ligne={l} avecType={avecType} onOuvrir={onOuvrir} />)}
      {reste > 0 && (
        <li className="list-none">
          <button
            type="button"
            onClick={() => setToutes(v => !v)}
            aria-expanded={toutes}
            className={`flex min-h-11 w-full items-center justify-center text-[13.5px] ${corpsFort} text-[color:var(--v2-color-accent)]`}
          >
            {toutes ? t('Réduire') : t('Voir les {n} autres', { n: reste })}
          </button>
        </li>
      )}
    </Carte>
  )
}

export default function MessagesAutomatiquesV2({
  reglages: reglagesServeur, smsAutorise, avisAutorise, libellePlanAvis, relanceAutorisee, libellePlanRelance, nomLaveur, expediteurSms, expediteurStatut, telephone, slug, rdvs: rdvsServeur, clesSansContact, lectureIncomplete,
}: MessagesAutomatiquesProps) {
  const t = useT()
  const router = useRouter()
  const grandEcran = useGrandEcran()
  // Réglages locaux : mis à jour dès qu'une écriture réussit, sans attendre le
  // rechargement de la page — les listes se recalculent aussitôt.
  const [reglages, setReglages] = useState(reglagesServeur)
  // Rendez-vous locaux : un message décalé ou annulé change de place aussitôt.
  const [rdvs, setRdvs] = useState(rdvsServeur)
  const [messageOuvert, setMessageOuvert] = useState<LigneMessage | null>(null)

  async function agirSurMessage(ligne: LigneMessage, action: 'decaler' | 'annuler', jours?: number): Promise<ResultatMessage> {
    try {
      const res = await fetch(`/api/bookings/${ligne.rdvId}/message`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: ligne.type, action, jours }),
      })
      const json = await res.json().catch(() => ({})) as { error?: string; champs?: Record<string, string | null> }
      if (!res.ok) return { ok: false, erreur: json.error ?? t('L’enregistrement a échoué. Réessayez.') }
      const champs = json.champs ?? {}
      setRdvs(prev => prev.map(b => (b.id === ligne.rdvId ? { ...b, ...champs } : b)))
      router.refresh()
      return { ok: true, champs }
    } catch {
      return { ok: false, erreur: t('Enregistrement impossible. Vérifiez votre connexion et réessayez.') }
    }
  }
  const [feuille, setFeuille] = useState<FeuilleOuverte>(null)
  const [enCours, setEnCours] = useState<'avis' | 'relance' | 'rappel' | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const [expediteur, setExpediteur] = useState(expediteurSms)
  const [statutExpediteur, setStatutExpediteur] = useState(expediteurStatut)
  // Lu une seule fois : tout l'écran calcule sur le même « maintenant ».
  const [maintenant] = useState(() => Date.now())
  const ctx = useMemo(() => ({ smsAutorise }), [smsAutorise])

  const avisMarche = avisActif(reglages, ctx)
  const relanceMarche = relanceActive(reglages)
  const blocage = reglages.review_enabled ? blocageAvis(reglages, ctx) : null
  const rappelMarche = rappelsActifs(reglages.rappel_rdv_actif)
  const actifs = nombreActifs(reglages, ctx) + (rappelMarche ? 1 : 0)

  // Ce qui PEUT encore partir : les clients « ne plus contacter » en sont retirés, comme dans
  // les crons. « Parti » garde tout l'historique : un message déjà envoyé l'a bien été.
  const rdvsContactables = useMemo(() => {
    const refuses = new Set(clesSansContact ?? [])
    return refuses.size === 0 ? rdvs : rdvs.filter(b => !refuses.has(cleClient(b.client_email, b.client_phone)))
  }, [rdvs, clesSansContact])
  const programmes = useMemo(() => messagesProgrammes(reglages, ctx, rdvsContactables, maintenant), [reglages, ctx, rdvsContactables, maintenant])
  const partis = useMemo(() => messagesPartis(reglages, ctx, rdvs, maintenant), [reglages, ctx, rdvs, maintenant])

  async function ecrire(champs: Partial<ReglagesMessages>): Promise<string | null> {
    const r = await enregistrerReglages(champs)
    if (!r.ok) return r.message
    setReglages(prev => ({ ...prev, ...champs }))
    router.refresh()
    return null
  }

  async function enregistrerExpediteur(valeur: string): Promise<string | null> {
    const r = await enregistrerProfil({ sms_sender: valeur })
    if (!r.ok) return r.message
    if (valeur !== expediteur) setStatutExpediteur(!valeur ? 'aucun' : 'en_attente')
    setExpediteur(valeur)
    router.refresh()
    return null
  }

  const voletExpediteur = (parEmail = false) => smsAutorise && (
    <VoletExpediteur nom={expediteur} statut={statutExpediteur} parEmail={parEmail}>
      <ChampExpediteurSms
        expediteur={expediteur}
        statut={statutExpediteur}
        nomEntreprise={nomLaveur}
        telephone={telephone}
        onEnregistrer={enregistrerExpediteur}
      />
    </VoletExpediteur>
  )

  async function enregistrerDepuisFeuille(champs: Partial<ReglagesMessages>): Promise<string | null> {
    const message = await ecrire(champs)
    if (!message) { setErreur(null); setFeuille(null) }
    return message
  }

  // Interrupteur. Éteindre, ou allumer ce qui est prêt : une écriture, avec
  // retour à l'état d'origine si elle échoue (l'affichage suit la base, pas le
  // doigt). Allumer ce qui ne pourrait PAS partir (pas de lien d'avis, pas de
  // message de relance, SMS hors plan) : on ouvre le réglage à la place —
  // jamais un interrupteur allumé qui n'envoie rien.
  async function basculer(quoi: 'avis' | 'relance') {
    setErreur(null)
    const allume = quoi === 'avis' ? avisMarche : relanceMarche
    const champ = quoi === 'avis' ? 'review_enabled' : 'followup_enabled'

    if (!allume) {
      const pret = quoi === 'avis'
        ? blocageAvis(reglages, ctx) === null
        : !!reglages.followup_message?.trim()
      if (!pret) { setFeuille({ quoi, activer: true }); return }
    }

    const avant = reglages
    setReglages({ ...reglages, [champ]: !allume })
    setEnCours(quoi)
    const message = await ecrire({ [champ]: !allume })
    setEnCours(null)
    if (message) {
      setReglages(avant)
      setErreur(message)
    }
  }

  // Le rappel de rendez-vous : un email, pas de plan à vérifier, donc l'interrupteur écrit toujours.
  async function basculerRappel() {
    setErreur(null)
    const avant = reglages
    setReglages({ ...reglages, rappel_rdv_actif: !rappelMarche })
    setEnCours('rappel')
    const message = await ecrire({ rappel_rdv_actif: !rappelMarche })
    setEnCours(null)
    if (message) {
      setReglages(avant)
      setErreur(message)
    }
  }

  const delaiAvis = (heures: number) => {
    const h = Math.max(0, Math.round(Number(heures) || 0))
    if (h === 0) return t('juste après chaque prestation')
    if (h % 24 === 0) return t(h / 24 > 1 ? '{n} jours après chaque prestation' : '{n} jour après chaque prestation', { n: h / 24 })
    return t('{n} h après chaque prestation', { n: h })
  }
  const delaiRelance = (jours: number) => {
    const j = Math.max(1, Math.round(Number(jours) || DELAI_RELANCE_DEFAUT_JOURS))
    if (j % 30 === 0) return t('{n} mois sans nouveau rendez-vous', { n: j / 30 })
    return t(j > 1 ? '{n} jours sans nouveau rendez-vous' : '{n} jour sans nouveau rendez-vous', { n: j })
  }

  const lienReservation = typeof window !== 'undefined' ? lienReservationPublic(slug, window.location.origin) : `/book/${slug}`
  const sousTitre = actifs === 0 ? t('Aucun actif · rien à valider') : t(actifs > 1 ? '{n} actifs · rien à valider' : '{n} actif · rien à valider', { n: actifs })

  const avertissementAvis = blocage === 'lien'
    ? t('Rien ne part : ajoutez votre lien d’avis Google')
    : blocage === 'sms' ? t('Rien ne part : le SMS est inclus dès l’offre {offre}', { offre: requiredPlanLabel('avis_sms') }) : null
  // Le nom sous lequel partent les SMS : sans nom approuvé, ils partent au nom
  // commun « WashBoard ». C'était caché dans un volet replié des feuilles
  // d'avis et de relance, et beaucoup de laveurs ne le voyaient jamais.
  const expediteurApprouve = !!expediteur && statutExpediteur === 'approuve'
  const avertissementExpediteur = !expediteur
    ? t('Vos SMS partent au nom « WashBoard » : choisissez le vôtre')
    : statutExpediteur === 'refuse' ? t('Ce nom n’a pas été accepté. Vos SMS partent avec WashBoard.') : null
  const resumeExpediteur = expediteurApprouve ? `${expediteur} · ${t('approuvé')}` : `${expediteur} · ${t('en attente')}`
  const avertissementRelance = reglages.followup_enabled && !reglages.followup_message?.trim()
    ? t('Rien ne part : écrivez le message à envoyer') : null

  return (
    <div
      className={`${grandEcran ? '' : 'max-w-3xl mx-auto -mx-3 sm:-mx-4 -mt-6 px-3 sm:px-4 pt-3'} pb-6 bg-[color:var(--v2-color-fond)] text-[color:var(--v2-color-encre)] ${police}`}
    >
      <div className="flex items-center gap-1 pb-3">
        <Link
          href="/dashboard/clients"
          aria-label={t('Retour à Clients')}
          className="-ml-2 flex h-11 w-11 shrink-0 items-center justify-center text-[color:var(--v2-color-encre)]"
        >
          <ChevronLeft size={22} strokeWidth={2} />
        </Link>
        <div className="min-w-0">
          <h1 className={`text-[21px] leading-none ${titre}`}>{t('Messages automatiques')}</h1>
          <p className={`mt-1.5 text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>{sousTitre}</p>
        </div>
      </div>

      <Carte>
        {avisAutorise || reglages.review_enabled ? (
          <LigneAutomatisme
            libelle={t('Demande d’avis Google')}
            resume={`${delaiAvis(reglages.review_delay_hours)} · ${t(libelleCanal(reglages.review_channel))}`}
            avertissement={avertissementAvis}
            actif={avisMarche}
            enCours={enCours === 'avis'}
            onBasculer={() => basculer('avis')}
            onOuvrir={() => setFeuille({ quoi: 'avis', activer: false })}
          />
        ) : (
          <LigneAutomatisme
            libelle={t('Demande d’avis Google')}
            resume={t('Réservé au plan {plan}', { plan: libellePlanAvis })}
            actif={false}
            enCours={false}
            verrouille
            onBasculer={() => {}}
            href="/dashboard/abonnement"
          />
        )}
        {relanceAutorisee || reglages.followup_enabled ? (
          <LigneAutomatisme
            libelle={t('Relance')}
            resume={`${delaiRelance(reglages.followup_delay_days)} · ${t(libelleCanal(reglages.review_channel))}`}
            avertissement={avertissementRelance}
            actif={relanceMarche}
            enCours={enCours === 'relance'}
            onBasculer={() => basculer('relance')}
            onOuvrir={() => setFeuille({ quoi: 'relance', activer: false })}
          />
        ) : (
          // Essentiel : la route refuse d'activer les relances. Le réglage
          // mène à l'abonnement plutôt qu'à un interrupteur qui échouerait.
          <LigneAutomatisme
            libelle={t('Relance')}
            resume={t('Réservé au plan {plan}', { plan: libellePlanRelance })}
            actif={false}
            enCours={false}
            verrouille
            onBasculer={() => {}}
            href="/dashboard/abonnement"
          />
        )}
        <LigneAutomatisme
          libelle={t('Rappel de rendez-vous')}
          resume={`${normaliserHeures(reglages.rappel_rdv_heures).map(h => (h % 24 === 0 ? t(h / 24 > 1 ? '{n} jours avant' : '{n} jour avant', { n: h / 24 }) : t('{n} h avant', { n: h }))).join(' · ')} · ${t('Email')}`}
          actif={rappelMarche}
          enCours={enCours === 'rappel'}
          onBasculer={basculerRappel}
          onOuvrir={() => setFeuille({ quoi: 'rappel', activer: false })}
        />
        {smsAutorise && (
          <button
            type="button"
            onClick={() => setFeuille({ quoi: 'expediteur' })}
            className="flex min-h-[60px] w-full items-center gap-1 py-2 text-left"
          >
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className={`text-[15.5px] ${corpsFort}`}>{t('Nom d’expéditeur des SMS')}</span>
              <span
                className={`text-[12.5px] ${corps} ${avertissementExpediteur ? '' : 'text-[color:var(--v2-color-gris)]'}`}
                style={avertissementExpediteur ? { color: 'var(--v2-color-ambre)' } : undefined}
              >
                {avertissementExpediteur ?? resumeExpediteur}
              </span>
            </span>
            <span aria-hidden className="flex h-11 w-8 shrink-0 items-center justify-center text-[color:var(--v2-color-encre-pale)]">
              <ChevronRight size={17} strokeWidth={2} />
            </span>
          </button>
        )}
      </Carte>

      <p className={`mt-3 px-1 text-[12.5px] ${corps} text-[color:var(--v2-color-gris)] leading-[1.55]`}>
        {t('Vous réglez le délai une fois, les messages partent seuls. Rien à cocher chaque semaine.')}
      </p>

      {erreur && (
        <p role="alert" className={`mt-3 px-1 text-[13px] ${corps}`} style={{ color: 'var(--v2-color-rouge)' }}>{erreur}</p>
      )}

      {lectureIncomplete ? (
        <p role="status" className={`mt-[22px] px-1 text-[13px] ${corps} leading-[1.55]`} style={{ color: 'var(--v2-color-ambre)' }}>
          {t('Vos rendez-vous n’ont pas pu être lus en entier : les listes de messages programmés et envoyés sont masquées plutôt qu’incomplètes. Vos réglages, eux, fonctionnent. Rechargez la page dans un instant.')}
        </p>
      ) : (
        // Côte à côte en grand écran (maquette, écrans 31/32 : la place existe pour les deux
        // sans scroll) ; empilées sinon, comme avant cette passe.
        <div className={grandEcran ? 'grid grid-cols-2 items-start gap-6' : undefined}>
          <Section titre={t('Programmé')} nombre={programmes.length}>
            <ListeMessages
              lignes={programmes}
              onOuvrir={setMessageOuvert}
              avecType
              vide={actifs === 0
                ? t('Rien n’est programmé : aucun message automatique n’est actif.')
                : t('Rien n’est programmé pour les 7 prochains jours.')}
            />
          </Section>

          <Section titre={t('Parti ces 7 derniers jours')} nombre={partis.length}>
            <ListeMessages lignes={partis} avecType={false} vide={t('Aucun message n’est parti ces 7 derniers jours.')} />
            {partis.some(l => l.deduit) && (
              <p className={`mt-2 px-1 text-[12.5px] ${corps} text-[color:var(--v2-color-gris)] leading-[1.55]`}>
                {t('WashBoard n’enregistre pas d’accusé d’envoi : les emails d’avis et les relances sont déduits de l’historique de vos rendez-vous. « A réservé depuis » signifie qu’un rendez-vous a été pris après la relance, sans preuve que le message en soit la cause.')}
              </p>
            )}
          </Section>
        </div>
      )}

      {feuille?.quoi === 'avis' && (
        <ReglageAvisV2
          reglages={reglages}
          canal={reglages.review_channel}
          smsAutorise={smsAutorise}
          activer={feuille.activer}
          nomLaveur={nomLaveur}
          expediteur={voletExpediteur()}
          onClose={() => setFeuille(null)}
          enregistrer={enregistrerDepuisFeuille}
        />
      )}
      {feuille?.quoi === 'rappel' && (
        <ReglageRappelV2 reglages={reglages} expediteur={voletExpediteur(true)} onClose={() => setFeuille(null)} enregistrer={enregistrerDepuisFeuille} />
      )}
      {feuille?.quoi === 'relance' && (
        <ReglageRelanceV2
          reglages={reglages}
          canal={reglages.review_channel}
          smsAutorise={smsAutorise}
          activer={feuille.activer}
          messageSuggere={messageRelanceSuggere(lienReservation)}
          rdvs={rdvsContactables}
          maintenant={maintenant}
          lectureIncomplete={lectureIncomplete}
          expediteur={voletExpediteur()}
          onClose={() => setFeuille(null)}
          enregistrer={enregistrerDepuisFeuille}
        />
      )}
      {feuille?.quoi === 'expediteur' && (
        <Feuille
          titre={t('Nom d’expéditeur des SMS')}
          sousTitre={t('Le même nom sert pour vos demandes d’avis et vos relances envoyées par SMS.')}
          onClose={() => setFeuille(null)}
        >
          <ChampExpediteurSms
            expediteur={expediteur}
            statut={statutExpediteur}
            nomEntreprise={nomLaveur}
            telephone={telephone}
            onEnregistrer={enregistrerExpediteur}
          />
        </Feuille>
      )}
      {messageOuvert && (
        <FeuilleMessageProgrammeV2
          ligne={messageOuvert}
          onAgir={(action, jours) => agirSurMessage(messageOuvert, action, jours)}
          onClose={() => setMessageOuvert(null)}
        />
      )}
    </div>
  )
}
