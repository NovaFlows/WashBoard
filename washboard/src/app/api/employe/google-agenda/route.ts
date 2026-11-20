import { NextResponse, type NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { membreDuUtilisateur } from '@/lib/membres'
import { logger } from '@/lib/logger'

// Un employé délie SON Google Agenda (depuis /employe). Le jeton est effacé de sa ligne `washer_members` ; les
// événements déjà posés dans son agenda Google y restent (ils lui appartiennent). La ligne est retrouvée par la
// SESSION, jamais par une valeur de la requête : un employé ne peut délier que son propre agenda.

export async function POST(request: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const vers = (chemin: string) => NextResponse.redirect(new URL(chemin, request.url), 303)
  if (!user) return vers('/login')

  const admin = createAdminClient()
  const membre = await membreDuUtilisateur(admin, user.id)
  if (!membre) return vers('/login')

  const { error } = await admin
    .from('washer_members').update({ google_refresh_token: null }).eq('id', membre.id).eq('user_id', user.id)
  if (error && error.code !== '42703') logger.error('employe.google_agenda.deconnexion', { membreId: membre.id }, error)
  return vers('/employe')
}
