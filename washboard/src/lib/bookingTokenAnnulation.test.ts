import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { genererJetonAnnulation, genererJetonReservation, jetonAnnulationValide, jetonValide, lienAnnulation } from './bookingToken'

const ID = '3f2b8c1e-7a44-4a56-9d0e-0a1b2c3d4e5f'

describe('jeton d’annulation', () => {
  const avant = process.env.BOOKING_LINK_SECRET
  beforeEach(() => { process.env.BOOKING_LINK_SECRET = 'secret-de-test' })
  afterEach(() => { process.env.BOOKING_LINK_SECRET = avant })

  it('valide pour sa réservation, refusé pour une autre', () => {
    const j = genererJetonAnnulation(ID)
    expect(jetonAnnulationValide(ID, j)).toBe(true)
    expect(jetonAnnulationValide('3f2b8c1e-7a44-4a56-9d0e-000000000000', j)).toBe(false)
  })
  it('le jeton du PDF n’ouvre pas l’annulation, et inversement', () => {
    expect(jetonAnnulationValide(ID, genererJetonReservation(ID))).toBe(false)
    expect(jetonValide(ID, genererJetonAnnulation(ID))).toBe(false)
  })
  it('refuse un jeton vide ou tronqué', () => {
    expect(jetonAnnulationValide(ID, '')).toBe(false)
    expect(jetonAnnulationValide(ID, null)).toBe(false)
    expect(jetonAnnulationValide(ID, genererJetonAnnulation(ID)!.slice(0, 10))).toBe(false)
  })
  it('lien complet vers la page d’annulation ; sans clé, pas de lien', () => {
    expect(lienAnnulation(ID, 'https://www.washboard.fr/')).toBe(`https://www.washboard.fr/annuler/${ID}?j=${genererJetonAnnulation(ID)}`)
    delete process.env.BOOKING_LINK_SECRET
    expect(lienAnnulation(ID, 'https://www.washboard.fr')).toBeNull()
  })
})
