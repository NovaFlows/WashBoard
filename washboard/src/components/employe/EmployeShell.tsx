'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { RailBureauV2 } from '@/components/dashboard/RailBureauV2'
import { useEcranRail } from '@/hooks/useEcranRail'
import { useT } from '@/components/i18n/I18nProvider'

// Châssis de l'espace employé (offre Business) : deux écrans seulement, « Aujourd'hui » et « Agenda ».
// Pas le menu du manager (clients, chiffres, réglages, abonnement…) : un employé n'y a pas accès et
// ne doit même pas en voir l'existence.
//
// Même rendu que le tableau de bord du manager : sur ordinateur, le rail vertical (limité à ses deux
// destinations, `employe`) ; sur téléphone, un bandeau avec les deux onglets. Mêmes papier et jetons `--v2-*`,
// pour que l'accueil et l'agenda du manager (en mode employé) s'y posent sans être redessinés.

const police = '[font-family:var(--font-archivo)]'
const corpsFort = `${police} [font-weight:var(--v2-type-corps-fort-poids)] [font-stretch:var(--v2-type-corps-largeur)]`
const corps = `${police} [font-weight:var(--v2-type-corps-poids)] [font-stretch:var(--v2-type-corps-largeur)]`

const ONGLETS = [
  { href: '/employe', libelle: 'Aujourd’hui', actif: (p: string) => p === '/employe' },
  { href: '/employe/calendrier', libelle: 'Agenda', actif: (p: string) => p.startsWith('/employe/calendrier') },
] as const

export function EmployeShell({
  nom, entreprise, onglets = true, children,
}: {
  nom: string
  entreprise?: string | null
  /** Faux pour un compte désactivé ou une entreprise sans multi-laveurs : seulement la déconnexion. */
  onglets?: boolean
  children: React.ReactNode
}) {
  const t = useT()
  const chemin = usePathname()
  const ecranRail = useEcranRail()

  // Mêmes repères que DashboardShell : le papier de la refonte couvre tout l'écran, le rail est à l'écran.
  useEffect(() => {
    const html = document.documentElement
    html.classList.toggle('wb-bureau', ecranRail && onglets)
    document.body.classList.add('wb-dashboard-active')
    return () => {
      html.classList.remove('wb-bureau')
      document.body.classList.remove('wb-dashboard-active')
    }
  }, [ecranRail, onglets])

  // Ordinateur : le rail du tableau de bord, réduit aux deux destinations de l'employé.
  if (ecranRail && onglets) {
    return (
      <div className="min-h-screen overflow-x-hidden wb-dashboard-shell bg-[color:var(--v2-color-fond)]">
        <div className="flex h-screen overflow-hidden">
          <RailBureauV2 employe washerName={entreprise ?? nom} isPwa={false} offreLabel="" offreCouleur={null} />
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <main id="main-content" className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-[34px] pt-[26px] pb-10">
              {children}
            </main>
          </div>
        </div>
      </div>
    )
  }

  // Téléphone (et compte sans accès) : un bandeau en haut.
  return (
    <div className={`min-h-screen bg-[color:var(--v2-color-fond)] text-[color:var(--v2-color-encre)] ${police}`}>
      <header className="sticky top-0 z-30 border-b border-[color:var(--v2-filet)] bg-[color:var(--v2-color-fond)]/90 backdrop-blur">
        <div className="flex items-center gap-3 px-4 py-2.5">
          <div className="min-w-0 flex-1">
            <p className={`truncate text-[14.5px] ${corpsFort}`}>{nom}</p>
            {entreprise && <p className={`truncate text-[12px] ${corps} text-[color:var(--v2-color-gris)]`}>{entreprise}</p>}
          </div>
          {onglets && (
            <nav aria-label={t('Navigation')} className="flex items-center gap-1 rounded-[var(--v2-radius-pilule)] border border-[color:var(--v2-filet-fort)] p-1">
              {ONGLETS.map(o => {
                const actif = o.actif(chemin)
                return (
                  <Link
                    key={o.href}
                    href={o.href}
                    aria-current={actif ? 'page' : undefined}
                    className={`flex h-9 items-center rounded-[var(--v2-radius-pilule)] px-3.5 text-[13px] ${corpsFort} transition-colors ${
                      actif ? 'bg-[color:var(--v2-color-encre)] text-[color:var(--v2-color-surface)]' : 'text-[color:var(--v2-color-gris)]'
                    }`}
                  >
                    {t(o.libelle)}
                  </Link>
                )
              })}
            </nav>
          )}
          <form action="/api/auth/logout" method="POST">
            <button type="submit" className={`h-9 px-2 text-[12.5px] ${corpsFort} text-[color:var(--v2-color-gris)] hover:text-[color:var(--v2-color-encre)]`}>
              {t('Déconnexion')}
            </button>
          </form>
        </div>
      </header>
      <main id="main-content" className="overflow-x-hidden px-4 pb-10 pt-6">
        {children}
      </main>
    </div>
  )
}
