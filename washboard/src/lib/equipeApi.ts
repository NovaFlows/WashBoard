import { NextResponse } from 'next/server'
import type { User } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { logger } from '@/lib/logger'
import { isSupportMember } from '@/lib/supportAccess'

// Garde « membre de l'équipe » des routes `api/support/**` réservées à l'équipe.
// Fichier à part de `supportAccess.ts` : celui-ci est un module pur (importé aussi par
// `push.ts`), alors que cette garde ouvre le client de session.

export type GardeEquipe =
  | { ok: true; user: User }
  | { ok: false; reponse: NextResponse }

/** À appeler en PREMIER dans le handler, avant tout `request.json()` et toute création de client
 *  admin, puis `if (!garde.ok) return garde.reponse`. Le type oblige à tester `ok` : un `return`
 *  oublié ne compile pas au lieu d'ouvrir la route.
 *
 *  Sans session comme pour un non-membre : le même 401 au même corps, pour ne pas révéler à un
 *  curieux que la route existe. Seul le non-membre est journalisé (`evenement`, avec son `userId`). */
export async function exigerEquipeApi(evenement: string): Promise<GardeEquipe> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { ok: false, reponse: NextResponse.json({ error: 'Non autorisé' }, { status: 401 }) }

  if (!isSupportMember(user.id, process.env.SUPPORT_ADMIN_USER_IDS)) {
    logger.warn(evenement, { userId: user.id })
    return { ok: false, reponse: NextResponse.json({ error: 'Non autorisé' }, { status: 401 }) }
  }

  return { ok: true, user }
}
