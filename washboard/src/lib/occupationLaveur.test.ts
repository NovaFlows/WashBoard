import { describe, it, expect } from 'vitest'
import { finDuRdv, seChevauchent } from './occupationLaveur'

describe('occupationLaveur', () => {
  const a = { scheduled_at: '2026-11-21T12:00:00.000Z', ends_at: '2026-11-21T13:00:00.000Z' }
  const ms = (iso: string) => new Date(iso).getTime()

  it('utilise ends_at quand il est renseigné', () => {
    expect(finDuRdv(a)).toBe(ms('2026-11-21T13:00:00.000Z'))
  })

  it('sans ends_at : durée du service (60 min par défaut)', () => {
    expect(finDuRdv({ scheduled_at: '2026-11-21T12:00:00.000Z' })).toBe(ms('2026-11-21T13:00:00.000Z'))
    expect(finDuRdv({ scheduled_at: '2026-11-21T12:00:00.000Z', services: { duration_minutes: 45 } })).toBe(ms('2026-11-21T12:45:00.000Z'))
    expect(finDuRdv({ scheduled_at: '2026-11-21T12:00:00.000Z', services: [{ duration_minutes: 30 }] })).toBe(ms('2026-11-21T12:30:00.000Z'))
  })

  it('ends_at illisible ou antérieur au début : retombe sur le calcul', () => {
    expect(finDuRdv({ scheduled_at: '2026-11-21T12:00:00.000Z', ends_at: 'pas une date', services: { duration_minutes: 45 } })).toBe(ms('2026-11-21T12:45:00.000Z'))
    expect(finDuRdv({ scheduled_at: '2026-11-21T12:00:00.000Z', ends_at: '2026-11-21T11:00:00.000Z', services: { duration_minutes: 45 } })).toBe(ms('2026-11-21T12:45:00.000Z'))
  })

  it('chevauchement : partiel oui, bout à bout non', () => {
    const b = { scheduled_at: '2026-11-21T12:30:00.000Z', ends_at: '2026-11-21T13:15:00.000Z' }
    const c = { scheduled_at: '2026-11-21T13:00:00.000Z', ends_at: '2026-11-21T14:00:00.000Z' }
    expect(seChevauchent(a, b)).toBe(true)
    expect(seChevauchent(b, a)).toBe(true)
    expect(seChevauchent(a, c)).toBe(false)
  })
})
