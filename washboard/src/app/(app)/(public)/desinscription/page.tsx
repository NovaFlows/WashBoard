import type { Metadata } from 'next'
import { desinscriptionValide } from '@/lib/promos'
import Desinscription from './Desinscription'

export const metadata: Metadata = {
  title: 'Se désinscrire des offres | WashBoard',
  robots: { index: false },
}

// Lien reçu en bas de chaque promo d'un laveur (lib/promos.ts). L'adresse et sa signature viennent de l'URL ; rien
// n'est enregistré à l'ouverture de la page (un antivirus de messagerie qui « visite » le lien ne doit pas désinscrire
// quelqu'un) : il faut appuyer sur le bouton.
export default async function DesinscriptionPage({ searchParams }: {
  searchParams: Promise<{ e?: string | string[]; t?: string | string[] }>
}) {
  const { e, t } = await searchParams
  const email = typeof e === 'string' ? e.trim().toLowerCase() : ''
  const jeton = typeof t === 'string' ? t : ''
  const valide = email.length > 0 && email.length <= 254 && desinscriptionValide(email, jeton)
  return <Desinscription email={valide ? email : null} jeton={valide ? jeton : null} />
}
