import { headers } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { adresseDestination, lienCourtOuvert, sourceDuVisiteur } from '@/lib/lienCourt'

// Lien court de réservation : `/<slug>` → `/book/<slug>?utm_source=<réseau reconnu>` (lib/lienCourt.ts). Les vraies pages du site
// (/blog, /login…) passent avant cette route : un laveur dont le lien porte le nom d'une page garde seulement son lien long.
// Aucune lecture en base : si le laveur n'existe pas, c'est la page de réservation qui répond « introuvable ».
export default async function LienCourt({ params, searchParams }: {
  params: Promise<{ slug: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const { slug } = await params
  if (!lienCourtOuvert(slug)) notFound()
  const h = await headers()
  const source = sourceDuVisiteur({ userAgent: h.get('user-agent'), referer: h.get('referer') })
  redirect(adresseDestination(slug, source, await searchParams))
}
