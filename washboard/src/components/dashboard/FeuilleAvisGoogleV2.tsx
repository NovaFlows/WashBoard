'use client'

import { useEffect, useRef, useState } from 'react'
import { Star } from 'lucide-react'
import { Feuille, BOUTON, PRESSION, corps, corpsFort } from '@/components/dashboard/FeuilleV2'
import { Constat } from '@/components/dashboard/PrestationsUiV2'
import { Bloc } from '@/components/dashboard/ReglageAutomatismeV2'
import ChoixFicheGoogle, { FOCUS, type Fiche, type ChoixFicheGoogleRef } from '@/components/dashboard/ChoixFicheGoogle'
import { useT, useLocale } from '@/components/i18n/I18nProvider'

// Ma note Google — feuille de « Apparence de ma page ». Le laveur ne colle plus
// d'identifiant : il touche sa fiche (proposée d'après son nom et son téléphone)
// ou la cherche par nom (voir `ChoixFicheGoogle`, partagé avec la demande d'avis).
// La confirmation est la note relue par `/api/washer/avis-preview`, c'est-à-dire
// ce que la page publique affiche vraiment.

type Apercu = { aSource: boolean; aggregate: { value: number; count: number } | null; nom: string | null }

type Props = {
  /** Fiche enregistrée (`null` : aucune). */
  avisGoogle: string | null
  /** `null` si enregistré, sinon la phrase d'erreur. */
  onEnregistrer: (valeur: string | null) => Promise<string | null>
  onClose: () => void
  /** Passe bureau : posée en panneau à côté de l'aperçu, voir `Feuille`. */
  panneau?: boolean
}

export default function FeuilleAvisGoogleV2({ avisGoogle, onEnregistrer, onClose, panneau }: Props) {
  const loc = useLocale()
  const t = useT()
  const [apercu, setApercu] = useState<'chargement' | Apercu | null>(null)
  const [changer, setChanger] = useState(false)
  const [enCours, setEnCours] = useState<string | 'retrait' | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const [choisie, setChoisie] = useState<Fiche | null>(null)
  const choix = useRef<ChoixFicheGoogleRef>(null)

  async function chargerApercu() {
    setApercu('chargement')
    try {
      const res = await fetch('/api/washer/avis-preview')
      if (!res.ok) { setApercu(null); return }
      const data = await res.json()
      setApercu({ aSource: !!data.aSource, aggregate: data.aggregate ?? null, nom: data.nom ?? null })
    } catch {
      setApercu(null)
    }
  }

  // Ouverture : sans fiche, une seule proposition automatique ; avec une fiche, la note affichée.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- chargement des données à l'ouverture
    if (avisGoogle) chargerApercu()
    else choix.current?.proposer()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- une seule fois à l'ouverture
  }, [])

  async function choisir(fiche: Fiche): Promise<boolean> {
    if (enCours) return false
    setErreur(null)
    setEnCours(fiche.id)
    const retour = await onEnregistrer(fiche.id)
    setEnCours(null)
    if (retour) { setErreur(retour); return false }
    setChoisie(fiche)
    setChanger(false)
    chargerApercu()
    return true
  }

  async function retirer() {
    if (enCours) return
    setErreur(null)
    setEnCours('retrait')
    const retour = await onEnregistrer(null)
    setEnCours(null)
    if (retour) { setErreur(retour); return }
    setChoisie(null)
    setApercu(null)
    choix.current?.vider()
  }

  function ouvrirChangement() {
    setChanger(true)
    setErreur(null)
    choix.current?.proposer()
  }

  const enregistree = !!avisGoogle && !changer
  const occupe = enCours !== null
  const nomLu = apercu && apercu !== 'chargement' ? apercu.nom : null

  const pied = (
    <button
      type="button"
      onClick={onClose}
      className={`${BOUTON} w-full ${enregistree ? 'text-[color:var(--v2-color-sur-accent)]' : 'border border-[color:var(--v2-filet-fort)] text-[color:var(--v2-color-gris)]'} ${FOCUS}`}
      style={{ ...(enregistree ? { background: 'var(--v2-color-accent)' } : {}), ...PRESSION }}
    >
      {enregistree ? t('Terminé') : t('Fermer')}
    </button>
  )

  return (
    <Feuille titre={t('Ma note Google')} sousTitre={t('Facultatif.')} onClose={onClose} pied={pied} panneau={panneau}>
      {enregistree && (
        <div aria-live="polite">
          <Bloc titre={t('Votre fiche Google')}>
            {(choisie?.nom ?? nomLu) && (
              <p className={`mb-2 text-[15px] leading-snug ${corpsFort} text-[color:var(--v2-color-encre)]`}>{choisie?.nom ?? nomLu}</p>
            )}
            {apercu === 'chargement' && (
              <p className={`text-[13.5px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('Vérification de l’aperçu…')}</p>
            )}
            {apercu && apercu !== 'chargement' && (
              apercu.aggregate ? (
                <p role="status" className="flex items-start gap-2">
                  <span className="mt-[7px] h-[7px] w-[7px] shrink-0 rounded-full" style={{ background: 'var(--v2-color-vert)' }} aria-hidden />
                  <span className={`flex min-w-0 flex-wrap items-center gap-x-1.5 text-[13.5px] leading-snug ${corps} text-[color:var(--v2-color-encre)]`}>
                    <span>{t('Affiché sur votre page :')}</span>
                    <span className={`inline-flex items-center gap-1 ${corpsFort}`}>
                      <Star size={13} strokeWidth={0} fill="var(--v2-color-ambre)" aria-hidden />
                      {t('{v0} · {count} avis', {
                        v0: apercu.aggregate.value.toLocaleString(loc, { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
                        count: apercu.aggregate.count,
                      })}
                    </span>
                  </span>
                </p>
              ) : (
                <Constat ton="ambre" role="status">
                  {t('Aucune note à afficher pour cette fiche. Elle n’a peut-être pas encore d’avis : sinon, cherchez-la à nouveau.')}
                </Constat>
              )
            )}
            {apercu === null && (
              <Constat ton="ambre" role="status">{t('Impossible de lire votre note pour le moment.')}</Constat>
            )}
          </Bloc>

          {erreur && <div className="pb-3"><Constat ton="rouge" role="alert">{erreur}</Constat></div>}

          <div className="flex flex-wrap gap-2.5 pb-2">
            <button
              type="button"
              onClick={ouvrirChangement}
              disabled={occupe}
              className={`${BOUTON} min-w-[9rem] flex-1 whitespace-nowrap border border-[color:var(--v2-filet-fort)] text-[color:var(--v2-color-encre)] ${FOCUS}`}
              style={PRESSION}
            >
              {t('Changer de fiche')}
            </button>
            <button
              type="button"
              onClick={retirer}
              disabled={occupe}
              className={`${BOUTON} min-w-[9rem] flex-1 whitespace-nowrap border border-[color:var(--v2-filet-fort)] text-[color:var(--v2-color-rouge)] ${FOCUS}`}
              style={PRESSION}
            >
              {enCours === 'retrait' ? t('Enregistrement…') : t('Retirer')}
            </button>
          </div>
        </div>
      )}

      <div hidden={enregistree}>
        <p className={`pb-4 text-[13.5px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>
          {t('Choisissez votre fiche : sa note et son nombre d’avis s’afficheront sur votre page de réservation.')}
        </p>

        <ChoixFicheGoogle
          ref={choix}
          onChoisir={choisir}
          enCours={enCours}
          occupe={occupe}
          erreur={erreur}
          onRechercher={() => setErreur(null)}
        />

        {changer && (
          <button
            type="button"
            onClick={() => { setChanger(false); setErreur(null) }}
            className={`mb-2 inline-flex h-11 items-center px-1 text-[13.5px] ${corpsFort} text-[color:var(--v2-color-gris)] underline underline-offset-2 ${FOCUS}`}
          >
            {t('Garder la fiche actuelle')}
          </button>
        )}
      </div>
    </Feuille>
  )
}
