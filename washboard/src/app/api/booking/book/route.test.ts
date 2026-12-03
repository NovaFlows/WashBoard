import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

vi.mock('@/lib/googleCalendar', () => ({
  getBusySlots: vi.fn(async () => []),
  createCalendarEvent: vi.fn(async () => {}),
}))
const { createCalendarEvent } = vi.mocked(await import('@/lib/googleCalendar'))
const { POST } = await import('./route')
const { jetonOuverture } = await import('@/lib/antiRobot')

let n = 0
function requete(body: unknown, ip = `10.1.0.${++n % 250}`) {
  return new Request('https://www.washboard.fr/api/booking/book', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': ip },
    body: JSON.stringify(body),
  }) as unknown as Parameters<typeof POST>[0]
}
const base = { dateStr: '2026-09-15', timeStr: '10:00', firstname: 'Jean', lastname: 'Test', email: 'jean@test.fr' }
// Formulaire ouvert il y a une minute (lib/antiRobot.ts) : calculé après le gel de l'horloge.
let valide: typeof base & { preuve_ouverture?: string }

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-09-09T09:00:00Z'))
  // Clés fixées : sans elles, le résultat dépendrait de l'environnement (le build Vercel a les vraies).
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'secret-de-test')
  vi.stubEnv('TURNSTILE_SECRET_KEY', '')
  valide = { ...base, preuve_ouverture: jetonOuverture(Date.now() - 60_000, { SUPABASE_SERVICE_ROLE_KEY: 'secret-de-test' })! }
  createCalendarEvent.mockClear()
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllEnvs() })

describe('POST /api/booking/book (F1)', () => {
  it('accepte un rendez-vous valide', async () => {
    expect((await POST(requete(valide))).status).toBe(200)
    expect(createCalendarEvent).toHaveBeenCalledOnce()
  })

  it('refuse une heure hors de la grille proposée', async () => {
    expect((await POST(requete({ ...valide, timeStr: '08:15' }))).status).toBe(400)
    expect((await POST(requete({ ...valide, timeStr: '03:00' }))).status).toBe(400)
  })

  it('refuse une date passée ou trop lointaine', async () => {
    expect((await POST(requete({ ...valide, dateStr: '2026-09-01' }))).status).toBe(400)
    expect((await POST(requete({ ...valide, dateStr: '2027-09-01' }))).status).toBe(400)
  })

  it('refuse un email invalide et un message trop long', async () => {
    expect((await POST(requete({ ...valide, email: 'pas-un-email' }))).status).toBe(400)
    expect((await POST(requete({ ...valide, message: 'x'.repeat(1001) }))).status).toBe(400)
  })

  it('limite les demandes répétées d’une même adresse IP', async () => {
    const statuts = []
    for (let i = 0; i < 4; i++) statuts.push((await POST(requete(valide, '10.9.9.9'))).status)
    expect(statuts).toEqual([200, 200, 200, 429])
  })
})

describe('POST /api/booking/book — anti-robots', () => {
  it('refuse sans preuve d’ouverture ou trop vite, accepte après 3 s', async () => {
    expect((await POST(requete(base))).status).toBe(403)
    expect((await POST(requete({ ...base, preuve_ouverture: jetonOuverture(Date.now() - 500) }))).status).toBe(403)
    expect(createCalendarEvent).not.toHaveBeenCalled()
    expect((await POST(requete({ ...base, preuve_ouverture: jetonOuverture(Date.now() - 30_000) }))).status).toBe(200)
    expect(createCalendarEvent).toHaveBeenCalledOnce()
  })
})
