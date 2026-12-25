import { describe, it, expect } from 'vitest'
import { lienAvisDeFiche } from './lienAvis'
import { lienAvisPourSms } from './lienAvisSms'

describe('lienAvisPourSms', () => {
  // Codes identiques aux liens que Google avait donnés à ces deux laveurs.
  it.each([
    ['ChIJ3ZJDzvYZ2EURMjh3k2Dj7jQ', 'https://g.page/r/CTI4d5Ng4-40EAE/review'],
    ['ChIJbUkk4Y64ToQRu2UJ0AhwhGU', 'https://g.page/r/CbtlCdAIcIRlEAE/review'],
  ])('%s : forme courte', (fiche, court) => {
    expect(lienAvisPourSms(lienAvisDeFiche(fiche))).toBe(court)
  })

  it.each(['https://g.page/r/abc/review', 'https://maps.app.goo.gl/x', lienAvisDeFiche('GhIJQWDl0CIeQUARxks3icF8U8A'), lienAvisDeFiche('court')])('%s : inchangé', lien => {
    expect(lienAvisPourSms(lien)).toBe(lien)
  })

  it('le SMS type tient en un seul message', () => {
    const texte = `Bonjour Alexandrine, ici Automaclean Nettoyage. Merci pour votre confiance ! Un avis nous aiderait beaucoup : ${lienAvisPourSms(lienAvisDeFiche('ChIJ3ZJDzvYZ2EURMjh3k2Dj7jQ'))}`
    expect(texte.length).toBeLessThanOrEqual(160)
  })
})
