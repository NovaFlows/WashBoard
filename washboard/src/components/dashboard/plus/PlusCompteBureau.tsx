'use client'

import type { ReglagesListeProps } from '@/components/dashboard/ListeReglagesV2'
import { useSupportBadges } from '@/components/dashboard/SupportBadgesContext'
import { NonLus } from '@/components/dashboard/ListeV2'
import { resumeNotifications } from '@/components/dashboard/FeuilleNotificationsV2'
import { useOffre } from '@/components/dashboard/OffreContext'
import { liaisonOuverte } from '@/lib/liaison'
import { useNotificationsPush } from '@/hooks/useNotificationsPush'
import { useDesignMobile } from '@/hooks/useDesignMobile'
import { CartePlus, GrilleCartes, LigneCarte, BoutonLien, Etiquette, EcranOngletPlus } from '@/components/dashboard/plus/CartePlus'
import { useLocale, useT } from '@/components/i18n/I18nProvider'
import { corps, corpsFort } from '@/components/dashboard/typographieV2'

// Onglet « Mon compte » de Plus sur ordinateur (étape 2 de la piste H, 2026-12-27). Chaque carte
// résume ; « Modifier » ouvre l'écran détaillé (Mon profil, Abonnement, Parrainage, Réglages).

type Props = {
  liste: ReglagesListeProps
  entreprise: { nom: string; siret: string | null; adresse: string | null; telephone: string | null; email: string | null }
  /** Infos de facturation manquantes (`infosFacturationManquantes`). */
  manques: string[]
  /** Libellé de l'offre ; `null` pour un accès complet (grandfathered). */
  offre: string | null
  resilieLe: string | null
}

export default function PlusCompteBureau({ liste, entreprise, manques, offre, resilieLe }: Props) {
  const t = useT()
  const loc = useLocale()
  const { unreadSupportCount } = useSupportBadges()
  const { etat } = useNotificationsPush()
  const mobile = useDesignMobile()
  const { peut } = useOffre()
  const notifications = resumeNotifications(etat, mobile)
  const aCompleter = <span className="text-[color:var(--v2-color-ambre)]">{t('À compléter')}</span>

  return (
    <EcranOngletPlus liste={liste} selection="compte">
      <GrilleCartes>
        <CartePlus
          id="entreprise"
          titre={t('Infos d’entreprise')}
          sousTitre={t('Elles apparaissent sur vos devis et factures.')}
          action={{ href: '/dashboard/parametres/profil', label: t('Modifier') }}
          etiquette={manques.length > 0 ? <Etiquette ton="ambre">{t('À compléter')}</Etiquette> : undefined}
        >
          <div>
            <LigneCarte label={t('Nom de l’entreprise')} valeur={entreprise.nom} />
            <LigneCarte label={t('SIRET')} valeur={entreprise.siret || aCompleter} />
            <LigneCarte label={t('Adresse')} valeur={entreprise.adresse || aCompleter} />
            <LigneCarte label={t('Téléphone')} valeur={entreprise.telephone || '—'} />
            {entreprise.email && <LigneCarte label={t('E-mail de connexion')} valeur={entreprise.email} />}
          </div>
          {manques.length > 0 && (
            <p className={`mt-3 text-[12.5px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>
              {t('Il manque {liste} pour faire des factures.', { liste: manques.join(', ') })}
            </p>
          )}
        </CartePlus>

        <CartePlus demi
          id="abonnement"
          titre={t('Abonnement')}
          sousTitre={t('Votre offre et votre facturation.')}
          action={{ href: '/dashboard/abonnement', label: t('Gérer') }}
        >
          <p className={`text-[22px] ${corpsFort} tracking-tight`}>{offre ?? t('Accès complet')}</p>
          {resilieLe && (
            <p className={`mt-1 text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>
              {t('Se termine le {date}', { date: new Date(resilieLe).toLocaleDateString(loc, { day: 'numeric', month: 'long', year: 'numeric' }) })}
            </p>
          )}
          <div className="mt-4">
            <BoutonLien href="/dashboard/abonnement">{t('Changer d’offre')}</BoutonLien>
          </div>
        </CartePlus>

        <CartePlus demi
          id="parrainage"
          titre={t('Inviter un collègue')}
          sousTitre={liste.grandfathered ? t('14 jours d’essai en plus pour vos collègues') : t('1 mois offert par collègue abonné')}
        >
          <p className={`text-[13.5px] ${corps}`}>{t('Envoyez votre lien à un collègue laveur : dès qu’il s’inscrit, il apparaît dans vos filleuls.')}</p>
          <div className="mt-4">
            <BoutonLien href="/dashboard/parrainage" principal>{t('Obtenir mon lien')}</BoutonLien>
          </div>
        </CartePlus>

        <CartePlus demi
          id="reglages"
          titre={t('Notifications et langue')}
          sousTitre={t('L’application, pas votre entreprise')}
          action={{ href: '/dashboard/parametres/reglages', label: t('Modifier') }}
        >
          <div>
            <LigneCarte
              label={t('Notifications')}
              valeur={notifications.texte ? t(notifications.texte) : undefined}
              href="/dashboard/parametres/reglages"
              droite={notifications.ton === 'ambre' ? <span className="h-[7px] w-[7px] shrink-0 rounded-full" style={{ background: 'var(--v2-color-ambre)' }} aria-hidden /> : undefined}
            />
            <LigneCarte label={t('Langue et thème')} valeur={t('Mode clair ou sombre, langue de l’application')} href="/dashboard/parametres/reglages" />
          </div>
        </CartePlus>

        {liaisonOuverte(liste.slug) && peut('facturation') && <CartePlus demi
          id="outils"
          titre={t('Relier mes outils')}
          sousTitre={t('Vos formulaires de pub et vos messages automatiques')}
        >
          <p className={`text-[13.5px] ${corps}`}>{t('Vos demandes de pub arrivent toutes seules, et vos relances s’arrêtent quand le client réserve.')}</p>
          <div className="mt-4"><BoutonLien href="/dashboard/parametres/outils">{t('Ouvrir')}</BoutonLien></div>
        </CartePlus>}

        <CartePlus demi id="aide" titre={t('Aide')} sousTitre={t('Une question ?')}>
          <div>
            <LigneCarte label={t('Guide d’utilisation')} valeur={t('Questions fréquentes, visite guidée')} href="/dashboard/guide" />
            <LigneCarte
              label={t('Aide et assistance')}
              valeur={unreadSupportCount ? undefined : t('Écrire à l’équipe')}
              href="/dashboard/assistance"
              droite={<NonLus count={unreadSupportCount} />}
            />
          </div>
        </CartePlus>
      </GrilleCartes>
    </EcranOngletPlus>
  )
}
