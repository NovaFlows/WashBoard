import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import AutoriserAssistant from '@/components/ia/AutoriserAssistant'
import { lireDemande } from '@/lib/ia/regles'
import { iaOuverte, iaPermise, serviceOuvert, terrainOuvert } from '@/lib/ia/services'
import { COOKIE_ACCES_SUPPORT } from '@/lib/lienSupport'
import { createClient } from '@/lib/supabase/server'
import { washerDuUtilisateur } from '@/lib/washerCourant'

export const metadata: Metadata = { title: 'Connecter un assistant | WashBoard', robots: { index: false, follow: false } }

// Le laveur arrive ici depuis Claude, ChatGPT ou Gemini, voit qui demande quoi, et décide. Rien n'est accordé par l'affichage de cette page.
const PARAMETRES = ['response_type', 'client_id', 'redirect_uri', 'code_challenge', 'code_challenge_method', 'state', 'resource', 'scope'] as const

export default async function ConnecterIAPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const recus = await searchParams
  const demande: Record<string, string> = {}
  for (const nom of PARAMETRES) if (typeof recus[nom] === 'string') demande[nom] = recus[nom]
  const lue = lireDemande(demande)
  if (!lue.ok) return <AutoriserAssistant refus="invalide" />

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect(`/login?suite=${encodeURIComponent(`/connecter-ia?${new URLSearchParams(demande)}`)}`)
  if ((await cookies()).get(COOKIE_ACCES_SUPPORT)) return <AutoriserAssistant refus="support" />
  const washer = await washerDuUtilisateur(supabase, user.id, 'connecter-ia', 'id, name, slug, trial_ends_at, subscription_status, plan, grandfathered, pro_offert_jusqu_au, stripe_subscription_id, cancels_at, created_at, subscription_ends_at')
  if (!iaOuverte(washer.slug) || !serviceOuvert(lue.demande.service, washer.slug)) return <AutoriserAssistant refus="ferme" />
  if (!iaPermise(washer)) return <AutoriserAssistant refus="offre" />
  return <AutoriserAssistant service={lue.demande.service} entreprise={washer.name} adresse={terrainOuvert(washer.slug)} demande={demande} />
}
