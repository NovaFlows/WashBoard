'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ChevronLeft } from 'lucide-react'
import { CarteListe, Ligne, NonLus, TitreSection } from '@/components/dashboard/ParametresFormV2'
import { corps, titre } from '@/components/dashboard/FeuilleV2'
import FeuilleNotificationsV2, { resumeNotifications } from '@/components/dashboard/FeuilleNotificationsV2'
import { useNotificationsPush } from '@/hooks/useNotificationsPush'
import { usePreferenceLocale } from '@/hooks/usePreferenceLocale'
import { useTheme } from '@/components/ui/ThemeProvider'
import { useSupportBadges } from '@/components/dashboard/SupportBadgesContext'
import { useGrandEcran } from '@/hooks/useGrandEcran'
import { CLE_CARTE_CACHEE } from '@/lib/reglagesMasques'
import ListeReglagesV2, { type ReglagesListeProps } from '@/components/dashboard/ListeReglagesV2'
import { SetupProgressBar } from '@/components/dashboard/SetupProgressBar'
import type { SetupProgress } from '@/lib/setupProgress'
import { useDesignMobile } from '@/hooks/useDesignMobile'
import { useT, useLangue } from '@/components/i18n/I18nProvider'
import FeuilleLangueV2 from '@/components/dashboard/FeuilleLangueV2'
import { NOMS_LANGUES } from '@/lib/i18n/langues'

// « Réglages » — ce qui règle l'APPLICATION, pas l'entreprise (Alexandre, 2026-09-27 :
// « réglage apparaît dans Mon compte, mais juste Réglages, et quand on clique dessus on voit
// tout ce qu'on peut faire »).
//
// La distinction tient en une phrase : ce qui est ICI ne change rien à ce que voient les
// clients du laveur. Ses prestations, ses horaires, sa page — c'est « Plus ». L'apparence de
// l'app, ses notifications, l'aide — c'est ici.
//
// L'ancien écran « Tous les réglages » n'est plus proposé ici : email, mot de passe, frais de
// déplacement, pause et suppression du compte vivent dans « Mon profil » (2026-09-30).
//
// Passe « Plus bureau, second lot » (2026-10-06) : même patron que `ApparenceV2.tsx` sur grand
// écran — `ListeReglagesV2` reste visible à gauche (`selection="reglages"`, voir son en-tête),
// ce composant se contente de RESPIRER au-delà du palier plutôt que de forker un troisième
// fichier (même raisonnement que `ClientsViewV2.tsx`/`ApparenceV2.tsx`). Le contenu mobile
// (en-tête avec chevron, les deux cartes) ne change pas d'une ligne.
//
// La carte « Configuration de votre compte » (`SetupProgressBar`) vit ici depuis le 2026-10-04,
// à la demande d'Alexandre : le bouton qui la masque/affiche vivait déjà sur cet écran.

type Props = {
  /** Liste « Plus », affichée à gauche sur grand écran (voir `ListeReglagesV2.tsx`). */
  liste: ReglagesListeProps
  progress: SetupProgress
}

export default function ReglagesV2({ liste, progress }: Props) {
  const t = useT()
  const { theme, setTheme } = useTheme()
  const { etat: etatNotifications } = useNotificationsPush()
  const mobile = useDesignMobile()
  const grandEcran = useGrandEcran()
  // Arrivée par un lien du guide (`#notifications`) : la feuille s'ouvre d'office. Lu au
  // montage, l'ancre n'existant pas au rendu serveur.
  const [feuilleNotifications, setFeuilleNotifications] = useState(false)
  const langue = useLangue()
  const [langueOuverte, setLangueOuverte] = useState(false)
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- ancre lue au montage
    if (window.location.hash === '#notifications') setFeuilleNotifications(true)
  }, [])
  const [carteCachee, setCarteCachee] = usePreferenceLocale(CLE_CARTE_CACHEE)
  const { unreadSupportCount } = useSupportBadges()
  const notifications = resumeNotifications(etatNotifications, mobile)

  const contenu = (
    <div className={grandEcran ? 'space-y-6 [font-family:var(--font-archivo)]' : 'max-w-3xl mx-auto -mx-3 sm:-mx-4 -mt-6 px-3 sm:px-4 pt-3 pb-6 space-y-6 bg-[color:var(--v2-color-fond)] text-[color:var(--v2-color-encre)] [font-family:var(--font-archivo)]'}>
      {!grandEcran && (
        <div className="flex items-center gap-1">
          <Link
            href="/dashboard/parametres"
            aria-label={t('Retour à Plus')}
            className="-ml-2 flex h-11 w-11 shrink-0 items-center justify-center text-[color:var(--v2-color-encre)]"
          >
            <ChevronLeft size={22} strokeWidth={2} />
          </Link>
          <div className="min-w-0 flex-1">
            <h1 className={`text-[24px] leading-none ${titre}`}>{t('Réglages')}</h1>
            <p className={`mt-1.5 text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>
              {t('L’application, pas votre entreprise')}
            </p>
          </div>
        </div>
      )}
      {grandEcran && (
        <div>
          <h1 className={`text-[20px] leading-none ${titre}`}>{t('Réglages')}</h1>
          <p className={`mt-1 text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>
            {t('L’application, pas votre entreprise')}
          </p>
        </div>
      )}

      <div>
        <TitreSection>{t('L’application')}</TitreSection>
        <CarteListe>
          <Ligne
            label={t('Mode clair ou sombre')}
            valeur={theme === 'dark' ? t('Sombre') : t('Clair')}
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            chevron={false}
          />
          <Ligne
            label={t('Langue')}
            valeur={NOMS_LANGUES[langue]}
            onClick={() => setLangueOuverte(true)}
          />
          <Ligne
            label={t('Notifications')}
            valeur={notifications.texte ? t(notifications.texte) : undefined}
            signal={notifications.ton === 'ambre'
              ? <span className="h-[7px] w-[7px] shrink-0 rounded-full" style={{ background: 'var(--v2-color-ambre)' }} aria-hidden />
              : undefined}
            onClick={() => setFeuilleNotifications(true)}
          />
          {/* Le seul chemin pour faire revenir la carte de configuration une fois masquée. */}
          <Ligne
            label={t('Barre de configuration')}
            valeur={carteCachee === '1' ? t('Masquée') : t('Affichée')}
            onClick={() => setCarteCachee(carteCachee === '1' ? null : '1')}
            chevron={false}
          />
        </CarteListe>
      </div>

      {/* Se masque elle-même (lit la même préférence que le bouton ci-dessus,
          `CLE_CARTE_CACHEE`) : pas de condition à dupliquer ici. */}
      <SetupProgressBar progress={progress} />

      <div>
        <TitreSection>{t('De l’aide')}</TitreSection>
        <CarteListe>
          <Ligne label={t('Guide d’utilisation')} sousLabel={t('Questions fréquentes')} href="/dashboard/guide" />
          <Ligne
            label={t('Aide et assistance')}
            sousLabel={t('Écrire à l’équipe')}
            href="/dashboard/assistance"
            signal={<NonLus count={unreadSupportCount} />}
          />
        </CarteListe>
      </div>

      {/* Sur téléphone, la déconnexion vit ici (elle était au bas de « Plus ») ; sur grand écran,
          la liste de gauche et le rail la portent déjà. */}
      {!grandEcran && (
        <CarteListe>
          <form action="/api/auth/logout" method="POST" className="flex items-center min-h-[46px] py-1.5">
            <button type="submit" className={`text-[15px] ${corps} text-left`} style={{ color: 'var(--v2-color-rouge)' }}>
              {t('Déconnexion')}
            </button>
          </form>
        </CarteListe>
      )}

      {langueOuverte && <FeuilleLangueV2 onClose={() => setLangueOuverte(false)} />}
      {feuilleNotifications && <FeuilleNotificationsV2 onClose={() => setFeuilleNotifications(false)} />}
    </div>
  )

  if (!grandEcran) return contenu

  return (
    <div className="flex items-start gap-5">
      <div className="sticky top-0 w-[320px] shrink-0 max-h-[calc(100vh-60px)] overflow-y-auto">
        <ListeReglagesV2 {...liste} selection="reglages" />
      </div>
      <div className="min-w-0 max-w-[640px] flex-1">{contenu}</div>
    </div>
  )
}
