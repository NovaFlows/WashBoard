import { createServerClient } from '@supabase/ssr'
import type { SupabaseClient } from '@supabase/supabase-js'
import { logger } from '@/lib/logger'
import { baseSite } from './regles'

// Agir pour le laveur en passant par les MÊMES routes que ses écrans : tous leurs contrôles (offre, quota, facture, Google Agenda, e-mails)
// s'appliquent sans être recopiés ici. Une session d'un instant est ouverte pour lui, sert à l'appel, puis est fermée. Elle ne sort jamais du serveur.

export type AppelRoute = (methode: 'POST' | 'PATCH' | 'PUT' | 'DELETE', chemin: `/api/${string}`, corps?: object) => Promise<{ ok: boolean; statut: number; donnees: Record<string, unknown> }>

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function commeLeLaveur<T>(admin: SupabaseClient<any, any, any>, userId: string, faire: (appeler: AppelRoute) => Promise<T>): Promise<T> {
  const { data: compte, error: e1 } = await admin.auth.admin.getUserById(userId)
  if (e1 || !compte?.user?.email) throw e1 ?? new Error('Compte sans adresse')
  const { data: lien, error: e2 } = await admin.auth.admin.generateLink({ type: 'magiclink', email: compte.user.email })
  if (e2 || !lien?.properties?.hashed_token) throw e2 ?? new Error('Jeton absent')

  const cookies = new Map<string, string>()
  const session = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => [...cookies].map(([name, value]) => ({ name, value })),
      setAll: liste => liste.forEach(({ name, value }) => { if (value) cookies.set(name, value); else cookies.delete(name) }),
    },
  })
  const { data: ouverte, error: e3 } = await session.auth.verifyOtp({ type: 'magiclink', token_hash: lien.properties.hashed_token })
  if (e3) throw e3
  if (ouverte.user?.id !== userId) throw new Error('Session d’un autre compte')

  try {
    return await faire(async (methode, chemin, corps) => {
      const base = baseSite()
      const r = await fetch(`${base}${chemin}`, {
        method: methode, redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(40_000),
        headers: { 'Content-Type': 'application/json', Origin: base, Cookie: [...cookies].map(([n, v]) => `${n}=${encodeURIComponent(v)}`).join('; ') },
        ...(corps ? { body: JSON.stringify(corps) } : {}),
      })
      const donnees = await r.json().catch(() => ({}))
      return { ok: r.ok, statut: r.status, donnees: donnees && typeof donnees === 'object' ? donnees : {} }
    })
  } finally {
    // `local` : seulement cette session, jamais celles du téléphone ou de l'ordinateur du laveur.
    const { error } = await session.auth.signOut({ scope: 'local' })
    if (error) logger.warn('ia.session_non_fermee', { userId }, error)
  }
}
