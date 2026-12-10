'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { Feuille, corps, corpsFort } from '@/components/dashboard/FeuilleV2'
import { useT } from '@/components/i18n/I18nProvider'

// Ce qu'ouvre le « + » (barre du bas du téléphone et « Nouveau » du rail ordinateur) depuis le
// 2026-12-10 : les rendez-vous saisis à la main sont très fréquents (Alexandre), le bouton ne
// pouvait plus mener au seul devis.
export const HREF_NOUVEAU_RDV = '/dashboard/calendrier?nouveau=rdv'
export const HREF_NOUVEAU_DOCUMENT = '/dashboard/chiffres/documents?nouveau=1'

const CHOIX = [
  {
    href: HREF_NOUVEAU_RDV,
    titre: 'Nouveau rendez-vous',
    detail: 'Un client qui a appelé ou écrit',
    icone: 'M5.5 5h13A2.5 2.5 0 0 1 21 7.5V18a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 18V7.5A2.5 2.5 0 0 1 5.5 5zM8 3v4M16 3v4M3 10h18',
  },
  {
    href: HREF_NOUVEAU_DOCUMENT,
    titre: 'Nouveau devis ou facture',
    detail: 'À envoyer à un client',
    icone: 'M7 3h7l4 4v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM14 3v4h4M9 12h6M9 16h6',
  },
] as const

export default function ChoixNouveauV2({ onClose, onNaviguer }: {
  onClose: () => void
  /** Appelé quand le choix change de page (pas quand on y est déjà : la saisie s'ouvre sur place). */
  onNaviguer?: (href: string) => void
}) {
  const t = useT()
  const pathname = usePathname() ?? ''
  const router = useRouter()

  return (
    <Feuille titre={t('Ajouter')} onClose={onClose}>
      <ul>
        {CHOIX.map(c => (
          <li key={c.href} className="border-t border-[color:var(--v2-filet)] first:border-t-0">
            <Link
              href={c.href}
              onClick={e => {
                onClose()
                if (pathname === c.href.split('?')[0]) {
                  // Remplacer, pas empiler : la flèche retour doit mener là d'où l'on vient.
                  e.preventDefault()
                  router.replace(c.href, { scroll: false })
                } else {
                  onNaviguer?.(c.href)
                }
              }}
              className="flex min-h-[68px] items-center gap-3.5 py-3"
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[13px] text-[color:var(--v2-color-accent)]" style={{ background: 'color-mix(in srgb, var(--v2-color-accent) 10%, transparent)' }}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d={c.icone} />
                </svg>
              </span>
              <span className="min-w-0">
                <span className={`block text-[16px] ${corpsFort}`}>{t(c.titre)}</span>
                <span className={`block text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>{t(c.detail)}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Feuille>
  )
}
