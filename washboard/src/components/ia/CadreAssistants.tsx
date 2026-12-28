'use client'

import Link from 'next/link'
import { ChevronLeft } from 'lucide-react'
import { corps, titre } from '@/components/dashboard/FeuilleV2'
import { FilAriane } from '@/components/dashboard/ListeV2'
import ListeReglagesV2, { type ReglagesListeProps } from '@/components/dashboard/ListeReglagesV2'
import { useT } from '@/components/i18n/I18nProvider'
import { useEcranRail } from '@/hooks/useEcranRail'
import { useGrandEcran } from '@/hooks/useGrandEcran'

/** En-tête et mise en page communs à « Mes assistants » et « Mon équipe ». `parent` : l'écran juste au-dessus, quand ce n'est pas « Plus ».
 *  `seul` : sur ordinateur, l'écran vit dans l'onglet « Mon équipe », sans la liste de « Plus » à gauche. */
export default function CadreAssistants({ titre: intitule, sousTitre, parent, seul = false, liste, children }: { titre: string; sousTitre: string; parent?: { href: string; label: string }; seul?: boolean; liste: ReglagesListeProps; children: React.ReactNode }) {
  const t = useT()
  const grandEcran = useGrandEcran()
  // Ouvert par le menu de gauche : rien au-dessus où revenir.
  const racine = useEcranRail() && seul && !parent
  const contenu = (
    <div className={grandEcran ? 'space-y-6 [font-family:var(--font-archivo)]' : 'max-w-3xl mx-auto -mx-3 sm:-mx-4 -mt-6 px-3 sm:px-4 pt-3 pb-6 space-y-6 bg-[color:var(--v2-color-fond)] text-[color:var(--v2-color-encre)] [font-family:var(--font-archivo)]'}>
      <div className="flex items-center gap-1">
        {!grandEcran && !racine && (
          <Link href={parent?.href ?? '/dashboard/parametres'} aria-label={parent ? t('Retour à {ecran}', { ecran: parent.label }) : t('Retour à Plus')} className="-ml-2 flex h-11 w-11 shrink-0 items-center justify-center text-[color:var(--v2-color-encre)]">
            <ChevronLeft size={22} strokeWidth={2} />
          </Link>
        )}
        <div className="min-w-0 flex-1">
          {grandEcran && parent && <FilAriane href={parent.href} label={parent.label} />}
          <h1 className={`${grandEcran ? 'text-[20px]' : 'text-[24px]'} leading-none ${titre}`}>{intitule}</h1>
          <p className={`mt-1.5 text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>{sousTitre}</p>
        </div>
      </div>
      {children}
    </div>
  )
  if (!grandEcran) return contenu
  if (seul) return <div className="max-w-[1180px]">{contenu}</div>
  return (
    <div className="flex items-start gap-5">
      <div className="sticky top-0 w-[320px] shrink-0 max-h-[calc(100vh-60px)] overflow-y-auto"><ListeReglagesV2 {...liste} selection="assistants" /></div>
      <div className="min-w-0 max-w-[640px] flex-1">{contenu}</div>
    </div>
  )
}
