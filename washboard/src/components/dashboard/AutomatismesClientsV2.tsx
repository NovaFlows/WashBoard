'use client'

import { useRouter } from 'next/navigation'
import { CarteListe, TitreSection } from '@/components/dashboard/ParametresFormV2'
import { LigneDeuxNiveaux } from '@/components/dashboard/PrestationsUiV2'
import { requiredPlanLabel } from '@/lib/plan'
import {
  avisActif, blocageAvis, relanceActive, libelleCanal, libelleDelaiAvis, libelleDelaiRelance,
  type ReglagesMessages,
} from '@/lib/messagesAutomatiques'
import { resumePublicites, type ResumePublicites } from '@/lib/resumePublicites'
import { useT } from '@/components/i18n/I18nProvider'

// Section « Automatismes » de l'écran Clients — Alexandre, 2026-09-30 : la demande d'avis Google
// et la relance client se rangent avec les clients, ceux qu'ils servent. Les créneaux
// intelligents, qui sont une remise, sont partis le 2026-12-10 dans « Remises et fidélité ».
//
// Mêmes phrases de résumé qu'avant (les fonctions de `lib/messagesAutomatiques`, aucun calcul
// dupliqué) : avis et relance mènent à l'écran « Messages automatiques »
// (`/dashboard/clients/messages`), où vivent leurs interrupteurs, leurs réglages et les listes
// « Programmé » / « Parti ». Une offre qui n'inclut pas la fonction : la ligne le dit et mène à
// l'abonnement.

/** Ce qu'il faut pour résumer les publicités sans charger leurs chiffres. */
export type CampagneResumee = { debut: string; fin: string | null; budget_maj_le?: string | null }

export type AutomatismesClients = {
  messages: ReglagesMessages
  /** Les campagnes déclarées, pour le résumé de la ligne « Publicités ». */
  campagnes: CampagneResumee[]
  publicitesAutorisees: boolean
  libellePlanPublicites: string
  smsAutorise: boolean
  avisAutorise: boolean
  relanceAutorisee: boolean
  libellePlanAvis: string
  libellePlanRelance: string
  /** Offres par e-mail aux clients (offre Pro, lib/promos.ts) : ouvertes pour ce laveur ? Sinon la ligne mène à l'abonnement. */
  promosAutorisees?: boolean
  libellePlanPromos?: string
}

export default function AutomatismesClientsV2({ automatismes }: { automatismes: AutomatismesClients }) {
  const t = useT()
  const router = useRouter()
  const {
    messages, smsAutorise, avisAutorise, relanceAutorisee, libellePlanAvis, libellePlanRelance,
    campagnes, publicitesAutorisees, libellePlanPublicites, promosAutorisees = false, libellePlanPromos = 'Pro',
  } = automatismes

  const ctx = { smsAutorise }

  // Même traitement que les deux lignes au-dessus : une offre qui ne couvre pas
  // la fonction le dit sur la ligne et mène à l'abonnement, plutôt que de
  // laisser cliquer vers un mur.
  const publicites: ResumePublicites = publicitesAutorisees
    ? resumePublicites(campagnes, new Date().toLocaleDateString('en-CA'))
    : { texte: t('Inclus dans l’offre {libellePlanPublicites}', { libellePlanPublicites }) }
  const avisDisponible = avisAutorise || messages.review_enabled
  const relanceDisponible = relanceAutorisee || messages.followup_enabled

  const blocage = messages.review_enabled ? blocageAvis(messages, ctx) : null
  const avis = !avisDisponible
    ? { texte: t('Inclus dans l’offre {libellePlanAvis}', { libellePlanAvis }) }
    : avisActif(messages, ctx)
      ? { texte: `${libelleDelaiAvis(messages.review_delay_hours)} · ${libelleCanal(messages.review_channel)}` }
      : blocage === 'lien'
        ? { texte: t('Rien ne part : ajoutez votre lien d’avis Google'), ton: 'ambre' as const }
        : blocage === 'sms'
          ? { texte: t('Rien ne part : le SMS est inclus dès l’offre {requiredPlanLabel}', { requiredPlanLabel: requiredPlanLabel('avis_sms') }), ton: 'ambre' as const }
          : { texte: t('Désactivée. Un avis après chaque lavage, sans y penser.') }

  const relance = !relanceDisponible
    ? { texte: t('Inclus dans l’offre {libellePlanRelance}', { libellePlanRelance }) }
    : relanceActive(messages)
      ? { texte: `${libelleDelaiRelance(messages.followup_delay_days)} · ${libelleCanal(messages.review_channel)}` }
      : messages.followup_enabled
        ? { texte: t('Rien ne part : écrivez le message à envoyer'), ton: 'ambre' as const }
        : { texte: t('Désactivée. Un message aux clients qui ne sont pas revenus.') }

  return (
    <section aria-label={t('Automatismes')}>
      <TitreSection>{t('Automatismes')}</TitreSection>
      <CarteListe>
        <ul className="divide-y divide-[color:var(--v2-filet)]">
          <LigneDeuxNiveaux
            label={t('Avis Google')}
            valeur={avis.texte}
            ton={'ton' in avis ? avis.ton : undefined}
            onClick={() => router.push(avisDisponible ? '/dashboard/clients/messages' : '/dashboard/abonnement')}
          />
          <LigneDeuxNiveaux
            label={t('Relance client')}
            valeur={relance.texte}
            ton={'ton' in relance ? relance.ton : undefined}
            onClick={() => router.push(relanceDisponible ? '/dashboard/clients/messages' : '/dashboard/abonnement')}
          />
          <LigneDeuxNiveaux
            label={t('Offres à mes clients')}
            valeur={promosAutorisees ? t('Un e-mail avec un code promo, pour vos clients') : t('Inclus dans l’offre {libellePlanPromos}', { libellePlanPromos })}
            onClick={() => router.push(promosAutorisees ? '/dashboard/clients/promos' : '/dashboard/abonnement')}
          />
          <LigneDeuxNiveaux
            label={t('Publicités')}
            valeur={publicites.texte}
            ton={publicites.ton}
            onClick={() => router.push(publicitesAutorisees ? '/dashboard/clients/publicites' : '/dashboard/abonnement')}
          />
        </ul>
      </CarteListe>
    </section>
  )
}
