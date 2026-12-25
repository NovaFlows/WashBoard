import { describe, it, expect } from 'vitest'
import { ficheDuLien, lienAvisDeFiche, lienAvisReconnu } from './lienAvis'

const ID = 'ChIJ3ZJDzvYZ2EURMjh3k2Dj7jQ'

describe('lien d’avis', () => {
  it('se fabrique depuis la fiche, et se relit', () => {
    expect(lienAvisDeFiche(ID)).toBe(`https://search.google.com/local/writereview?placeid=${ID}`)
    expect(ficheDuLien(lienAvisDeFiche(ID))).toBe(ID)
  })

  it.each([null, undefined, '', 'https://g.page/r/CTI4d5Ng4-40EAE/review'])('lien collé (%s) : pas de fiche connue', l => {
    expect(ficheDuLien(l)).toBeNull()
  })

  it.each([
    lienAvisDeFiche(ID), 'https://g.page/r/CTI4d5Ng4-40EAE/review', 'https://maps.app.goo.gl/WV2PyTvF29qaKGRs6?g_st=ic',
    'https://share.google/uDYKBy5ZhV7VSw4je', 'https://www.google.fr/maps/place/X', 'https://maps.google.com/?cid=12',
  ])('reconnaît %s', l => expect(lienAvisReconnu(l)).toBe(true))

  // Le premier est le lien cassé d'un vrai laveur (2026-12-24) : accepté sans un mot, il menait à une page d'erreur.
  it.each([`https://google.com/${ID}`, 'https://www.google.fr', 'https://www.google.com/', 'https://exemple.fr/avis', 'http://g.page/r/abc', 'https://google.com.pirate.fr/maps/x', 'pas un lien'])('ne reconnaît pas %s', l => {
    expect(lienAvisReconnu(l)).toBe(false)
  })
})
