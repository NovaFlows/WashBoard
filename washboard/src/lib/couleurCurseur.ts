// Curseurs « Couleur de ma marque » (Plus › Apparence sur ordinateur, Alexandre 2026-12-29 :
// « une ligne avec toutes les couleurs et un beau curseur » à la place des pastilles).
// Deux réglages : la teinte (toutes les couleurs) et la clarté (plus foncé ↔ plus clair), en
// gardant la saturation de la couleur actuelle. Tout est en TSL (teinte, saturation, luminosité).

export type Tsl = { h: number; s: number; l: number }

/** Bornes de la clarté proposée : en dessous on ne voit plus la teinte, au-dessus le texte blanc des boutons ne se lit plus. */
export const CLARTE_MIN = 12
export const CLARTE_MAX = 72
/** Saturation donnée à une couleur presque grise dès qu'on change sa teinte : sinon la teinte bouge sans que rien ne se voie. */
export const SATURATION_MIN_TEINTE = 45

const borne = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

/** `#rrggbb` ou `#rgb` → TSL (h 0-360, s et l 0-100). `null` si ce n'est pas une couleur hexadécimale. */
export function hexVersTsl(hex: string): Tsl | null {
  let c = hex.trim().replace(/^#/, '')
  if (/^[0-9a-f]{3}$/i.test(c)) c = c.split('').map(x => x + x).join('')
  if (!/^[0-9a-f]{6}$/i.test(c)) return null
  const r = parseInt(c.slice(0, 2), 16) / 255
  const g = parseInt(c.slice(2, 4), 16) / 255
  const b = parseInt(c.slice(4, 6), 16) / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  const d = max - min
  if (d === 0) return { h: 0, s: 0, l: Math.round(l * 100) }
  const s = d / (1 - Math.abs(2 * l - 1))
  let h: number
  if (max === r) h = ((g - b) / d) % 6
  else if (max === g) h = (b - r) / d + 2
  else h = (r - g) / d + 4
  h = Math.round(h * 60)
  if (h < 0) h += 360
  return { h, s: Math.round(s * 100), l: Math.round(l * 100) }
}

/** TSL → `#rrggbb` en minuscules (le format enregistré par la palette). */
export function tslVersHex({ h, s, l }: Tsl): string {
  const hh = ((h % 360) + 360) % 360
  const ss = borne(s, 0, 100) / 100
  const ll = borne(l, 0, 100) / 100
  const c = (1 - Math.abs(2 * ll - 1)) * ss
  const x = c * (1 - Math.abs(((hh / 60) % 2) - 1))
  const m = ll - c / 2
  const [r, g, b] =
    hh < 60 ? [c, x, 0] : hh < 120 ? [x, c, 0] : hh < 180 ? [0, c, x] : hh < 240 ? [0, x, c] : hh < 300 ? [x, 0, c] : [c, 0, x]
  const octet = (v: number) => Math.round((v + m) * 255).toString(16).padStart(2, '0')
  return `#${octet(r)}${octet(g)}${octet(b)}`
}

/** Nouvelle teinte : une couleur presque grise reçoit assez de saturation pour que le changement se voie. */
export function avecTeinte(c: Tsl, h: number): Tsl {
  return { h: borne(Math.round(h), 0, 360), s: Math.max(c.s, SATURATION_MIN_TEINTE), l: c.l }
}

/** Nouvelle clarté, gardée entre `CLARTE_MIN` et `CLARTE_MAX`. */
export function avecClarte(c: Tsl, l: number): Tsl {
  return { ...c, l: borne(Math.round(l), CLARTE_MIN, CLARTE_MAX) }
}

/** Dégradé de la ligne des teintes : toujours vif, quelle que soit la couleur choisie, pour qu'on y voie toutes les couleurs. */
export function degradeTeintes(): string {
  const arrets = Array.from({ length: 13 }, (_, i) => `hsl(${i * 30} 85% 52%)`)
  return `linear-gradient(to right, ${arrets.join(', ')})`
}

/** Dégradé de la ligne de clarté pour une teinte : du plus foncé au plus clair permis. */
export function degradeClarte(c: Tsl): string {
  const s = Math.max(c.s, 20)
  return `linear-gradient(to right, hsl(${c.h} ${s}% ${CLARTE_MIN}%), hsl(${c.h} ${s}% ${(CLARTE_MIN + CLARTE_MAX) / 2}%), hsl(${c.h} ${s}% ${CLARTE_MAX}%))`
}
