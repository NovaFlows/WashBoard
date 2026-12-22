import type { Device, FunnelStep } from './funnelTracking'

// Les visites d'une année (jusqu'à 33 000 lignes chez un laveur) envoyées au navigateur de Chiffres et du CRM.
//
// Telles quelles, elles pesaient 2 Mo : un identifiant de 36 caractères par ligne, répété, et chaque nom de champ. Ici
// les mêmes lignes, dans le même ordre, tiennent en quelques chaînes de texte. Le navigateur retrouve exactement les mêmes
// événements : les calculs, et donc les chiffres affichés, ne changent pas.

/** `created_at` en millisecondes, `session_id` remplacé par un numéro : il ne sert qu'à reconnaître une même visite. */
export type Visite = {
  step: FunnelStep
  session_id: string
  created_at: number
  referrer_host: string | null
  device: Device | null
}

type VisiteBrute = {
  step: string
  session_id: string
  created_at: string
  referrer_host?: string | null
  device?: string | null
}

export type VisitesCompactes = {
  /** Secondes depuis l'événement précédent (depuis 1970 pour le premier), en base 36. */
  instants: string
  /** Numéro de la visite, en base 36. */
  sessions: string
  /** Un caractère par événement : rang dans `listeEtapes` / `listeAppareils`. */
  etapes: string
  appareils: string
  /** Rang dans `listeSources`, en base 36. */
  sources: string
  listeEtapes: string[]
  listeAppareils: (string | null)[]
  listeSources: (string | null)[]
}

/** Ce que la page a lu. `incompletes` : la lecture s'est arrêtée en route, l'écran le dit. */
export type LectureVisites = { visites: VisitesCompactes; incompletes: boolean }

function rangs<T>() {
  const liste: T[] = []
  const connus = new Map<T, number>()
  return {
    liste,
    de(v: T): string {
      let r = connus.get(v)
      if (r === undefined) { r = liste.length; connus.set(v, r); liste.push(v) }
      return r.toString(36)
    },
  }
}

export function compacterVisites(evenements: readonly VisiteBrute[]): VisitesCompactes {
  const etapes = rangs<string>(), appareils = rangs<string | null>(), sources = rangs<string | null>(), sessions = rangs<string>()
  const i: string[] = [], s: string[] = [], r: string[] = []
  let e = '', a = '', precedent = 0
  for (const v of evenements) {
    // À la seconde : aucune période ne commence ni ne finit en cours de seconde. Une date illisible n'entre dans aucun calcul.
    const seconde = Math.floor(new Date(v.created_at).getTime() / 1000)
    if (!Number.isFinite(seconde)) continue
    i.push((seconde - precedent).toString(36))
    precedent = seconde
    s.push(sessions.de(v.session_id))
    e += etapes.de(v.step)
    a += appareils.de(v.device ?? null)
    r.push(sources.de(v.referrer_host ?? null))
  }
  return {
    instants: i.join(' '), sessions: s.join(' '), etapes: e, appareils: a, sources: r.join(' '),
    listeEtapes: etapes.liste, listeAppareils: appareils.liste, listeSources: sources.liste,
  }
}

export function lireVisites(c: VisitesCompactes): Visite[] {
  if (!c.instants) return []
  const sessions = c.sessions.split(' '), sources = c.sources.split(' ')
  let seconde = 0
  return c.instants.split(' ').map((ecart, n) => {
    seconde += parseInt(ecart, 36)
    return {
      step: c.listeEtapes[parseInt(c.etapes[n], 36)] as FunnelStep,
      session_id: sessions[n],
      created_at: seconde * 1000,
      referrer_host: c.listeSources[parseInt(sources[n], 36)],
      device: c.listeAppareils[parseInt(c.appareils[n], 36)] as Device | null,
    }
  })
}
