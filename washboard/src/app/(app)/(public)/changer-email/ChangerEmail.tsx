'use client'

import Link from 'next/link'
import { BarreActions, CadreEntree, Erreur, GaucheAccueil, LIEN_DISCRET, TitreEntree } from '@/components/entree/Entree'
import { useT } from '@/components/i18n/I18nProvider'

export default function ChangerEmail({ reussi }: { reussi: boolean }) {
  const t = useT()
  return (
    <CadreEntree gauche={<GaucheAccueil />} retour={{ href: '/login' }}>
      <div className="flex flex-col gap-5">
        <TitreEntree titre={reussi ? t('Adresse e-mail modifiée') : t('Lien non valable')} />
        {reussi ? (
          <p className="text-sm text-[color:var(--v2-color-gris)]">
            {t('Votre nouvelle adresse est confirmée. C’est maintenant celle qui vous sert à vous connecter, avec le même mot de passe.')}
          </p>
        ) : (
          <>
            <Erreur texte={t('Ce lien n’est plus valable : il a déjà servi ou il a expiré. Refaites la demande depuis Mon profil, dans Adresse e-mail.')} />
            <p className="text-sm text-[color:var(--v2-color-gris)]">
              {t('Si vous avez déjà ouvert ce lien, essayez de vous connecter avec la nouvelle adresse.')}
            </p>
          </>
        )}
        <BarreActions>
          <Link
            href="/login"
            className="wb-entree-bouton flex min-h-[50px] w-full items-center justify-center rounded-[var(--v2-radius-bouton)] bg-[color:var(--v2-color-accent)] text-base font-semibold text-[color:var(--v2-color-sur-accent)]"
          >
            {t('Se connecter')}
          </Link>
          {!reussi && (
            <Link href="/dashboard/parametres/profil" className={`${LIEN_DISCRET} flex items-center justify-center`}>
              {t('Ouvrir Mon profil')}
            </Link>
          )}
        </BarreActions>
      </div>
    </CadreEntree>
  )
}
