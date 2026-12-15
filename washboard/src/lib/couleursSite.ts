import type { CSSProperties } from 'react'
import { z } from 'zod'

// « Page par défaut aux couleurs de mon site » (offre Pro, décidé avec Alexandre le 2026-12-15) : le laveur colle l'adresse de son
// site, on en lit les couleurs (fond, cartes, couleur principale, couleur secondaire, texte), il les corrige au besoin, et la page de
// réservation par défaut les reprend. Seulement des couleurs : ni polices, ni formes. La page personnalisée (mode `custom`) n'est pas concernée.
//
// Les couleurs restent enregistrées quand l'offre Pro s'arrête ; elles cessent seulement d'être appliquées (voir `couleursSiteAppliquees`).

export const HEX = /^#[0-9a-f]{6}$/i

const Hex = z.string().regex(HEX).transform(v => v.toLowerCase())

export const CouleursSiteSchema = z.object({
  fond: Hex,
  carte: Hex,
  principale: Hex,
  secondaire: Hex,
  texte: Hex,
})
export type CouleursSite = z.infer<typeof CouleursSiteSchema>

export const CLES_COULEURS_SITE: (keyof CouleursSite)[] = ['fond', 'carte', 'principale', 'secondaire', 'texte']

/** Ce qu'on propose quand le site ne dit rien : le thème sombre de WashBoard. */
export const COULEURS_SITE_PAR_DEFAUT: CouleursSite = {
  fond: '#0b0e13', carte: '#161b22', principale: '#2563eb', secondaire: '#00c4d4', texte: '#f4f4f5',
}

/** Valeur lue en base ou reçue d'un formulaire → couleurs valides, ou `null` (jamais d'exception : une valeur abîmée ne casse pas la page). */
export function lireCouleursSite(valeur: unknown): CouleursSite | null {
  const r = CouleursSiteSchema.safeParse(valeur)
  return r.success ? r.data : null
}

// ─── Couleurs : conversions et contraste ────────────────────────────────────

type Rgb = [number, number, number]

function versRgb(hex: string): Rgb {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function versHex([r, g, b]: Rgb): string {
  return '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')
}

/** `a` mélangé à `b` : `part` = proportion de `b` (0 à 1). */
export function melanger(a: string, b: string, part: number): string {
  const x = versRgb(a); const y = versRgb(b)
  return versHex([0, 1, 2].map(i => x[i] + (y[i] - x[i]) * part) as Rgb)
}

/** Luminance relative WCAG (0 noir, 1 blanc). */
export function luminance(hex: string): number {
  const [r, g, b] = versRgb(hex).map(v => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function contraste(a: string, b: string): number {
  const la = luminance(a); const lb = luminance(b)
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
}

/** Assombrit `hex` jusqu'à ce que du texte blanc y soit lisible (contraste ≥ 3, seuil WCAG des gros textes et boutons). */
function pourTexteBlanc(hex: string): string {
  let c = hex
  for (let i = 0; i < 12 && contraste(c, '#ffffff') < 3; i++) c = melanger(c, '#000000', 0.12)
  return c
}

export function estSombre(hex: string): boolean {
  return luminance(hex) < 0.2
}

// ─── Lecture des couleurs d'un site ─────────────────────────────────────────

/** Texte CSS / HTML → hex à 6 chiffres. Accepte #rgb, #rrggbb, #rrggbbaa (alpha ignoré) et rgb()/rgba(). `null` si ce n'est pas une couleur lisible. */
export function versHexSur6(brut: string): string | null {
  const v = brut.trim().toLowerCase()
  let m = v.match(/^#([0-9a-f]{3})$/)
  if (m) return '#' + m[1].split('').map(c => c + c).join('')
  m = v.match(/^#([0-9a-f]{6})(?:[0-9a-f]{2})?$/)
  if (m) return '#' + m[1]
  m = v.match(/^rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})(?:[\s,/]+[\d.]+%?)?\s*\)$/)
  if (m) return versHex([Number(m[1]), Number(m[2]), Number(m[3])])
  return null
}

const MOTS = {
  fond: /^(?:background|bg|fond|body-bg|page-bg|surface-0|dark|black|noir)$/,
  carte: /^(?:card|cards|carte|surface|panel|bg-card|card-bg|background-card)$/,
  principale: /^(?:primary|primaire|main|brand|accent|accent-1|color-primary|primary-color|brand-color|theme)$/,
  secondaire: /^(?:secondary|second|secondaire|accent-2|accent2|color-secondary|secondary-color|highlight)$/,
  texte: /^(?:text|foreground|fg|texte|body-color|text-color|color-text|font-color)$/,
}

function classer(nom: string): keyof CouleursSite | null {
  const n = nom.replace(/^--/, '').replace(/^(?:wp--preset--color--|tw-|ion-|bs-|color-)/, '')
  for (const cle of ['fond', 'carte', 'principale', 'secondaire', 'texte'] as const) {
    if (MOTS[cle].test(n)) return cle
  }
  return null
}

/** Saturation (0 à 1) d'une couleur : sert à retrouver la couleur de marque parmi les gris. */
function saturation(hex: string): number {
  const [r, g, b] = versRgb(hex).map(v => v / 255)
  const max = Math.max(r, g, b); const min = Math.min(r, g, b)
  return max === 0 ? 0 : (max - min) / max
}

function teinte(hex: string): number {
  const [r, g, b] = versRgb(hex).map(v => v / 255)
  const max = Math.max(r, g, b); const min = Math.min(r, g, b)
  const d = max - min
  if (d === 0) return 0
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return ((h * 60) + 360) % 360
}

/** Premier dégradé du site (`linear-gradient(…#a, …#b…)`) : ses deux premières couleurs. */
function premierDegrade(css: string): [string, string] | null {
  const m = css.match(/linear-gradient\(([^;{}]*?)\)(?=\s*[;,}]|\s*$)/i)
  if (!m) return null
  const couleurs = (m[1].match(/#[0-9a-f]{3,8}\b|rgba?\([^)]*\)/gi) ?? []).map(versHexSur6).filter((c): c is string => !!c)
  return couleurs.length >= 2 ? [couleurs[0], couleurs[1]] : null
}

/**
 * Cherche les couleurs d'un site dans son HTML et ses feuilles de style.
 * Ordre de confiance : variables CSS nommées (`--primary`, `--background`…), puis la balise `theme-color`, puis les couleurs les plus
 * utilisées (principale = la plus saturée et la plus fréquente). Ce qu'on ne trouve pas est complété pour rester lisible.
 */
export function extraireCouleursSite(html: string, feuilles: string[]): CouleursSite {
  const css = [...feuilles, ...(html.match(/<style[^>]*>([\s\S]*?)<\/style>/gi) ?? [])].join('\n')
  const trouvees: Partial<Record<keyof CouleursSite, string>> = {}

  for (const m of css.matchAll(/(--[a-z0-9_-]+)\s*:\s*([^;}{]+)/gi)) {
    const cle = classer(m[1].toLowerCase())
    const hex = versHexSur6(m[2])
    if (cle && hex && !trouvees[cle]) trouvees[cle] = hex
  }

  const meta = html.match(/<meta[^>]+name=["']theme-color["'][^>]+content=["']([^"']+)["']/i)
    ?? html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']theme-color["']/i)
  const themeColor = meta ? versHexSur6(meta[1]) : null
  if (!trouvees.fond && themeColor) trouvees.fond = themeColor

  // Fréquences de toutes les couleurs écrites en dur.
  const compte = new Map<string, number>()
  for (const m of css.matchAll(/#[0-9a-f]{6}\b|#[0-9a-f]{3}\b|rgba?\(\s*\d{1,3}[\s,]+\d{1,3}[\s,]+\d{1,3}[^)]*\)/gi)) {
    const hex = versHexSur6(m[0])
    if (hex) compte.set(hex, (compte.get(hex) ?? 0) + 1)
  }
  const vives = [...compte.entries()].filter(([h]) => saturation(h) > 0.35 && luminance(h) > 0.04 && luminance(h) < 0.85).sort((a, b) => b[1] - a[1]).map(([h]) => h)

  const degrade = premierDegrade(css)
  const principale = trouvees.principale ?? degrade?.[0] ?? vives[0] ?? COULEURS_SITE_PAR_DEFAUT.principale
  const secondaire = trouvees.secondaire ?? degrade?.[1]
    ?? vives.find(h => Math.abs(teinte(h) - teinte(principale)) > 25 && h !== principale)
    ?? vives.find(h => h !== principale) ?? principale

  const fond = trouvees.fond ?? [...compte.entries()].filter(([h]) => luminance(h) < 0.03).sort((a, b) => b[1] - a[1])[0]?.[0] ?? COULEURS_SITE_PAR_DEFAUT.fond
  const sombre = estSombre(fond)
  const carte = trouvees.carte && Math.abs(luminance(trouvees.carte) - luminance(fond)) < 0.2 ? trouvees.carte
    : melanger(fond, sombre ? '#ffffff' : '#000000', sombre ? 0.07 : 0.04)
  const texteLu = trouvees.texte
  const texte = texteLu && contraste(texteLu, fond) >= 4.5 ? texteLu : sombre ? '#f4f4f5' : '#18181b'

  return { fond, carte, principale, secondaire, texte }
}

// ─── Application sur la page de réservation ─────────────────────────────────

export type ThemeSite = {
  /** Page sombre : la page de réservation reprend alors sa version sombre, dont on remplace les gris. */
  sombre: boolean
  /** Variables CSS à poser sur le conteneur de la page. */
  style: CSSProperties
  /** Dégradé du bouton et de l'en-tête. */
  degrade: string
  /** Couleur unie utilisée là où un dégradé n'est pas possible (bordures, cases à cocher…). */
  principale: string
}

/**
 * Les couleurs du laveur → variables CSS. La page de réservation utilise les gris Tailwind (zinc, slate) : on les redéfinit dans la page
 * plutôt que de réécrire chaque composant, donc rien ne bouge pour les laveurs qui n'activent pas cette option.
 * Garde-fous de lisibilité : le texte garde un contraste ≥ 4,5 avec le fond, et les couleurs de bouton restent assez foncées pour du texte blanc.
 */
export function themeSite(c: CouleursSite): ThemeSite {
  const sombre = estSombre(c.fond)
  const principale = pourTexteBlanc(c.principale)
  const secondaire = pourTexteBlanc(c.secondaire)
  const texte = contraste(c.texte, c.fond) >= 4.5 ? c.texte : sombre ? '#f4f4f5' : '#18181b'
  const degrade = `linear-gradient(135deg, ${principale}, ${secondaire})`

  const vars: Record<string, string> = {
    '--booking-accent': principale,
    '--site-principale': principale,
    '--site-degrade': degrade,
    '--site-fond': c.fond,
    '--site-carte': c.carte,
    '--site-texte': texte,
  }
  if (sombre) {
    const eclaircir = (part: number) => melanger(c.carte, '#ffffff', part)
    const bord = eclaircir(0.14)
    for (const famille of ['zinc', 'slate']) {
      vars[`--color-${famille}-950`] = c.fond
      vars[`--color-${famille}-900`] = c.carte
      vars[`--color-${famille}-800`] = eclaircir(0.07)
      vars[`--color-${famille}-700`] = bord
      vars[`--color-${famille}-600`] = eclaircir(0.24)
      vars[`--color-${famille}-100`] = texte
      vars[`--color-${famille}-200`] = melanger(texte, c.fond, 0.12)
      vars[`--color-${famille}-300`] = melanger(texte, c.fond, 0.25)
      vars[`--color-${famille}-400`] = melanger(texte, c.fond, 0.4)
      vars[`--color-${famille}-500`] = melanger(texte, c.fond, 0.55)
    }
    vars['--site-bord'] = bord
  }
  return { sombre, style: vars as CSSProperties, degrade, principale }
}

type FicheCouleursSite = {
  booking_page_mode?: unknown
  couleurs_site?: unknown
  couleurs_site_actives?: unknown
}

/** Les couleurs à appliquer sur la page de réservation par défaut, ou `null`. `autorise` = l'offre du laveur le permet (Pro). */
export function couleursSiteAppliquees(w: FicheCouleursSite, autorise: boolean): CouleursSite | null {
  if (!autorise || w.booking_page_mode === 'custom' || w.couleurs_site_actives !== true) return null
  return lireCouleursSite(w.couleurs_site)
}
