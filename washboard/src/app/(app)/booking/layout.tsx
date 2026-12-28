import type { Metadata } from 'next'
import Coque from '@/components/landing/vitrine/Coque'

// Sans ce bloc, la page reprend le titre et l'adresse de référence de l'accueil : Google la prend pour une copie.
export const metadata: Metadata = {
  title: 'Planifier un appel | WashBoard',
  description: 'Choisis un créneau pour parler de ton activité de lavage auto ou de detailing avec l’équipe WashBoard, et voir le logiciel en vrai.',
  alternates: { canonical: '/booking' },
}

export default function BookingLayout({ children }: { children: React.ReactNode }) {
  return <Coque etroit>{children}</Coque>
}
