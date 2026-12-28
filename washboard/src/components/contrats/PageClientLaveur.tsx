import type { ReactNode } from 'react'
import BookingHero from '@/components/booking/BookingHero'
import PageIntegree from '@/components/booking/PageIntegree'
import { couleursSiteOuvertes, hasFeature, type AbonnementInfo } from '@/lib/plan'
import { themeSite } from '@/lib/couleursSite'
import { couleursSiteAppliquees } from '@/lib/couleursSiteSchema'
import { urlVersionnee } from '@/lib/themes'
import { whatsappDigits } from '@/lib/phone'

// Pages ouvertes par le client depuis un lien signé (abonnement, contrat) : même habillage que la page de réservation du laveur.

type Laveur = AbonnementInfo & Parameters<typeof couleursSiteAppliquees>[0] & { name: string; phone?: string | null; brand_color?: string | null; logo_url?: string | null; profile_updated_at?: string | null }

export function habillage(laveur: Laveur) {
  const personnalisee = hasFeature(laveur, 'page_personnalisee')
  const couleurs = couleursSiteAppliquees(laveur, couleursSiteOuvertes(laveur))
  const theme = couleurs ? themeSite(couleurs) : null
  return { personnalisee, theme, accent: theme?.principale ?? (personnalisee ? laveur.brand_color : null) ?? '#2563eb' }
}

export default function PageClientLaveur({ laveur, message, children }: { laveur: Laveur; message: string; children: ReactNode }) {
  const { personnalisee, theme, accent } = habillage(laveur)
  return <div className={`min-h-screen bg-[#f6f5f3] dark:bg-zinc-950${theme ? ` wb-site${theme.sombre ? ' dark' : ''}` : ''}`} style={theme?.style}>
    <PageIntegree />
    <BookingHero name={laveur.name} message={message} accent={accent} personalized={personnalisee}
      whatsappHref={laveur.phone ? `https://wa.me/${whatsappDigits(laveur.phone)}` : null}
      logoUrl={personnalisee && laveur.logo_url ? urlVersionnee(laveur.logo_url, laveur.profile_updated_at) : null}
      background={theme ? { backgroundImage: theme.degrade } : undefined} texteSombre={theme?.texteSombre} />
    <main id="main-content" className="relative max-w-lg mx-auto -mt-6 rounded-t-[28px] bg-[#f6f5f3] dark:bg-zinc-950 px-3.5 pt-3.5 pb-[calc(180px+env(safe-area-inset-bottom,0px))]">{children}</main>
  </div>
}

export function LienInvalide({ titre, texte }: { titre: string; texte: string }) {
  return <main id="main-content" className="flex min-h-screen items-center justify-center bg-[#f6f5f3] dark:bg-zinc-950 px-5">
    <div className="max-w-md rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 text-center">
      <h1 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">{titre}</h1>
      <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">{texte}</p>
    </div>
  </main>
}
