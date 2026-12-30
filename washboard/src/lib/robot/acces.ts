import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import { errorResponse } from '@/lib/apiError'
import type { LaveurIA } from '@/lib/ia/socle'
import { COOKIE_ACCES_SUPPORT } from '@/lib/lienSupport'
import { requireWasher } from '@/lib/requireWasher'
import { createAdminClient } from '@/lib/supabase/admin'
import { robotPermis } from './ouverture'

/** Le laveur connecté, s'il a le robot. Jamais pendant un dépannage : le robot porte les questions de ses clients. */
export async function laveurDuRobot() {
  const auth = await requireWasher()
  if (!auth.ok) return auth
  const { washerId } = auth.ctx, admin = createAdminClient()
  const { data, error } = await admin.from('washers').select('*').eq('id', washerId).maybeSingle()
  if (error || !data) return { ok: false as const, response: errorResponse('robot.fiche_illisible', error ?? new Error('Fiche absente'), { washerId }) }
  if (!robotPermis(data) || (data.account_status && data.account_status !== 'active') || (await cookies()).get(COOKIE_ACCES_SUPPORT)) {
    return { ok: false as const, response: NextResponse.json({ error: 'Le robot n’est pas ouvert sur votre compte.' }, { status: 403 }) }
  }
  return { ok: true as const, admin, washer: data as LaveurIA }
}
