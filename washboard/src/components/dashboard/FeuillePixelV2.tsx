'use client'

import { useState } from 'react'
import { Feuille, CHAMP, corps } from '@/components/dashboard/FeuilleV2'
import { Constat } from '@/components/dashboard/PrestationsUiV2'
import { Bloc, Pied } from '@/components/dashboard/ReglageAutomatismeV2'
import { nettoyerPixelId, pixelIdValide } from '@/lib/consentement'
import { useT } from '@/components/i18n/I18nProvider'

// Pixel Meta : feuille de « Apparence de ma page ». Vider le champ retire le pixel, et avec lui le bandeau de
// consentement de la page de réservation. Le serveur refait la même vérification (api/washer).

type Props = {
  /** Identifiant enregistré (`null` : aucun). */
  pixel: string | null
  /** `null` si enregistré, sinon la phrase d'erreur. */
  onEnregistrer: (valeur: string | null) => Promise<string | null>
  onClose: () => void
  /** Posée en panneau à côté de l'aperçu sur grand écran (voir `ApparenceV2`). */
  panneau?: boolean
}

export default function FeuillePixelV2({ pixel, onEnregistrer, onClose, panneau }: Props) {
  const t = useT()
  const [saisie, setSaisie] = useState(pixel ?? '')
  const [enCours, setEnCours] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)

  async function valider(e: React.FormEvent) {
    e.preventDefault()
    if (enCours) return
    setErreur(null)
    const valeur = nettoyerPixelId(saisie)
    // Un texte sans aucun chiffre n'est pas un champ vide : il ne doit pas retirer le pixel en silence.
    if (saisie.trim() && !pixelIdValide(valeur)) { setErreur(t('Un identifiant de pixel compte 15 ou 16 chiffres.')); return }
    if (valeur === pixel) { onClose(); return }
    setEnCours(true)
    const retour = await onEnregistrer(valeur)
    setEnCours(false)
    if (retour) setErreur(retour)
    else onClose()
  }

  return (
    <Feuille
      titre={t('Pixel Meta')}
      sousTitre={t('Facultatif.')}
      onClose={onClose}
      pied={<Pied enCours={enCours} libelle={t('Enregistrer')} onClose={onClose} formulaire="apparence-pixel" />}
      panneau={panneau}
    >
      <form id="apparence-pixel" onSubmit={valider} noValidate>
        <Bloc titre={t('Identifiant de votre pixel')}>
          <input
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={saisie}
            onChange={e => { setSaisie(e.target.value); setErreur(null) }}
            placeholder="123456789012345"
            aria-label={t('Identifiant de votre pixel')}
            aria-invalid={!!erreur}
            aria-describedby="apparence-pixel-aide"
            className={CHAMP}
          />
          {erreur && <div className="mt-2"><Constat ton="rouge" role="alert">{erreur}</Constat></div>}
          <div id="apparence-pixel-aide" className={`mt-2 space-y-2 text-[12.5px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>
            <p>{t('Pour mesurer vos publicités Facebook et Instagram. Vous le trouvez dans le Gestionnaire d’événements de Meta.')}</p>
            <p>{t('Un bandeau demande l’accord de vos visiteurs sur votre page de réservation : la loi l’exige. Sans leur accord, rien n’est envoyé à Meta.')}</p>
            {pixel && <p>{t('Pour le retirer, videz le champ et enregistrez.')}</p>}
          </div>
        </Bloc>
      </form>
    </Feuille>
  )
}
