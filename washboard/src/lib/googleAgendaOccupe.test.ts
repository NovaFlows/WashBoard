import { describe, it, expect } from 'vitest'
import { blocagesDepuisEvenements, lectureGoogleOuverte, type EvenementGoogle } from './googleAgendaOccupe'

const P = 'Europe/Paris'
const ev = (debut: string, fin: string, plus: Partial<EvenementGoogle> = {}): EvenementGoogle => ({ id: 'e', start: { dateTime: debut }, end: { dateTime: fin }, ...plus })

describe('blocagesDepuisEvenements', () => {
  it('un rendez-vous médical bloque sa plage, en heure locale', () => {
    // 14h-15h à Paris en décembre = 13h-14h UTC
    const r = blocagesDepuisEvenements([ev('2026-12-17T14:00:00+01:00', '2026-12-17T15:00:00+01:00')], P)
    expect(r).toEqual([{ start_date: '2026-12-17', end_date: '2026-12-17', start_time: '14:00', end_time: '15:00', team_members_off: 1 }])
  })

  it('lit l’heure locale du laveur même si Google donne de l’UTC', () => {
    const r = blocagesDepuisEvenements([ev('2026-12-17T13:00:00Z', '2026-12-17T14:00:00Z')], P)
    expect(r[0]).toMatchObject({ start_date: '2026-12-17', start_time: '14:00', end_time: '15:00' })
  })

  it('ignore les événements « disponible », annulés et sur toute la journée', () => {
    const r = blocagesDepuisEvenements([
      ev('2026-12-17T14:00:00+01:00', '2026-12-17T15:00:00+01:00', { transparency: 'transparent' }),
      ev('2026-12-17T14:00:00+01:00', '2026-12-17T15:00:00+01:00', { status: 'cancelled' }),
      { id: 'j', start: { date: '2026-12-18' }, end: { date: '2026-12-19' } },
      ev('2026-12-17T00:00:00+01:00', '2026-12-17T23:00:00+01:00', { eventType: 'birthday' }),
    ], P)
    expect(r).toEqual([])
  })

  it('ignore les rendez-vous créés par WashBoard (déjà des réservations)', () => {
    const r = blocagesDepuisEvenements([ev('2026-12-17T14:00:00+01:00', '2026-12-17T15:00:00+01:00', { id: 'wb1' })], P, new Set(['wb1']))
    expect(r).toEqual([])
  })

  it('découpe un événement sur plusieurs jours', () => {
    const r = blocagesDepuisEvenements([ev('2026-12-17T20:00:00+01:00', '2026-12-19T09:00:00+01:00')], P)
    expect(r.map(x => [x.start_date, x.start_time, x.end_time])).toEqual([
      ['2026-12-17', '20:00', '24:00'], ['2026-12-18', '00:00', '24:00'], ['2026-12-19', '00:00', '09:00'],
    ])
  })

  it('un événement qui finit à minuit pile ne déborde pas sur le jour suivant', () => {
    const r = blocagesDepuisEvenements([ev('2026-12-17T22:00:00+01:00', '2026-12-18T00:00:00+01:00')], P)
    expect(r).toHaveLength(1)
    expect(r[0]).toMatchObject({ start_date: '2026-12-17', start_time: '22:00', end_time: '24:00' })
  })

  it('ne garde ni titre ni lieu', () => {
    const r = blocagesDepuisEvenements([{ ...ev('2026-12-17T14:00:00+01:00', '2026-12-17T15:00:00+01:00'), summary: 'Dr X', location: 'Cabinet' } as EvenementGoogle], P)
    expect(JSON.stringify(r)).not.toMatch(/Dr X|Cabinet/)
  })

  it('ignore un événement aux heures illisibles', () => {
    expect(blocagesDepuisEvenements([ev('nimporte', 'quoi')], P)).toEqual([])
  })
})

describe('lectureGoogleOuverte', () => {
  it('ouverte à AutoNett seul', () => {
    expect(lectureGoogleOuverte('autonettoyage')).toBe(true)
    expect(lectureGoogleOuverte('kookii-clean')).toBe(false)
    expect(lectureGoogleOuverte(null)).toBe(false)
  })
})
