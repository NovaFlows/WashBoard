// Gestes affichés avant la réponse du serveur (confirmer, déplacer, noter un rendez-vous).
//
// Le suivi retient, pour chaque champ touché, la dernière valeur que le SERVEUR a acceptée. Un refus remet cette valeur-là,
// jamais une valeur affichée entre-temps et elle-même refusée (deux déplacements de suite sans réseau), et ne touche pas
// à un champ que la personne a encore changé depuis.

export type Geste<T> = { id: string; numero: number; champs: Partial<T> }

export function creerSuiviGestes<T extends { id: string }>() {
  const acceptees = new Map<string, Partial<T>>()
  const derniers = new Map<string, Map<keyof T, number>>()
  let compteur = 0

  const cles = (g: Geste<T>) => Object.keys(g.champs) as (keyof T)[]
  function oublier(id: string, cle: keyof T) {
    derniers.get(id)?.delete(cle)
    const a = acceptees.get(id)
    if (a) delete a[cle]
    if (!derniers.get(id)?.size) { derniers.delete(id); acceptees.delete(id) }
  }

  return {
    commencer(avant: T, champs: Partial<T>): Geste<T> {
      const g: Geste<T> = { id: avant.id, numero: ++compteur, champs }
      const a: Partial<T> = acceptees.get(g.id) ?? {}
      const d = derniers.get(g.id) ?? new Map<keyof T, number>()
      for (const cle of cles(g)) {
        if (!d.has(cle)) a[cle] = avant[cle]
        d.set(cle, g.numero)
      }
      acceptees.set(g.id, a)
      derniers.set(g.id, d)
      return g
    },
    reussir(g: Geste<T>) {
      for (const cle of cles(g)) {
        if (derniers.get(g.id)?.get(cle) === g.numero) oublier(g.id, cle)
        else { const a = acceptees.get(g.id); if (a) a[cle] = g.champs[cle] }
      }
    },
    /** Champs à remettre à l'écran. */
    echouer(g: Geste<T>): Partial<T> {
      const aRemettre: Partial<T> = {}
      for (const cle of cles(g)) {
        if (derniers.get(g.id)?.get(cle) !== g.numero) continue
        aRemettre[cle] = acceptees.get(g.id)?.[cle]
        oublier(g.id, cle)
      }
      return aRemettre
    },
  }
}

/** Une demande à la fois par rendez-vous, dans l'ordre des gestes : « confirmé » puis « déplacé » arrivent ainsi au serveur. */
export function creerFileParId() {
  const files = new Map<string, Promise<unknown>>()
  return function enFile<R>(id: string, tache: () => Promise<R>): Promise<R> {
    const suite = (files.get(id) ?? Promise.resolve()).then(tache, tache)
    files.set(id, suite)
    const nettoyer = () => { if (files.get(id) === suite) files.delete(id) }
    suite.then(nettoyer, nettoyer)
    return suite
  }
}

// ── Ce qui n'a pas pu être enregistré ───────────────────────────────────────
//
// Petit magasin partagé, affiché par le cadre (`GesteRefuseV2`) : la personne a pu quitter l'agenda avant la réponse, elle
// doit l'apprendre quand même.

export type GesteRefuse = { id: number; titre: string; detail: string }

let courant: GesteRefuse | null = null
let numero = 0
const abonnes = new Set<() => void>()
const prevenir = () => abonnes.forEach(f => f())

export function signalerGesteRefuse(g: Omit<GesteRefuse, 'id'>) { courant = { id: ++numero, ...g }; prevenir() }
export function fermerGesteRefuse() { if (courant) { courant = null; prevenir() } }
export function abonnerGesteRefuse(f: () => void) { abonnes.add(f); return () => { abonnes.delete(f) } }
export const lireGesteRefuse = () => courant
