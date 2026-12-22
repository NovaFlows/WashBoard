'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Feuille, BOUTON, PRESSION, corps, corpsFort } from '@/components/dashboard/FeuilleV2'
import { lienCourtOuvert } from '@/lib/lienCourt'
import { SITE_URL_FALLBACK } from '@/lib/plan'
import { washEOuvert, CLE_INTRO_WASH_E, EVENEMENT_FIN_INTRO_WASH_E } from '@/lib/washE/ouverture'
import { useT } from '@/components/i18n/I18nProvider'

const CLE_VUE = 'wb-nouveaute-lien-court'

/** Fiche du bas, montrée UNE fois par appareil à la première connexion après l'annonce du lien court (lib/lienCourt.ts) : le nouveau lien,
 *  les anciens qui marchent toujours, et un bouton vers « Mes liens ». Elle n'apparaît que là où le lien court est ouvert. */
export default function NouveauLienCourtV2({ slug, masquer = false }: { slug: string; masquer?: boolean }) {
  const t = useT()
  const router = useRouter()
  const [ouverte, setOuverte] = useState(false)

  useEffect(() => {
    if (masquer || !lienCourtOuvert(slug)) return
    let vue = false
    try { vue = !!localStorage.getItem(CLE_VUE) } catch { /* affichée quand même */ }
    if (vue) return
    // Une seule nouveauté à la fois : si Wash-E doit encore se présenter, cette fiche attend la fin de sa présentation.
    let introVue = true
    try { introVue = !washEOuvert(slug) || !!localStorage.getItem(CLE_INTRO_WASH_E) } catch { /* pas d'attente */ }
    let id: ReturnType<typeof setTimeout> | undefined
    const ouvrir = (delai: number) => { id = setTimeout(() => setOuverte(true), delai) }
    const surFinIntro = () => ouvrir(900)
    if (introVue) ouvrir(1200)
    else window.addEventListener(EVENEMENT_FIN_INTRO_WASH_E, surFinIntro, { once: true })
    return () => { clearTimeout(id); window.removeEventListener(EVENEMENT_FIN_INTRO_WASH_E, surFinIntro) }
  }, [slug, masquer])

  function fermer() {
    try { localStorage.setItem(CLE_VUE, '1') } catch { /* rien à faire */ }
    setOuverte(false)
  }

  if (!ouverte) return null
  const lien = `${SITE_URL_FALLBACK.replace(/^https?:\/\/(www\.)?/, '')}/${slug}`

  return (
    <Feuille
      titre={t('Votre lien de réservation est plus court')}
      onClose={fermer}
      pied={
        <button type="button" onClick={() => { fermer(); router.push('/dashboard/parametres/liens') }}
          className={`${BOUTON} w-full text-white`} style={{ background: 'var(--v2-color-accent)', ...PRESSION }}>
          {t('Accéder à mon lien')}
        </button>
      }
    >
      <p className={`break-all text-[19px] leading-snug ${corpsFort} text-[color:var(--v2-color-encre)]`}>{lien}</p>
      <p className={`mt-3 text-[14.5px] leading-snug ${corps} text-[color:var(--v2-color-encre)]`}>
        {t('Mettez ce lien partout, sur Instagram, TikTok et Facebook : plus court, il est plus joli, et il reconnaît tout seul d’où viennent vos clients.')}
      </p>
      <p className={`mt-3 text-[14.5px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>
        {t('Vos anciens liens continuent de fonctionner, sans rien changer.')}
      </p>
    </Feuille>
  )
}
