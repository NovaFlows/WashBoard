import type { Metadata } from 'next'
import ChangerEmail from './ChangerEmail'

export const metadata: Metadata = {
  title: 'Adresse e-mail | WashBoard',
  robots: { index: false },
}

// Page d'arrivée après l'ouverture du lien de changement d'adresse (`app/auth/changer-email/route.ts`) :
// le résultat vient de l'URL, il ne sert qu'à choisir entre deux phrases fixes.
export default async function ChangerEmailPage({ searchParams }: {
  searchParams: Promise<{ resultat?: string | string[] }>
}) {
  const { resultat } = await searchParams
  return <ChangerEmail reussi={resultat === 'ok'} />
}
