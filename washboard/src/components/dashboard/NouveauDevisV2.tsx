'use client'

import { useRouter } from 'next/navigation'
import { Feuille, BOUTON, PRESSION, corps, corpsFort } from '@/components/dashboard/FeuilleV2'
import { CLE_ANNONCE_DEVIS, URL_REGLAGE_DEVIS } from '@/lib/demandesDevis'
import { CLE_LIEN_COURT_VUE, lienCourtOuvert } from '@/lib/lienCourt'
import { useFicheNouveaute } from '@/hooks/useFicheNouveaute'
import { useT } from '@/components/i18n/I18nProvider'

/** L'annonce du lien court n'a pas encore été vue : celle des devis passera à l'écran suivant, jamais les deux ensemble. */
function lienCourtEnAttente(slug: string): boolean {
  if (typeof window === 'undefined' || !lienCourtOuvert(slug)) return false
  try { return !localStorage.getItem(CLE_LIEN_COURT_VUE) } catch { return false }
}

/** Fiche montrée UNE fois à l'arrivée au laveur qui n'a pas ouvert la notification des devis en ligne (Alexandre, 2026-12-25) : elle mène
 *  droit au réglage. Passer par la notification ou l'écran Prestations suffit à ne plus la voir. */
export default function NouveauDevisV2({ slug, masquer = false }: { slug: string; masquer?: boolean }) {
  const t = useT()
  const router = useRouter()
  const [ouverte, fermer] = useFicheNouveaute(CLE_ANNONCE_DEVIS, !masquer && !lienCourtEnAttente(slug), slug)
  if (!ouverte) return null

  return (
    <Feuille
      titre={t('Vos clients peuvent vous demander un devis')}
      onClose={fermer}
      pied={
        <div className="flex flex-col gap-1">
          <button type="button" onClick={() => { fermer(); router.push(URL_REGLAGE_DEVIS) }}
            className={`${BOUTON} w-full text-white`} style={{ background: 'var(--v2-color-accent)', ...PRESSION }}>
            {t('Découvrir')}
          </button>
          <button type="button" onClick={fermer} className={`min-h-11 w-full text-[14.5px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('Plus tard')}</button>
        </div>
      }
    >
      <span className={`inline-block rounded-full px-2.5 py-1 text-[12px] leading-none text-white ${corpsFort}`} style={{ background: 'var(--v2-color-accent)' }}>{t('Nouveauté')}</span>
      <p className={`mt-3 text-[14.5px] leading-snug ${corps} text-[color:var(--v2-color-encre)]`}>
        {t('Votre client envoie ses photos depuis votre page de réservation. Vous répondez avec votre prix, il accepte et choisit son créneau.')}
      </p>
      <p className={`mt-3 text-[14.5px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>
        {t('Il reste un bouton à allumer pour l’ajouter à votre page.')}
      </p>
    </Feuille>
  )
}
