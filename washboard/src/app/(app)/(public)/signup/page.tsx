import { headers } from 'next/headers'
import Inscription from './Inscription'

// Pays de la connexion (en-tête posé par Vercel) : pré-règle l'indicatif du téléphone.
export default async function SignupPage() {
  const pays = (await headers()).get('x-vercel-ip-country')
  return <Inscription paysConnexion={pays} />
}
