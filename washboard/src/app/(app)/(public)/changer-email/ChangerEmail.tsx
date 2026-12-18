'use client'

import { useState } from 'react'
import Link from 'next/link'
import { BarreActions, BoutonPrincipal, BOUTON_PRINCIPAL, CadreEntree, Erreur, GaucheAccueil, LIEN_DISCRET, TitreEntree } from '@/components/entree/Entree'
import { useT } from '@/components/i18n/I18nProvider'

type Props =
  | { etat: 'confirmer'; jetons: { a: string; n: string } }
  | { etat: 'ok' | 'invalide'; jetons?: undefined }

export default function ChangerEmail(props: Props) {
  const t = useT()
  const [envoi, setEnvoi] = useState(false)

  if (props.etat === 'confirmer') {
    return (
      <CadreEntree gauche={<GaucheAccueil />} retour={{ href: '/login' }}>
        {/* Formulaire HTML ordinaire : le POST part même sans JavaScript, et c'est lui seul qui applique le changement. */}
        <form method="POST" action="/auth/changer-email" onSubmit={() => setEnvoi(true)} className="flex flex-col gap-5">
          <TitreEntree titre={t('Confirme ta nouvelle adresse')} />
          <p className="text-sm text-[color:var(--v2-color-gris)]">
            {t('Ton adresse de connexion WashBoard va changer.')}
          </p>
          <p className="text-sm text-[color:var(--v2-color-gris)]">
            {t('En confirmant, tous tes appareils seront déconnectés. Tu te reconnecteras ensuite avec la nouvelle adresse.')}
          </p>
          <input type="hidden" name="a" value={props.jetons.a} />
          <input type="hidden" name="n" value={props.jetons.n} />
          <BarreActions>
            <BoutonPrincipal type="submit" chargement={envoi}>{t('Confirmer ma nouvelle adresse')}</BoutonPrincipal>
          </BarreActions>
        </form>
      </CadreEntree>
    )
  }

  const reussi = props.etat === 'ok'
  return (
    <CadreEntree gauche={<GaucheAccueil />} retour={{ href: '/login' }}>
      <div className="flex flex-col gap-5">
        <TitreEntree titre={reussi ? t('Adresse e-mail modifiée') : t('Lien non valable')} />
        {reussi ? (
          <p className="text-sm text-[color:var(--v2-color-gris)]">
            {t('Ta nouvelle adresse est confirmée. Par sécurité, tous tes appareils ont été déconnectés : connecte-toi avec cette adresse et ton mot de passe habituel.')}
          </p>
        ) : (
          <>
            <Erreur texte={t('Ce lien n’est plus valable : il a déjà servi ou il a expiré. Refais la demande depuis Mon profil, dans Adresse e-mail.')} />
            <p className="text-sm text-[color:var(--v2-color-gris)]">
              {t('Si tu as déjà ouvert ce lien, essaie de te connecter avec la nouvelle adresse.')}
            </p>
          </>
        )}
        <BarreActions>
          <Link href="/login" className={`${BOUTON_PRINCIPAL} flex items-center justify-center`}>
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
