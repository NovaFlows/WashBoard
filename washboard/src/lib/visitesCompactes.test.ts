import { describe, expect, it } from 'vitest'
import { compacterVisites, lireVisites } from './visitesCompactes'
import {
  buildDeviceBreakdown, buildDeviceConversionBreakdown, buildFunnelSummary, buildReferrerBreakdown,
  buildReferrerConversionBreakdown, buildVisitTimingBreakdown, countDistinctSessions, restrictToSessionsReaching,
} from './funnelStats'
import { evenementsDansLaPeriode, serieVisites } from './chiffresAcquisition'
import { sourcesVolumeConversion, traficDansLeTemps } from './graphiquesCrm'
import type { PeriodeChiffres } from './chiffresPeriode'

const ETAPES = ['prestation', 'options', 'creneau', 'coordonnees', 'confirmation'] as const
const SOURCES = [null, 'instagram.com', 'l.instagram.com', 'www.google.com', 'tiktok.com', 'autre-site.fr']
const APPAREILS = ['mobile', 'desktop', 'tablet', null] as const

/** Hasard reproductible. */
function hasard(graine: number) {
  let x = graine
  return () => { x = (x * 1103515245 + 12345) % 2147483648; return x / 2147483648 }
}

/** Une année de visites comme en base : triées, millisecondes comprises, avec des instants collés à minuit (Paris), des
 *  sessions à cheval sur deux jours et des événements dans la même seconde. */
function annee(n: number) {
  const h = hasard(7)
  const debut = Date.UTC(2025, 11, 20)
  const lignes = Array.from({ length: n }, (_, i) => {
    const minuit = i % 40 === 0
    const t = minuit
      ? Date.UTC(2026, Math.floor(h() * 12), 1 + Math.floor(h() * 28), 22 + Math.floor(h() * 2)) + [-1, 0, 1, 999][i % 4]
      : debut + Math.floor(h() * 366 * 86_400_000)
    return {
      step: ETAPES[Math.floor(h() * h() * 5)], session_id: `session-${Math.floor(h() * n / 3)}`,
      created_at: new Date(t).toISOString(), referrer_host: SOURCES[Math.floor(h() * 6)], device: APPAREILS[Math.floor(h() * 4)],
    }
  })
  return lignes.sort((a, b) => a.created_at.localeCompare(b.created_at))
}

const brutes = annee(6000)
const relues = lireVisites(compacterVisites(brutes))

describe('visitesCompactes', () => {
  it('rend les mêmes lignes, dans le même ordre', () => {
    expect(relues).toHaveLength(brutes.length)
    relues.forEach((v, i) => {
      const b = brutes[i]
      expect([v.step, v.referrer_host, v.device, v.created_at]).toEqual([b.step, b.referrer_host, b.device, Math.floor(Date.parse(b.created_at) / 1000) * 1000])
    })
    expect(new Set(relues.map(v => v.session_id)).size).toBe(new Set(brutes.map(v => v.session_id)).size)
  })

  it('donne exactement les mêmes chiffres, sur toutes les périodes', () => {
    const periodes: PeriodeChiffres[] = [
      ...Array.from({ length: 12 }, (_, m) => ({ type: 'mois' as const, ref: `2026-${String(m + 1).padStart(2, '0')}-10` })),
      ...['2026-03-29', '2026-10-25', '2026-01-01', '2026-07-14'].flatMap(ref => [{ type: 'jour' as const, ref }, { type: 'semaine' as const, ref }]),
      { type: 'annee', ref: '2026-06-01' }, { type: 'annee', ref: '2025-06-01' },
    ]
    const tout = (evenements: typeof brutes | typeof relues, p: PeriodeChiffres) => {
      const dedans = evenementsDansLaPeriode<(typeof evenements)[number]>(evenements, p)
      const r = restrictToSessionsReaching(dedans, 'prestation')
      return {
        n: dedans.length, sessions: countDistinctSessions(r), entonnoir: buildFunnelSummary(r), sources: buildReferrerBreakdown(r),
        conversions: buildReferrerConversionBreakdown(r), appareils: buildDeviceBreakdown(r), parAppareil: buildDeviceConversionBreakdown(r),
        horaires: buildVisitTimingBreakdown(r), serie: serieVisites(p, r, Date.UTC(2026, 11, 20)), nuage: sourcesVolumeConversion(r, 'autre-site.fr'),
        frise: traficDansLeTemps(r, new Date(2026, 0, 1), new Date(2027, 0, 1)),
      }
    }
    for (const p of periodes) expect(tout(relues, p), `${p.type} ${p.ref}`).toEqual(tout(brutes, p))
  })

  it('écarte les dates illisibles et accepte une liste vide', () => {
    expect(lireVisites(compacterVisites([]))).toEqual([])
    const [seule] = lireVisites(compacterVisites([{ step: 'options', session_id: 'a', created_at: 'illisible' }, { step: 'prestation', session_id: 'b', created_at: '2026-05-01T10:00:00Z' }]))
    expect(seule).toEqual({ step: 'prestation', session_id: '0', created_at: Date.UTC(2026, 4, 1, 10), referrer_host: null, device: null })
  })

  it('pèse au moins dix fois moins que les lignes brutes', () => {
    expect(JSON.stringify(compacterVisites(brutes)).length * 10).toBeLessThan(JSON.stringify(brutes).length)
  })
})
