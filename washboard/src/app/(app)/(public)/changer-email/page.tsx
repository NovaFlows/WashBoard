import type { Metadata } from 'next'
import { jetonValide } from '@/lib/changerEmail'
import ChangerEmail from './ChangerEmail'

// `referrer` : cette page porte des jetons dans son adresse, ils ne doivent partir dans aucun Referer
// vers un autre site (l'en-tête équivalent est posé dans next.config.ts). Pas `no-referrer` : le POST
// du bouton partirait avec `Origin: null` et serait refusé.
export const metadata: Metadata = {
  title: 'Adresse e-mail | WashBoard',
  robots: { index: false },
  referrer: 'same-origin',
}

// Deux usages. Avec les jetons du lien de l'e-mail : une page à bouton, qui ne change RIEN à
// l'ouverture (les analyseurs de liens des messageries ouvrent les liens en GET) ; le bouton envoie
// le formulaire à `app/auth/changer-email/route.ts`, qui applique le changement puis revient ici
// avec le résultat. Sans jetons : le résultat, qui ne sert qu'à choisir entre deux phrases fixes.
export default async function ChangerEmailPage({ searchParams }: {
  searchParams: Promise<{ resultat?: string | string[]; a?: string | string[]; n?: string | string[] }>
}) {
  const { resultat, a, n } = await searchParams
  if (jetonValide(a) && jetonValide(n)) return <ChangerEmail etat="confirmer" jetons={{ a, n }} />
  return <ChangerEmail etat={resultat === 'ok' ? 'ok' : 'invalide'} />
}
