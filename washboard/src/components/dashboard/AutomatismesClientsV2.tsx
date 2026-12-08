'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { CarteListe, TitreSection } from '@/components/dashboard/ParametresFormV2'
import { LigneDeuxNiveaux } from '@/components/dashboard/PrestationsUiV2'
import FeuilleCreneauxV2 from '@/components/dashboard/FeuilleCreneauxV2'
import { useOffre } from '@/components/dashboard/OffreContext'
import { requiredPlanLabel } from '@/lib/plan'
import {
  avisActif, blocageAvis, relanceActive, libelleCanal, libelleDelaiAvis, libelleDelaiRelance,
  type ReglagesMessages,
} from '@/lib/messagesAutomatiques'
import {
  prestationExemple, prixLePlusBas, resumeCreneaux,
  type ChampsCreneaux, type PrestationExemple, type ReglagesCreneaux,
} from '@/lib/creneauxForm'
import { enregistrerZoneCreneaux } from '@/lib/zoneApi'
import { resumePublicites, type ResumePublicites } from '@/lib/resumePublicites'
import { useT } from '@/components/i18n/I18nProvider'

// Section « Automatismes » de l'écran Clients — Alexandre, 2026-09-30 : la demande d'avis Google,
// la relance client et les créneaux intelligents quittent « Plus » et « Prestations et prix »
// pour se ranger avec les clients, ceux qu'ils servent.
//
// Trois lignes, mêmes phrases de résumé qu'avant (les fonctions de `lib/messagesAutomatiques` et
// `lib/creneauxForm`, aucun calcul dupliqué) :
//  · avis et relance mènent à l'écran « Messages automatiques » (`/dashboard/clients/messages`) :
//    c'est là que vivent leurs interrupteurs, leurs réglages et les listes « Programmé » / « Parti » ;
//  · les créneaux intelligents s'ouvrent en feuille, ici même — ils n'ont pas d'écran propre.
// Une offre qui n'inclut pas la fonction : la ligne le dit et mène à l'abonnement (avis, relance) ;
// la feuille des créneaux porte elle-même son verrou.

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
  creneaux: ReglagesCreneaux
  prestationsPrix: PrestationExemple[]
}

export default function AutomatismesClientsV2({ automatismes }: { automatismes: AutomatismesClients }) {
  const t = useT()
  const router = useRouter()
  const { peut } = useOffre()
  const {
    messages, smsAutorise, avisAutorise, relanceAutorisee, libellePlanAvis, libellePlanRelance, prestationsPrix,
    campagnes, publicitesAutorisees, libellePlanPublicites,
  } = automatismes
  const [creneaux, setCreneaux] = useState(automatismes.creneaux)
  // Lien de l'accueil (`/dashboard/clients#creneaux`) : on ouvre directement la feuille. Lu au
  // montage, l'ancre n'existant pas au rendu serveur.
  const [feuille, setFeuille] = useState(false)
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- ancre lue au montage
    if (window.location.hash === '#creneaux') setFeuille(true)
  }, [])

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

  async function enregistrerCreneaux(champs: ChampsCreneaux): Promise<string | null> {
    const r = await enregistrerZoneCreneaux(champs)
    if (!r.ok) return r.message
    setCreneaux(prev => ({
      actif: champs.smart_slot_enabled,
      // Éteindre n'envoie que l'interrupteur : le reste garde sa valeur.
      proximite: champs.smart_slot_radius_minutes ?? prev.proximite,
      type: champs.smart_slot_discount_type ?? prev.type,
      valeur: champs.smart_slot_discount_value ?? prev.valeur,
    }))
    setFeuille(false)
    router.refresh()
    return null
  }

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
            label={t('Publicités')}
            valeur={publicites.texte}
            ton={publicites.ton}
            onClick={() => router.push(publicitesAutorisees ? '/dashboard/clients/publicites' : '/dashboard/abonnement')}
          />
          <LigneDeuxNiveaux
            label={t('Demandes non terminées')}
            valeur={peut('demandes_abandonnees')
              ? t('Les visiteurs partis sans réserver, à rappeler')
              : t('Inclus dans l’offre {requiredPlanLabel}', { requiredPlanLabel: requiredPlanLabel('demandes_abandonnees') })}
            onClick={() => router.push(peut('demandes_abandonnees') ? '/dashboard/clients/demandes' : '/dashboard/abonnement')}
          />
          <LigneDeuxNiveaux
            label={t('Créneaux intelligents')}
            valeur={peut('creneaux_intelligents')
              ? resumeCreneaux(creneaux)
              : t('Inclus dans l’offre {requiredPlanLabel}', { requiredPlanLabel: requiredPlanLabel('creneaux_intelligents') })}
            onClick={() => setFeuille(true)}
          />
        </ul>
      </CarteListe>

      {feuille && (
        <FeuilleCreneauxV2
          reglages={creneaux}
          prestation={prestationExemple(prestationsPrix)}
          prixLePlusBas={prixLePlusBas(prestationsPrix)}
          onEnregistrer={enregistrerCreneaux}
          onClose={() => setFeuille(false)}
        />
      )}
    </section>
  )
}
