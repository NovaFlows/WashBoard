'use client'

import Link from 'next/link'
import { Globe, Monitor } from 'lucide-react'
import { BOUTON, PRESSION, corps, corpsFort, titre } from '@/components/dashboard/FeuilleV2'
import { useT } from '@/components/i18n/I18nProvider'
import { useGrandEcran } from '@/hooks/useGrandEcran'

// Deux services facturés, faits par l'équipe : la réservation dans le site du laveur, ou un site complet. On les demande, rien ne se branche tout seul.
// Pas de prix à l'écran, et sous le lien de réservation : c'est là qu'il se demande où le mettre (Alexandre, 2026-12-29).

const GRIS = 'text-[color:var(--v2-color-gris)]'
const EMAIL_CONTACT = 'contact@washboard.fr'

export default function ServicesSite() {
  const t = useT()
  const grandEcran = useGrandEcran()
  const services = [
    { Icone: Globe, nom: t('Vous avez déjà un site ?'), detail: t('On y installe votre réservation. Vos clients réservent sans quitter votre site.') },
    { Icone: Monitor, nom: t('Pas encore de site ?'), detail: t('On crée votre site de laveur auto, avec la réservation déjà dedans.') },
  ]
  return <section id="site" aria-labelledby="titre-site" className="mt-[26px] scroll-mt-24">
    <h2 id="titre-site" className={`px-0.5 pb-3 text-[19px] leading-tight ${titre}`}>{t('Votre site internet')}</h2>
    <div className="rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)] p-4">
      <ul className={grandEcran ? 'grid grid-cols-2 gap-6' : 'flex flex-col gap-4'}>
        {services.map(({ Icone, nom, detail }) => <li key={nom} className="flex items-start gap-3">
          <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-[color:var(--v2-filet)]"><Icone size={22} strokeWidth={1.8} /></span>
          <span className="min-w-0 flex-1">
            <span className={`block text-[15.5px] leading-tight ${corpsFort}`}>{nom}</span>
            <span className={`mt-1 block text-[13.5px] leading-snug ${corps}`}>{detail}</span>
          </span>
        </li>)}
      </ul>
      <div className={`mt-4 flex gap-2.5 ${grandEcran ? 'max-w-md' : ''}`}>
        <Link href="/dashboard/assistance" className={`${BOUTON} flex-1 whitespace-nowrap px-4 text-white`} style={{ background: 'var(--v2-color-accent)', ...PRESSION }}>{t('Contacter le support')}</Link>
        <a href={`mailto:${EMAIL_CONTACT}?subject=${encodeURIComponent(t('Mon site internet'))}`} className={`${BOUTON} flex-1 whitespace-nowrap border border-[color:var(--v2-filet-fort)] px-4`} style={PRESSION}>{t('E-mail')}</a>
      </div>
      <p className={`mt-3 text-[12.5px] leading-snug ${corps} ${GRIS}`}>{t('Ces services sont facturés. N’hésitez pas à nous contacter par le support ou par e-mail : {email}', { email: EMAIL_CONTACT })}</p>
    </div>
  </section>
}
