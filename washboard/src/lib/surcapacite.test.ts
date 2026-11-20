import { describe, it, expect } from 'vitest'
import { rdvEnSurcapacite } from './surcapacite'

const rdv = (id: string, debut: string, fin: string, status = 'confirmed') => ({ id, status, scheduled_at: debut, ends_at: fin })
const jour = '2026-11-21'
const h = (hhmm: string) => `${jour}T${hhmm}:00.000Z`

describe('rdvEnSurcapacite', () => {
  it('un seul laveur : deux rendez-vous qui se chevauchent sont signalés', () => {
    const r = rdvEnSurcapacite([rdv('a', h('12:00'), h('13:00')), rdv('b', h('12:30'), h('13:15'))], () => 1)
    expect([...r].sort()).toEqual(['a', 'b'])
  })

  it('deux laveurs : le même chevauchement est permis', () => {
    expect(rdvEnSurcapacite([rdv('a', h('12:00'), h('13:00')), rdv('b', h('12:30'), h('13:15'))], () => 2).size).toBe(0)
  })

  it('deux laveurs, trois rendez-vous simultanés : les trois sont signalés', () => {
    const r = rdvEnSurcapacite([rdv('a', h('12:00'), h('13:00')), rdv('b', h('12:10'), h('13:00')), rdv('c', h('12:20'), h('13:00'))], () => 2)
    expect([...r].sort()).toEqual(['a', 'b', 'c'])
  })

  it('bout à bout : pas de chevauchement', () => {
    expect(rdvEnSurcapacite([rdv('a', h('12:00'), h('13:00')), rdv('b', h('13:00'), h('14:00'))], () => 1).size).toBe(0)
  })

  it('un rendez-vous annulé ne compte pas', () => {
    expect(rdvEnSurcapacite([rdv('a', h('12:00'), h('13:00')), rdv('b', h('12:30'), h('13:15'), 'cancelled')], () => 1).size).toBe(0)
  })

  it('seuls les rendez-vous du moment gênant sont signalés, pas ceux de la journée entière', () => {
    const r = rdvEnSurcapacite([
      rdv('a', h('09:00'), h('10:00')),
      rdv('b', h('12:00'), h('13:00')), rdv('c', h('12:30'), h('13:15')),
      rdv('d', h('18:00'), h('19:00')),
    ], () => 1)
    expect([...r].sort()).toEqual(['b', 'c'])
  })

  it('capacité nulle (journée de congé) : au moins 1 retenu, pas de faux signal sur un rendez-vous seul', () => {
    expect(rdvEnSurcapacite([rdv('a', h('12:00'), h('13:00'))], () => 0).size).toBe(0)
  })

  it('rendez-vous sans durée connue : calculé comme l’agenda (60 min par défaut)', () => {
    const r = rdvEnSurcapacite([
      { id: 'a', status: 'confirmed', scheduled_at: h('12:00') },
      { id: 'b', status: 'confirmed', scheduled_at: h('12:30') },
    ], () => 1)
    expect(r.size).toBe(2)
  })
})
