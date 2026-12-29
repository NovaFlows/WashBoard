'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { CarteListe } from '@/components/dashboard/ListeV2'
import { LigneDeuxNiveaux } from '@/components/dashboard/PrestationsUiV2'
import FeuilleCreneauxV2 from '@/components/dashboard/FeuilleCreneauxV2'
import ListeReglagesV2, { type ReglagesListeProps } from '@/components/dashboard/ListeReglagesV2'
import { useOffre } from '@/components/dashboard/OffreContext'
import { FOND_MASQUE, useRetourApresFeuille } from '@/hooks/useRetourApresFeuille'
import { useGrandEcran } from '@/hooks/useGrandEcran'
import RetourV2 from '@/components/dashboard/RetourV2'
import { useT } from '@/components/i18n/I18nProvider'
import { requiredPlanLabel } from '@/lib/plan'
import {
  prestationExemple, prixLePlusBas, resumeCreneaux,
  type ChampsCreneaux, type PrestationExemple, type ReglagesCreneaux,
} from '@/lib/creneauxForm'
import { enregistrerZoneCreneaux } from '@/lib/zoneApi'
import { police, corps } from '@/components/dashboard/typographieV2'

// « Remises et fidélité » : les trois façons de baisser un prix, au même endroit. Les promotions
// et la carte de fidélité ont leur écran ; les créneaux intelligents s'ouvrent en feuille, ici —
// ils n'en ont pas. Une offre qui n'inclut pas les créneaux : la ligne le dit, la feuille porte
// elle-même son verrou.

const titre = `${police} [font-weight:var(--v2-type-titre-poids)] [font-stretch:var(--v2-type-titre-largeur)]`

export default function RemisesV2({ creneauxInitiaux, prestationsPrix, liste }: {
  creneauxInitiaux: ReglagesCreneaux
  prestationsPrix: PrestationExemple[]
  liste: ReglagesListeProps
}) {
  const t = useT()
  const router = useRouter()
  const { peut } = useOffre()
  const grandEcran = useGrandEcran()
  const [creneaux, setCreneaux] = useState(creneauxInitiaux)
  // Lien direct (`/dashboard/parametres/remises#creneaux`, depuis la configuration et le guide) :
  // on ouvre la feuille. Lu au montage, l'ancre n'existant pas au rendu serveur.
  const [feuille, setFeuille] = useState(false)
  const [arriveeDirecte, fondMasque] = useRetourApresFeuille(feuille, '/dashboard/parametres/argent#creneaux')
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- ancre lue au montage
    if (window.location.hash === '#creneaux') { arriveeDirecte(); setFeuille(true) }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- ancre lue une fois, au montage
  }, [])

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

  const contenu = (
    <div className={grandEcran
      ? 'text-[color:var(--v2-color-encre)] [font-family:var(--font-archivo)]'
      : 'max-w-3xl mx-auto -mx-3 sm:-mx-4 -mt-6 px-3 sm:px-4 pt-3 pb-6 bg-[color:var(--v2-color-fond)] text-[color:var(--v2-color-encre)] [font-family:var(--font-archivo)]'}>
      <div className="flex items-center gap-1 pb-3">
        <RetourV2 href="/dashboard/parametres" hrefBureau="/dashboard/parametres/argent#creneaux" label={t('Mon argent')} ariaLabel={t('Retour à Plus')} />
        <div className="min-w-0 flex-1">
          <h1 className={`text-[24px] leading-none ${titre}`}>{t('Remises et fidélité')}</h1>
          <p className={`mt-1.5 text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('Pour donner envie de réserver, et de revenir')}</p>
        </div>
      </div>

      <CarteListe>
        <ul className="divide-y divide-[color:var(--v2-filet)]">
          <LigneDeuxNiveaux
            label={t('Promotions')}
            valeur={t('Une remise pendant une période, annoncée sur votre page')}
            actionBureau={t('Ouvrir')}
            onClick={() => router.push('/dashboard/parametres/promotions')}
          />
          <LigneDeuxNiveaux
            label={t('Créneaux intelligents')}
            valeur={peut('creneaux_intelligents')
              ? resumeCreneaux(creneaux)
              : t('Inclus dans l’offre {requiredPlanLabel}', { requiredPlanLabel: requiredPlanLabel('creneaux_intelligents') })}
            onClick={() => setFeuille(true)}
          />
          <LigneDeuxNiveaux
            label={t('Carte de fidélité')}
            valeur={t('Des tampons, puis une récompense automatique')}
            actionBureau={t('Ouvrir')}
            onClick={() => router.push('/dashboard/parametres/fidelite')}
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
    </div>
  )

  if (!grandEcran) return contenu
  return (
    <div className="flex flex-col gap-5">
      <div className="w-full">
        <ListeReglagesV2 {...liste} selection="remises" />
      </div>
      <div className={`min-w-0 flex-1 ${fondMasque ? FOND_MASQUE : ''}`}>{contenu}</div>
    </div>
  )
}
