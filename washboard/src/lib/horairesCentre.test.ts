import { describe, expect, it } from 'vitest'
import { aSesHoraires, plagesGenerales, plagesPourLieu, plagesPropres } from './horairesCentre'

const general = { day_of_week: 1, start_time: '08:00', end_time: '18:00', centre_id: null }
const generalSansColonne = { day_of_week: 2, start_time: '08:00', end_time: '18:00', centre_id: undefined }
const nord = { day_of_week: 6, start_time: '09:00', end_time: '12:00', centre_id: 'nord' }
const sud = { day_of_week: 3, start_time: '14:00', end_time: '19:00', centre_id: 'sud' }

describe('horaires par centre', () => {
  it('sans plage rattachée à un centre, tout le monde suit les horaires généraux (comptes d’avant la colonne)', () => {
    const plages = [general, generalSansColonne]
    expect(plagesPourLieu(plages, null)).toEqual(plages)
    expect(plagesPourLieu(plages, 'nord')).toEqual(plages)
    expect(plagesPourLieu(plages, undefined)).toEqual(plages)
  })

  it('un centre qui a ses plages ne suit plus que les siennes ; les autres lieux gardent les généraux', () => {
    const plages = [general, nord, sud]
    expect(plagesPourLieu(plages, 'nord')).toEqual([nord])
    expect(plagesPourLieu(plages, 'sud')).toEqual([sud])
    expect(plagesPourLieu(plages, null)).toEqual([general])
    expect(plagesPourLieu(plages, 'est')).toEqual([general])
  })

  it('un centre sans identifiant suit les horaires généraux', () => {
    expect(plagesPourLieu([general, nord], '')).toEqual([general])
  })

  it('les plages d’un centre ne sont jamais mêlées aux générales', () => {
    const plages = [general, nord]
    expect(plagesGenerales(plages)).toEqual([general])
    expect(plagesPropres(plages, 'nord')).toEqual([nord])
    expect(aSesHoraires(plages, 'nord')).toBe(true)
    expect(aSesHoraires(plages, 'sud')).toBe(false)
    expect(aSesHoraires(plages, null)).toBe(false)
  })
})
