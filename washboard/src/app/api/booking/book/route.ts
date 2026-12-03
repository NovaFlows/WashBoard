import { NextRequest, NextResponse } from 'next/server'
import { createCalendarEvent, getBusySlots } from '@/lib/googleCalendar'
import { logger } from '@/lib/logger'
import { rateLimit, cleanupRateLimit, clientIp } from '@/lib/rateLimit'
import { dateStrParis } from '@/lib/dateUtils'
import { refusAntiRobot, MESSAGE_REFUS_ROBOT } from '@/lib/antiRobot'
import { getT } from '@/lib/i18n/serveur'
import { z } from 'zod'

// Prise d'un appel de découverte avec l'équipe (page /booking), écrit dans l'agenda Google
// de l'équipe. Publique : bornée, vérifiée et limitée, sinon n'importe qui remplissait
// l'agenda de faux rendez-vous (audit Claude Security, 2026-11-30, F1).

// Les horaires proposés par la page : des heures pleines de 8h à 22h.
const HEURES = new Set(Array.from({ length: 15 }, (_, i) => `${String(8 + i).padStart(2, '0')}:00`))
const HORIZON_JOURS = 120

const Schema = z.object({
  dateStr:   z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  timeStr:   z.string().refine(h => HEURES.has(h)),
  firstname: z.string().trim().min(1).max(60),
  lastname:  z.string().trim().min(1).max(60),
  email:     z.string().trim().email().max(200),
  message:   z.string().max(1000).optional(),
  preuve_ouverture: z.string().max(200).optional(),
  preuve_humain:    z.string().max(4096).optional(),
})

export async function POST(req: NextRequest) {
  cleanupRateLimit()
  const ip = clientIp(req)
  const parIp = rateLimit(`decouverte:${ip}`, 3, 60 * 60_000)
  const global = rateLimit('decouverte:tous', 30, 24 * 60 * 60_000)
  if (!parIp.ok || !global.ok) {
    logger.warn('booking.book.rate_limited', { ip })
    return NextResponse.json(
      { error: 'Trop de demandes. Réessayez plus tard.' },
      { status: 429, headers: { 'Retry-After': String(Math.max(parIp.retryAfter, global.retryAfter)) } },
    )
  }

  const parsed = Schema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Missing fields' }, { status: 400 })
  const { dateStr, timeStr, firstname, lastname, email, message, preuve_ouverture, preuve_humain } = parsed.data

  if (await refusAntiRobot({ preuve_ouverture, preuve_humain }, ip, { route: 'booking.book' })) {
    return NextResponse.json({ error: (await getT())(MESSAGE_REFUS_ROBOT) }, { status: 403 })
  }

  // Un jour à venir, dans la fenêtre proposée.
  const aujourdHui = dateStrParis()
  const limite = new Date(`${aujourdHui}T12:00:00Z`)
  limite.setUTCDate(limite.getUTCDate() + HORIZON_JOURS)
  const heureParis = new Date().toLocaleTimeString('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  if (dateStr < aujourdHui || (dateStr === aujourdHui && timeStr <= heureParis) || dateStr > limite.toISOString().slice(0, 10)) {
    return NextResponse.json({ error: 'Date non disponible.' }, { status: 400 })
  }

  try {
    const busy = await getBusySlots(dateStr)
    if (busy.includes(timeStr)) {
      return NextResponse.json({ error: 'Ce créneau vient d\'être réservé. Veuillez en choisir un autre.' }, { status: 409 })
    }

    await createCalendarEvent({ dateStr, timeStr, firstname, lastname, email, message: message ?? '' })
    return NextResponse.json({ success: true })
  } catch (err) {
    logger.error('booking.book.failed', {}, err)
    return NextResponse.json({ error: 'Impossible de créer le rendez-vous.' }, { status: 500 })
  }
}
