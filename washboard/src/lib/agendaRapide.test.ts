import { describe, expect, it } from 'vitest'
import { agendaRapideOuvert } from './agendaRapide'

describe('agendaRapideOuvert', () => {
  it('seulement pour AutoNett', () => {
    expect(agendaRapideOuvert('autonettoyage')).toBe(true)
    expect(agendaRapideOuvert('kookii-clean')).toBe(false)
    expect(agendaRapideOuvert(null)).toBe(false)
    expect(agendaRapideOuvert(undefined)).toBe(false)
  })
})
