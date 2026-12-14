import { google } from 'googleapis'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import { logger } from '@/lib/logger'

function oauthClient() {
  return new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID!,
    process.env.GOOGLE_CLIENT_SECRET!,
    process.env.GOOGLE_REDIRECT_URI!,
  )
}

// Détecte un token Google révoqué/expiré
function isInvalidGrant(e: unknown): boolean {
  const err = e as { message?: string; response?: { data?: { error?: string } } }
  return err?.message === 'invalid_grant' || err?.response?.data?.error === 'invalid_grant'
}

// Efface le token invalide pour que l'UI repasse sur "Connecter" (reconnexion requise)
async function clearWasherToken(washerId: string) {
  try {
    const admin = createAdminClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
    )
    // Supabase ne LÈVE pas sur un échec d'écriture : il le rend dans `error`.
    // Le `catch` ci-dessous ne pouvait donc rien attraper, et la trace annonçait
    // « jeton effacé » même quand il ne l'était pas — le laveur gardait un bouton
    // « Connecté » alors que Google refusait son accès, sans que rien ne le dise.
    const { error } = await admin.from('washers').update({ google_refresh_token: null }).eq('id', washerId)
    if (error) logger.error('gcal.token.clear_failed', { washerId }, error)
    else logger.warn('gcal.token.cleared', { washerId })
  } catch (e) {
    logger.error('gcal.token.clear_failed', { washerId }, e)
  }
}

/** URL d'autorisation Google.
 *
 *  `state` porte un jeton aléatoire à usage unique, PAS l'identifiant du
 *  laveur. Y mettre l'identifiant laissait choisir à l'appelant sur quel compte
 *  son jeton Google serait écrit. */
export function getGoogleAuthUrl(state: string): string {
  return oauthClient().generateAuthUrl({
    access_type: 'offline',
    scope: ['https://www.googleapis.com/auth/calendar.events'],
    prompt: 'consent',
    state,
  })
}

export async function exchangeCode(code: string): Promise<string | null> {
  const { tokens } = await oauthClient().getToken(code)
  return tokens.refresh_token ?? null
}

// Convertit un ISO UTC en string avec offset Paris explicite (ex: "2026-06-20T11:00:00+02:00")
// Évite toute ambiguïté avec le champ timeZone de l'API Google Calendar
function toParisOffsetIso(utcIso: string): string {
  const date = new Date(utcIso)
  const utcMs   = date.getTime()
  const parisMs = new Date(date.toLocaleString('en-US', { timeZone: 'Europe/Paris' })).getTime()
  const utcRef  = new Date(date.toLocaleString('en-US', { timeZone: 'UTC' })).getTime()
  const offsetMin = (parisMs - utcRef) / 60000
  const sign = offsetMin >= 0 ? '+' : '-'
  const offH = String(Math.floor(Math.abs(offsetMin) / 60)).padStart(2, '0')
  const offM = String(Math.abs(offsetMin) % 60).padStart(2, '0')
  // Heure locale Paris
  const local = new Date(utcMs + offsetMin * 60000)
  const pad   = (n: number) => String(n).padStart(2, '0')
  return `${local.getUTCFullYear()}-${pad(local.getUTCMonth() + 1)}-${pad(local.getUTCDate())}T${pad(local.getUTCHours())}:${pad(local.getUTCMinutes())}:${pad(local.getUTCSeconds())}${sign}${offH}:${offM}`
}

interface CalendarEvent {
  summary: string
  description?: string
  location?: string
  startIso: string
  endIso: string
}

export async function createCalendarEvent(
  refreshToken: string,
  event: CalendarEvent,
  washerId?: string,
  /** Appelé si Google a révoqué l'accès (employé : son jeton est effacé, il doit se reconnecter). */
  surJetonInvalide?: () => Promise<void>,
): Promise<string | null> {
  try {
    const client = oauthClient()
    client.setCredentials({ refresh_token: refreshToken })
    const cal = google.calendar({ version: 'v3', auth: client })
    const res = await cal.events.insert({
      calendarId: 'primary',
      requestBody: {
        summary:     event.summary,
        description: event.description,
        location:    event.location,
        start: { dateTime: toParisOffsetIso(event.startIso) },
        end:   { dateTime: toParisOffsetIso(event.endIso) },
      },
    })
    return res.data.id ?? null
  } catch (e) {
    logger.error('gcal.event.create_failed', {}, e)
    if (isInvalidGrant(e)) {
      if (washerId) await clearWasherToken(washerId)
      if (surJetonInvalide) await surJetonInvalide().catch(() => {})
    }
    return null
  }
}

export async function patchCalendarEvent(
  refreshToken: string,
  eventId: string,
  patch: { summary?: string; startIso?: string; endIso?: string },
): Promise<void> {
  try {
    const client = oauthClient()
    client.setCredentials({ refresh_token: refreshToken })
    const cal = google.calendar({ version: 'v3', auth: client })
    const requestBody: Record<string, unknown> = {}
    if (patch.summary  !== undefined) requestBody.summary = patch.summary
    if (patch.startIso !== undefined) requestBody.start   = { dateTime: toParisOffsetIso(patch.startIso) }
    if (patch.endIso   !== undefined) requestBody.end     = { dateTime: toParisOffsetIso(patch.endIso) }
    await cal.events.patch({ calendarId: 'primary', eventId, requestBody })
  } catch (e) {
    logger.error('gcal.event.patch_failed', {}, e)
  }
}

export async function deleteCalendarEvent(refreshToken: string, eventId: string): Promise<void> {
  try {
    const client = oauthClient()
    client.setCredentials({ refresh_token: refreshToken })
    const cal = google.calendar({ version: 'v3', auth: client })
    await cal.events.delete({ calendarId: 'primary', eventId })
  } catch (e) {
    logger.error('gcal.event.delete_failed', {}, e)
  }
}

/** Les événements du calendrier principal entre deux instants, pour savoir quand le laveur est pris.
 *  Rend `null` au moindre échec (jeton révoqué, réseau, délai) : l'appelant garde alors les créneaux tels quels
 *  plutôt que de fermer la page. Ne lit que ce qu'il faut (identifiant, état, heures), jamais titre ni participants. */
export async function lireEvenementsGoogle(
  refreshToken: string,
  depuisIso: string,
  jusquaIso: string,
): Promise<Array<{ id?: string | null; status?: string | null; transparency?: string | null; eventType?: string | null; start?: { dateTime?: string | null; date?: string | null } | null; end?: { dateTime?: string | null; date?: string | null } | null }> | null> {
  try {
    const client = oauthClient()
    client.setCredentials({ refresh_token: refreshToken })
    const cal = google.calendar({ version: 'v3', auth: client })
    const tous: Awaited<ReturnType<typeof lireEvenementsGoogle>> = []
    let pageToken: string | undefined
    for (let i = 0; i < 4; i++) {
      const res = await cal.events.list({
        calendarId: 'primary', timeMin: depuisIso, timeMax: jusquaIso, singleEvents: true, orderBy: 'startTime',
        maxResults: 250, pageToken,
        fields: 'nextPageToken,items(id,status,transparency,eventType,start,end)',
      })
      tous!.push(...(res.data.items ?? []))
      pageToken = res.data.nextPageToken ?? undefined
      if (!pageToken) break
    }
    return tous
  } catch (e) {
    logger.warn('gcal.events.list_failed', {}, e)
    return null
  }
}
