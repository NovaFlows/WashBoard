'use client'

import Link from 'next/link'
import { Globe, Monitor } from 'lucide-react'
import { BOUTON, PRESSION, corps, corpsFort } from '@/components/dashboard/FeuilleV2'
import { useT } from '@/components/i18n/I18nProvider'

// « Votre site internet » : deux services facturés, faits par l'équipe (la réservation dans le site du laveur, ou un site complet). On les
// demande, rien ne se branche tout seul, et aucun prix à l'écran. Directement sur « Ma page » : une fois son lien copié, le laveur ne
// rouvre plus « Mes liens » (Alexandre, 2026-12-29). Carte sur ordinateur (`PlusMaPageBureau`), tuile qui ouvre une feuille sur téléphone (`TuilesNouvelles`).

const EMAIL_CONTACT = 'contact@washboard.fr'

export function ContenuServicesSite({ bureau = false }: { bureau?: boolean }) {
  const t = useT()
  const services = [
    { Icone: Globe, nom: t('Vous avez déjà un site ?'), detail: t('On y installe votre réservation. Vos clients réservent sans quitter votre site.') },
    { Icone: Monitor, nom: t('Pas encore de site ?'), detail: t('On crée votre site de laveur auto, avec la réservation déjà dedans.') },
  ]
  // Ordinateur : les deux offres l'une sous l'autre, les boutons à leur droite (Alexandre, 2026-12-29).
  return <div className={bureau ? 'flex flex-wrap items-center gap-x-8 gap-y-5' : ''}>
    <ul className={`flex flex-col gap-4 ${bureau ? 'min-w-0 flex-[1_1_300px]' : ''}`}>
      {services.map(({ Icone, nom, detail }) => <li key={nom} className="flex items-start gap-3">
        <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-[color:var(--v2-filet)]"><Icone size={22} strokeWidth={1.8} /></span>
        <span className="min-w-0 flex-1">
          <span className={`block text-[15px] leading-tight ${corpsFort}`}>{nom}</span>
          <span className={`mt-1 block text-[13.5px] leading-snug ${corps}`}>{detail}</span>
        </span>
      </li>)}
    </ul>
    <div className={bureau ? 'min-w-0 flex-[0_1_340px]' : 'mt-5'}>
      <div className="flex gap-2.5">
        <Link href="/dashboard/assistance" className={`${BOUTON} flex-1 whitespace-nowrap px-4 text-white`} style={{ background: 'var(--v2-color-accent)', ...PRESSION }}>{t('Contacter le support')}</Link>
        <a href={`mailto:${EMAIL_CONTACT}?subject=${encodeURIComponent(t('Mon site internet'))}`} className={`${BOUTON} flex-1 whitespace-nowrap border border-[color:var(--v2-filet-fort)] px-4`} style={PRESSION}>{t('E-mail')}</a>
      </div>
      <p className={`mt-3 text-[12.5px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>{t('Ces services sont facturés. N’hésitez pas à nous contacter par le support ou par e-mail : {email}', { email: EMAIL_CONTACT })}</p>
    </div>
  </div>
}
