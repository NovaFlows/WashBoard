'use client'

import { useState } from 'react'
import { Feuille, CHAMP, corps } from '@/components/dashboard/FeuilleV2'
import { Constat } from '@/components/dashboard/PrestationsUiV2'
import { Bloc, Pied } from '@/components/dashboard/ReglageAutomatismeV2'
import { nettoyerPixelId, pixelIdValide } from '@/lib/consentement'
import { useT } from '@/components/i18n/I18nProvider'

// Meta (pixel et API Conversions) : feuille de « Apparence de ma page ». Vider le champ retire le pixel, et avec lui le bandeau de
// consentement de la page de réservation. Le serveur refait la même vérification (api/washer).
// Avec un pixel, la clé de l'API Conversions (lib/metaConversions.ts) : elle s'écrit, elle ne se relit jamais.

type Props = {
  /** Identifiant enregistré (`null` : aucun). */
  pixel: string | null
  /** `null` si enregistré, sinon la phrase d'erreur. */
  onEnregistrer: (valeur: string | null) => Promise<string | null>
  conversions: 'ok' | 'a_refaire' | null
  /** `null` débranche. */
  onEnregistrerCle: (cle: string | null) => Promise<string | null>
  onClose: () => void
  /** Posée en panneau à côté de l'aperçu sur grand écran (voir `ApparenceV2`). */
  panneau?: boolean
}

export default function FeuillePixelV2({ pixel, onEnregistrer, conversions, onEnregistrerCle, onClose, panneau }: Props) {
  const t = useT()
  const [saisie, setSaisie] = useState(pixel ?? '')
  const [enCours, setEnCours] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const [cle, setCle] = useState('')
  const [erreurCle, setErreurCle] = useState<string | null>(null)

  async function valider(e: React.FormEvent) {
    e.preventDefault()
    if (enCours) return
    setErreur(null)
    setErreurCle(null)
    const valeur = nettoyerPixelId(saisie)
    // Un texte sans aucun chiffre n'est pas un champ vide : il ne doit pas retirer le pixel en silence.
    if (saisie.trim() && !pixelIdValide(valeur)) { setErreur(t('Un identifiant de pixel compte 15 ou 16 chiffres.')); return }
    const nouvelleCle = valeur ? cle.trim() : ''
    if (valeur === pixel && !nouvelleCle) { onClose(); return }
    setEnCours(true)
    const retour = valeur === pixel ? null : await onEnregistrer(valeur)
    const retourCle = !retour && nouvelleCle ? await onEnregistrerCle(nouvelleCle) : null
    setEnCours(false)
    if (retour) setErreur(retour)
    else if (retourCle) setErreurCle(retourCle)
    else onClose()
  }

  async function debrancher() {
    if (enCours) return
    setErreurCle(null)
    setEnCours(true)
    const retour = await onEnregistrerCle(null)
    setEnCours(false)
    if (retour) setErreurCle(retour)
  }

  return (
    <Feuille
      titre="Meta"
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
        {pixelIdValide(nettoyerPixelId(saisie)) && (
          <Bloc titre={t('Clé de l’API Conversions (facultatif)')}>
            {conversions === 'ok' && <p role="status" className={`mb-2 text-[13.5px] ${corps} text-[color:var(--v2-color-encre)]`}>{t('Branchée. Collez une nouvelle clé pour la remplacer.')}</p>}
            {conversions === 'a_refaire' && <div className="mb-2"><Constat ton="ambre" role="status">{t('Meta refuse cette clé. Créez-en une nouvelle et collez-la ici.')}</Constat></div>}
            <input
              type="password"
              autoComplete="off"
              spellCheck={false}
              value={cle}
              onChange={e => { setCle(e.target.value); setErreurCle(null) }}
              aria-label={t('Clé de l’API Conversions (facultatif)')}
              aria-invalid={!!erreurCle}
              aria-describedby="apparence-conversions-aide"
              className={CHAMP}
            />
            {erreurCle && <div className="mt-2"><Constat ton="rouge" role="alert">{erreurCle}</Constat></div>}
            <div id="apparence-conversions-aide" className={`mt-2 space-y-2 text-[12.5px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>
              <p>{t('Elle compte aussi les réservations des clients qui ont un bloqueur de publicité.')}</p>
              <p>{t('Dans le Gestionnaire d’événements : votre pixel, Paramètres, API Conversions, « Générer un token d’accès ». Copiez-le tout de suite, Meta ne le montre qu’une fois.')}</p>
              <p>{t('Avec cette clé, Meta reçoit aussi une empreinte de l’email et du téléphone du client, seulement s’il a accepté.')}</p>
              {conversions && (
                <button type="button" onClick={debrancher} disabled={enCours} className="min-h-11 underline text-[color:var(--v2-color-encre)] disabled:opacity-50">
                  {t('Débrancher l’API Conversions')}
                </button>
              )}
            </div>
          </Bloc>
        )}
      </form>
    </Feuille>
  )
}
