'use client'

import { useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { BOUTON, Feuille, PRESSION, corps, corpsFort } from '@/components/dashboard/FeuilleV2'
import { useT } from '@/components/i18n/I18nProvider'
import { lienCourtOuvert } from '@/lib/lienCourt'
import { nomOutil } from '@/lib/mesOutils'
import { SITE_URL_FALLBACK } from '@/lib/plan'
import { lienReservationPublic } from '@/lib/slug'
import { buildTrackedBookingLink, type TrafficSourceKey } from '@/lib/trafficSources'

// Un réseau social : le lien de réservation à poser sur le profil. C'est le même lien suivi que dans « Mes liens ».

const OUVRIR: Record<TrafficSourceKey, string> = {
  instagram: 'https://www.instagram.com/accounts/edit/', tiktok: 'https://www.tiktok.com/', facebook: 'https://www.facebook.com/', google: 'https://business.google.com/',
}
const ETAPES: Record<TrafficSourceKey, string[]> = {
  instagram: ['Dans l’application Instagram, ouvrez votre profil et touchez « Modifier le profil ».', 'Touchez « Liens », puis « Ajouter un lien externe ».', 'Collez votre lien et enregistrez.'],
  tiktok: ['Dans l’application TikTok, ouvrez votre profil et touchez « Modifier le profil ».', 'Collez votre lien dans la case du site web, puis enregistrez.', 'Pas de case pour un lien ? TikTok ne la propose pas à tous les comptes : écrivez votre lien dans une publication en attendant.'],
  facebook: ['Sur Facebook, ouvrez votre Page, puis ses informations.', 'Collez votre lien dans la case du site web, puis enregistrez.'],
  google: ['Connectez-vous à Google avec le compte qui gère votre fiche.', 'Ouvrez votre fiche et modifiez-la.', 'Collez votre lien dans les réservations ou dans le site web, puis enregistrez.'],
}

export default function FeuilleReseau({ reseau, slug, onClose }: { reseau: TrafficSourceKey; slug: string; onClose: () => void }) {
  const t = useT()
  const [copie, setCopie] = useState<'ok' | 'echec' | null>(null)
  const lien = lienCourtOuvert(slug) ? `${SITE_URL_FALLBACK}/${slug}` : buildTrackedBookingLink(lienReservationPublic(slug, SITE_URL_FALLBACK), reseau)
  const nom = nomOutil(reseau)
  async function copier() {
    try { await navigator.clipboard.writeText(lien); setCopie('ok') } catch { setCopie('echec') }
  }
  return <Feuille
    titre={t(nom)} sousTitre={t('À faire une seule fois')} onClose={onClose}
    pied={<a href={OUVRIR[reseau]} target="_blank" rel="noopener noreferrer" className={`${BOUTON} w-full border border-[color:var(--v2-filet-fort)]`} style={PRESSION}>{t('Ouvrir {nom}', { nom: t(nom) })}</a>}
  >
    <p className={`text-[15px] leading-snug ${corps}`}>{t('Mettez votre lien de réservation sur votre profil. Vos clients réservent en deux touches, et WashBoard compte ceux qui viennent de là.')}</p>
    <p className={`mt-4 break-all rounded-[var(--v2-radius-bouton)] bg-[color:var(--v2-filet)] px-3 py-2.5 text-[13.5px] ${corps}`}>{lien.replace(/^https?:\/\/(www\.)?/, '')}</p>
    <button type="button" onClick={() => void copier()} className={`${BOUTON} mt-2 w-full gap-2 text-white`} style={{ background: 'var(--v2-color-accent)', ...PRESSION }}>
      {copie === 'ok' ? <Check size={17} strokeWidth={2.4} aria-hidden /> : <Copy size={16} aria-hidden />}{copie === 'ok' ? t('Copié') : copie === 'echec' ? t('Copie impossible') : t('Copier mon lien')}
    </button>
    <ol className="mt-5 space-y-2.5">
      {ETAPES[reseau].map((e, i) => <li key={e} className={`flex gap-2.5 text-[15px] leading-snug ${corps}`}>
        <span className={corpsFort} style={{ color: 'var(--v2-color-accent)' }}>{i + 1}.</span><span className="min-w-0 flex-1">{t(e).replace(/« /g, '«\u00a0').replace(/ ([»?:])/g, '\u00a0$1')}</span>
      </li>)}
    </ol>
  </Feuille>
}
