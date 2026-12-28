import { redirect } from 'next/navigation'

// L'ancien onglet « Devis » du menu ordinateur a rejoint « Documents » : favoris et liens déjà partagés continuent de marcher.
export default async function AncienOngletDevis({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = new URLSearchParams()
  for (const [cle, valeur] of Object.entries(await searchParams)) if (typeof valeur === 'string') params.set(cle, valeur)
  const suite = params.toString()
  redirect(`/dashboard/chiffres/documents${suite ? `?${suite}` : ''}`)
}
