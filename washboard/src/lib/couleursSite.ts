import type { CSSProperties } from 'react'
import type { CouleursSite } from './couleursSiteSchema'

// « Page par défaut aux couleurs de mon site » (offre Pro, décidé avec Alexandre le 2026-12-15) : le laveur colle l'adresse de son
// site, on en lit les couleurs (fond, cartes, couleur principale, couleur secondaire, texte), il les corrige au besoin, et la page de
// réservation par défaut les reprend. Seulement des couleurs : ni polices, ni formes. La page personnalisée (mode `custom`) n'est pas concernée.
//
// Les couleurs restent enregistrées quand l'offre Pro s'arrête ; elles cessent seulement d'être appliquées (voir `couleursSiteAppliquees`).

export const HEX = /^#[0-9a-f]{6}$/i

// Le schéma zod (`CouleursSiteSchema`) et ce qui l'exécute (`lireCouleursSite`, `couleursSiteAppliquees`) vivent
// dans `couleursSiteSchema.ts` : zod pèse environ 30 Ko et ne doit pas partir vers les écrans qui se
// contentent de ce fichier.
export type { CouleursSite } from './couleursSiteSchema'

export const CLES_COULEURS_SITE: (keyof CouleursSite)[] = ['fond', 'carte', 'principale', 'secondaire', 'texte']

/** Ce qu'on propose quand le site ne dit rien : le thème sombre de WashBoard. */
export const COULEURS_SITE_PAR_DEFAUT: CouleursSite = {
  fond: '#0b0e13', carte: '#161b22', principale: '#2563eb', secondaire: '#00c4d4', texte: '#f4f4f5',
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

type Lire = (brut: string) => string | null

/** Premier dégradé COLORÉ du site : ses deux premières couleurs. Un fond qui passe du blanc au bleu très pâle n'est pas une charte. */
function premierDegrade(css: string, lire: Lire): [string, string] | null {
  for (const m of css.matchAll(/linear-gradient\(((?:[^()]|\([^()]*(?:\([^()]*\))?[^()]*\))*)\)/gi)) {
    const couleurs = (m[1].match(COULEUR_ECRITE) ?? []).map(lire).filter((c): c is string => !!c)
    if (couleurs.length >= 2 && estVive(couleurs[0]) && estVive(couleurs[1])) return [couleurs[0], couleurs[1]]
  }
  return null
}

const COULEUR_ECRITE = /#[0-9a-f]{3,8}\b|rgba?\(\s*var\(--[\w-]+\)[^()]*\)|rgba?\([^()]*\)|var\(\s*--[\w-]+\s*\)/gi
const estVive = (hex: string) => saturation(hex) > 0.35 && luminance(hex) > 0.04 && luminance(hex) < 0.85

/** Variables CSS du site. La première écriture gagne : la version sombre d'un site se déclare après la version normale. */
function lireVariables(css: string): Map<string, string> {
  const variables = new Map<string, string>()
  for (const m of css.matchAll(/(--[a-z0-9_-]+)\s*:\s*([^;}{]+)/gi)) {
    const nom = m[1].toLowerCase()
    if (!variables.has(nom)) variables.set(nom, m[2].trim())
  }
  return variables
}

/** Couleur écrite n'importe comment → hex : `#abc`, `rgb()`, `white`, `var(--x)` et les triplets de Wix (`rgb(var(--color_11))`). */
function lecteur(variables: Map<string, string>): Lire {
  const lire = (brut: string, tour = 0): string | null => {
    const v = brut.trim().toLowerCase().replace(/\s*!important$/, '')
    if (v === 'white') return '#ffffff'
    if (v === 'black') return '#000000'
    const via = v.match(/^(?:rgba?\(\s*)?var\(\s*(--[\w-]+)/)?.[1]
    if (via) return tour < 5 && variables.has(via) ? lire(variables.get(via)!, tour + 1) : null
    return /^\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}$/.test(v) ? versHexSur6(`rgb(${v})`) : versHexSur6(v)
  }
  return lire
}

/** Ce que la page déclare vraiment pour `body` (ou `html`) : c'est ce que voit le visiteur, bien plus sûr que le nom d'une variable. */
function reglesDeLaPage(css: string, lire: Lire): { fond: string | null; texte: string | null } {
  let fond: string | null = null; let texte: string | null = null
  for (const balise of ['body', 'html', ':root']) {
    for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      if (!m[1].split(',').some(s => s.trim().toLowerCase() === balise)) continue
      const bg = m[2].match(/(?:^|[;\s])background(?:-color)?\s*:\s*([^;]+)/i)?.[1]
      fond ??= bg ? lire(bg) ?? lire(bg.match(COULEUR_ECRITE)?.[0] ?? '') : null
      const couleur = m[2].match(/(?:^|[;\s])color\s*:\s*([^;]+)/i)?.[1]
      texte ??= couleur ? lire(couleur) : null
    }
  }
  return { fond, texte }
}

/** Palette de Wix, la même sur tous ses sites : fond de page, texte, couleur de marque. */
const WIX = { fond: '--color_11', texte: '--color_15', principale: '--color_18' } as const

/**
 * Cherche les couleurs d'un site dans son HTML et ses feuilles de style.
 * Ordre de confiance : ce que la page déclare pour elle-même (`body`), les variables CSS nommées (`--primary`, `--background`…), puis la
 * balise `theme-color`, puis les couleurs les plus utilisées (principale = la plus saturée et la plus fréquente, `var()` compris). Ce qu'on
 * ne trouve pas est complété pour rester lisible.
 *
 * Revu le 2026-12-26 : kookiiclean.fr, blanc et bleu, ressortait en noir et blanc (sa variable `--dark` était prise pour le fond, et son
 * premier dégradé, du blanc au bleu pâle, pour ses couleurs).
 */
export function extraireCouleursSite(html: string, feuilles: string[]): CouleursSite {
  const css = [...feuilles, ...[...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map(m => m[1])].join('\n').replace(/\/\*[\s\S]*?\*\//g, '')
  const variables = lireVariables(css)
  const lire = lecteur(variables)
  const trouvees: Partial<Record<keyof CouleursSite, string>> = {}

  let fondSombreNomme: string | null = null
  for (const [nom, valeur] of variables) {
    const cle = classer(nom)
    const hex = cle && lire(valeur)
    if (!cle || !hex) continue
    // « --dark » nomme une couleur, pas le fond de la page : dernier recours seulement.
    if (/^--(?:color-)?(?:dark|black|noir)$/.test(nom)) fondSombreNomme ??= hex
    else trouvees[cle] ??= hex
  }
  const wix = variables.has(WIX.fond) && variables.has(WIX.principale)
  if (wix) for (const cle of ['fond', 'texte', 'principale'] as const) trouvees[cle] = lire(`var(${WIX[cle]})`) ?? trouvees[cle]

  const page = reglesDeLaPage(css, lire)
  const meta = html.match(/<meta[^>]+name=["']theme-color["'][^>]+content=["']([^"']+)["']/i)
    ?? html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']theme-color["']/i)

  // Fréquence de chaque couleur, écrite en dur ou par une variable (la déclaration elle-même ne compte pas comme un usage).
  const compte = new Map<string, number>()
  for (const m of css.replace(/--[\w-]+\s*:\s*[^;}{]+/g, '').matchAll(COULEUR_ECRITE)) {
    const hex = lire(m[0])
    if (hex) compte.set(hex, (compte.get(hex) ?? 0) + 1)
  }
  const vives = [...compte.entries()].filter(([h]) => estVive(h)).sort((a, b) => b[1] - a[1])
  // Utilisée partout, c'est la couleur de la marque, quoi que dise le premier dégradé venu.
  const dominante = vives[0]?.[1] >= USAGES_DOMINANTE ? vives[0][0] : null

  const degrade = premierDegrade(css, lire)
  const nommee = trouvees.principale && (wix || estVive(trouvees.principale)) ? trouvees.principale : null
  const principale = nommee ?? dominante ?? degrade?.[0] ?? vives[0]?.[0] ?? trouvees.principale ?? COULEURS_SITE_PAR_DEFAUT.principale
  const secondaire = (trouvees.secondaire && estVive(trouvees.secondaire) ? trouvees.secondaire : null)
    ?? degrade?.find(h => h !== principale)
    ?? vives.find(([h]) => Math.abs(teinte(h) - teinte(principale)) > 25 && h !== principale)?.[0]
    ?? vives.find(([h]) => h !== principale)?.[0] ?? principale

  const fond = (wix ? trouvees.fond : null) ?? page.fond ?? trouvees.fond ?? (meta ? versHexSur6(meta[1]) : null) ?? fondSombreNomme
    ?? [...compte.entries()].filter(([h]) => luminance(h) < 0.03).sort((a, b) => b[1] - a[1])[0]?.[0] ?? COULEURS_SITE_PAR_DEFAUT.fond
  const sombre = estSombre(fond)
  const carte = trouvees.carte && Math.abs(luminance(trouvees.carte) - luminance(fond)) < 0.2 ? trouvees.carte
    : melanger(fond, sombre ? '#ffffff' : '#000000', sombre ? 0.07 : 0.04)
  const texteLu = [page.texte, trouvees.texte].find(c => c && contraste(c, fond) >= 4.5)
  const texte = texteLu ?? (sombre ? '#f4f4f5' : '#18181b')

  return { fond, carte, principale, secondaire, texte }
}
const USAGES_DOMINANTE = 5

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
