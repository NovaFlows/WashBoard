import { describe, it, expect } from 'vitest'
import { toDateStr, getMondayOf, formaterDate, formatHeure, formatHeureCompacte, minuitParisUTC, dateStrParis, FUSEAU } from './dateUtils'

describe('toDateStr', () => {
  it('formate en YYYY-MM-DD (timezone locale)', () => {
    expect(toDateStr(new Date(2026, 0, 5))).toBe('2026-01-05')
    expect(toDateStr(new Date(2026, 11, 31))).toBe('2026-12-31')
  })
  it('padde le mois et le jour sur 2 chiffres', () => {
    expect(toDateStr(new Date(2026, 2, 9))).toBe('2026-03-09')
  })
})

describe('getMondayOf', () => {
  it('retourne le lundi de la même semaine', () => {
    // 2026-07-01 est un mercredi — le lundi est le 29 juin
    const wed = new Date(2026, 6, 1)
    const mon = getMondayOf(wed)
    expect(toDateStr(mon)).toBe('2026-06-29')
  })
  it('retourne le lundi si on est déjà lundi', () => {
    const mon = new Date(2026, 6, 6) // lundi
    expect(toDateStr(getMondayOf(mon))).toBe('2026-07-06')
  })
  it('traite le dimanche comme fin de semaine (renvoie le lundi précédent)', () => {
    const sun = new Date(2026, 6, 5) // dimanche
    expect(toDateStr(getMondayOf(sun))).toBe('2026-06-29')
  })
  it('reset les heures à minuit', () => {
    const d = new Date(2026, 6, 1, 15, 30, 0)
    const mon = getMondayOf(d)
    expect(mon.getHours()).toBe(0)
    expect(mon.getMinutes()).toBe(0)
  })
})

describe('formatHeureCompacte', () => {
  // Ce format existe pour tenir dans une case du calendrier sur téléphone,
  // où « 08:00 » se coupait en « 08:… ».
  //
  // Les heures sont écrites avec leur décalage (+02:00, heure d'été de Paris)
  // et non via `new Date(2026, 8, 4, 8, 0)`. Ce constructeur lit l'heure de la
  // MACHINE : sur la CI, en UTC, il fabriquait 8 h UTC — soit 10 h à Paris.
  // Les anciens tests passaient seulement parce que le formateur lisait, lui
  // aussi, l'heure de la machine : les deux erreurs s'annulaient et masquaient
  // le bug de fuseau pendant quatre mois.
  it('retire le zéro de tête et les minutes rondes', () => {
    expect(formatHeureCompacte(new Date('2026-09-04T08:00:00+02:00'))).toBe('8h')
    expect(formatHeureCompacte(new Date('2026-09-04T14:00:00+02:00'))).toBe('14h')
  })

  it('garde les minutes quand il y en a, sur deux chiffres', () => {
    expect(formatHeureCompacte(new Date('2026-09-04T08:30:00+02:00'))).toBe('8h30')
    expect(formatHeureCompacte(new Date('2026-09-04T09:05:00+02:00'))).toBe('9h05')
  })

  it('reste plus court que le format long, ce qui est toute sa raison d’être', () => {
    const d = new Date('2026-09-04T08:00:00+02:00')
    expect(formatHeureCompacte(d).length).toBeLessThan(formatHeure(d).length)
  })
})

describe('minuitParisUTC', () => {
  it('heure d’été (CEST, UTC+2)', () => {
    expect(minuitParisUTC('2026-09-21').toISOString()).toBe('2026-09-20T22:00:00.000Z')
  })

  it('heure d’hiver (CET, UTC+1)', () => {
    expect(minuitParisUTC('2026-01-15').toISOString()).toBe('2026-01-14T23:00:00.000Z')
  })

  it('reste juste le jour même du passage à l’heure d’été (29 mars 2026)', () => {
    const u = minuitParisUTC('2026-03-29')
    expect(u.toLocaleString('en-CA', { timeZone: FUSEAU, hour12: false })).toContain('2026-03-29')
  })

  it('reste juste le jour même du passage à l’heure d’hiver (25 octobre 2026)', () => {
    const u = minuitParisUTC('2026-10-25')
    expect(u.toLocaleString('en-CA', { timeZone: FUSEAU, hour12: false })).toContain('2026-10-25')
  })

  it('vaut exactement 24 h avant le minuit du lendemain, même à cheval sur un changement d’heure', () => {
    // Le 29/03 fait 23h à Paris (l'horloge saute de 2h à 3h) : les deux
    // instants UTC ne peuvent donc PAS être espacés de 24h ce jour-là.
    const a = minuitParisUTC('2026-03-30').getTime()
    const b = minuitParisUTC('2026-03-31').getTime()
    expect(b - a).toBe(24 * 60 * 60_000)
  })
})

// Les écritures à la main remplacées par `dateStrParis` (suiviAppels, paiementsLaveurs, resumeLaveurs, surcapacite,
// plan, listeFactures, rappelTerminer, booking-availability, bookings, bookings/jour, bookings/[id]/pdf) étaient toutes
// `d.toLocaleDateString('en-CA', { timeZone: fuseau })`. Ce test fige l'équivalence exacte, pour Paris comme pour
// les fuseaux d'outre-mer, y compris autour des changements d'heure et de minuit.
describe('dateStrParis', () => {
  const FUSEAUX = ['Europe/Paris', 'America/Cayenne', 'America/Martinique', 'Indian/Reunion', 'Pacific/Tahiti', 'Pacific/Noumea', 'UTC']
  const ancien = (d: Date, fuseau: string) => d.toLocaleDateString('en-CA', { timeZone: fuseau })

  it('rend le jour AAAA-MM-JJ du fuseau, identique à l\'ancienne écriture, sur deux ans', () => {
    const debut = Date.UTC(2026, 0, 1)
    const fin = Date.UTC(2028, 0, 1)
    let n = 0
    for (let t = debut; t < fin; t += 6 * 3_600_000 + 13 * 60_000 + 17_000) {
      const d = new Date(t)
      for (const fuseau of FUSEAUX) expect(dateStrParis(d, fuseau)).toBe(ancien(d, fuseau))
      n++
    }
    expect(n).toBeGreaterThan(2_500)
  }, 30_000)

  it('identique autour de minuit et des changements d\'heure de Paris', () => {
    const bords = ['2026-03-28T22:59:59Z', '2026-03-28T23:00:00Z', '2026-03-29T00:59:59Z', '2026-03-29T01:00:00Z',
      '2026-10-24T21:59:59Z', '2026-10-24T22:00:00Z', '2026-10-25T00:59:59Z', '2026-10-25T01:00:00Z',
      '2026-12-31T22:59:59.999Z', '2026-12-31T23:00:00Z', '2027-02-28T23:00:00Z', '2028-02-29T22:59:59Z']
    for (const iso of bords) {
      const d = new Date(iso)
      for (const fuseau of FUSEAUX) expect(dateStrParis(d, fuseau)).toBe(ancien(d, fuseau))
    }
    expect(dateStrParis(new Date('2026-12-31T23:00:00Z'))).toBe('2027-01-01')
    expect(dateStrParis(new Date('2026-12-31T22:59:59Z'))).toBe('2026-12-31')
  })

  it('Paris par défaut', () => {
    const d = new Date('2026-07-14T22:30:00Z')
    expect(dateStrParis(d)).toBe(ancien(d, 'Europe/Paris'))
    expect(dateStrParis(d)).toBe('2026-07-15')
  })

  it('date illisible : même résultat que l\'ancienne écriture (aucune exception)', () => {
    const d = new Date('pas une date')
    expect(dateStrParis(d)).toBe(ancien(d, 'Europe/Paris'))
    expect(dateStrParis(d, 'America/Cayenne')).toBe(ancien(d, 'America/Cayenne'))
  })
})

describe('formaterDate', () => {
  // Une année de visites, au pas de 21 h 07 : traverse les deux changements d'heure et tous les minuits.
  const instants = Array.from({ length: 420 }, (_, i) => new Date(Date.UTC(2026, 0, 1) + i * (21 * 60 + 7) * 60_000))

  it('écrit exactement ce que toLocaleDateString / toLocaleTimeString écrivaient', () => {
    for (const timeZone of ['Europe/Paris', 'America/Cayenne', 'Pacific/Noumea', 'UTC']) {
      for (const d of instants) {
        expect(formaterDate(d, 'fr-CA', { timeZone })).toBe(d.toLocaleDateString('fr-CA', { timeZone }))
        expect(dateStrParis(d, timeZone)).toBe(d.toLocaleDateString('en-CA', { timeZone }))
        expect(formatHeure(d, timeZone)).toBe(d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone }))
      }
    }
    for (const loc of ['fr-FR', 'en-GB', 'es-ES', 'de-DE']) {
      const options = { day: 'numeric', month: 'short', timeZone: 'Europe/Paris' } as const
      for (const d of instants.slice(0, 300)) expect(formaterDate(d, loc, options)).toBe(d.toLocaleDateString(loc, options))
    }
  })

  it('garde le texte « Invalid Date » au lieu de lever une erreur', () => {
    expect(formaterDate('pas une date', 'fr-FR', { timeZone: 'UTC' })).toBe('Invalid Date')
    expect(formatHeure(new Date(NaN))).toBe('Invalid Date')
    expect(dateStrParis(new Date(NaN))).toBe('Invalid Date')
  })
})
