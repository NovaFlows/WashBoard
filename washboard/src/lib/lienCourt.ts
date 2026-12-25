import { slugValide } from '@/lib/slug'
import { TRAFFIC_SOURCES, type TrafficSourceKey } from '@/lib/trafficSources'

// Lien court de réservation : `washboard.fr/<slug>` envoie vers `/book/<slug>` en ajoutant lui-même `?utm_source=<réseau>`, pour que le
// laveur mette le MÊME lien partout (bio Instagram, TikTok, Facebook…) sans lien long, et que Chiffres sache d'où vient chaque client
// (décidé avec Alexandre le 2026-12-15). Le suivi existant (lib/funnelTracking.ts) lit déjà `utm_source` : rien d'autre ne change.
//
// Le réseau est reconnu au navigateur intégré de l'appli qui ouvre le lien (Instagram, TikTok et Facebook s'y annoncent), puis à la page
// d'origine si le navigateur la donne. Sinon : aucune source ajoutée, comme un accès direct. On ne devine jamais.

/** Ouvert à tous les laveurs à 15 h (heure de Paris) le 2026-12-15, heure de l'annonce (Alexandre). Avant : AutoNett seulement, pour l'essayer. */
export const LIEN_COURT_OUVERT_A_TOUS_A = Date.parse('2026-12-15T14:00:00Z')
const LIEN_COURT_COMPTES_TEST = ['autonettoyage']

export function lienCourtOuvert(slug: string, maintenant: number = Date.now()): boolean {
  return slugValide(slug) && (maintenant >= LIEN_COURT_OUVERT_A_TOUS_A || LIEN_COURT_COMPTES_TEST.includes(slug))
}

const NAVIGATEURS_INTEGRES: [RegExp, TrafficSourceKey][] = [
  [/Instagram/i, 'instagram'],
  [/musical_ly|BytedanceWebview|TikTok|trill/i, 'tiktok'],
  [/FBAN|FBAV|FB_IAB|FBIOS/i, 'facebook'],
]

const HOTES_ORIGINE: [RegExp, TrafficSourceKey][] = [
  [/(^|\.)instagram\.com$/, 'instagram'],
  [/(^|\.)tiktok\.com$/, 'tiktok'],
  [/(^|\.)(facebook\.com|fb\.com|fb\.me)$/, 'facebook'],
  [/(^|\.)google\.[a-z.]+$/, 'google'],
]

export function sourceDuVisiteur({ userAgent, referer }: { userAgent?: string | null; referer?: string | null }): TrafficSourceKey | null {
  for (const [motif, source] of NAVIGATEURS_INTEGRES) if (userAgent && motif.test(userAgent)) return source
  if (referer) {
    let hote = ''
    try { hote = new URL(referer).hostname.toLowerCase() } catch { /* origine illisible : pas de source */ }
    for (const [motif, source] of HOTES_ORIGINE) if (hote && motif.test(hote)) return source
  }
  return null
}

/** Adresse de la page de réservation : les paramètres déjà présents sont gardés tels quels (un lien qui porte déjà son `utm_source` prime sur la détection). */
export function adresseDestination(slug: string, source: TrafficSourceKey | null, recus: Record<string, string | string[] | undefined> = {}): string {
  const q = new URLSearchParams()
  for (const [cle, valeur] of Object.entries(recus)) {
    const v = Array.isArray(valeur) ? valeur[0] : valeur
    if (v !== undefined) q.set(cle, v)
  }
  const connue = TRAFFIC_SOURCES.some(s => s.key === source)
  if (source && connue && !q.has('utm_source')) q.set('utm_source', source)
  const suite = q.toString()
  return `/book/${slug}${suite ? `?${suite}` : ''}`
}

/** Clé de l'appareil : l'annonce du lien court a été vue. */
export const CLE_LIEN_COURT_VUE = 'wb-nouveaute-lien-court'
