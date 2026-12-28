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

/** Les cinq couleurs (le reste de `CouleursSite`, le dégradé, est un choix). */
export type CleCouleurSite = Exclude<keyof CouleursSite, 'degrade'>
export const CLES_COULEURS_SITE: CleCouleurSite[] = ['fond', 'carte', 'principale', 'secondaire', 'texte']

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

/** Rapproche `hex` du noir (ou du blanc sur fond sombre) jusqu'à ce qu'il se voie sur `fond` (contraste ≥ 3) : bordures, cases cochées, contour du focus. */
function lisibleSur(hex: string, fond: string): string {
  const vers = estSombre(fond) ? '#ffffff' : '#000000'
  let c = hex
  for (let i = 0; i < 12 && contraste(c, fond) < 3; i++) c = melanger(c, vers, 0.12)
  return c
}

/** Texte posé sur une ou plusieurs couleurs (le dégradé) : blanc s'il reste lisible partout, sinon un noir doux. */
export function texteSur(couleurs: string[]): string {
  const blanc = Math.min(...couleurs.map(c => contraste(c, '#ffffff')))
  const noir = Math.min(...couleurs.map(c => contraste(c, '#111111')))
  return blanc >= 3 || blanc >= noir ? '#ffffff' : '#111111'
}

export function estSombre(hex: string): boolean {
  return luminance(hex) < 0.2
}

// La lecture d'un site (serveur) est dans lib/couleursPage.ts.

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

/** Saturation (0 à 1) d'une couleur : sert à retrouver la couleur de marque parmi les gris. */
export function saturation(hex: string): number {
  const [r, g, b] = versRgb(hex).map(v => v / 255)
  const max = Math.max(r, g, b); const min = Math.min(r, g, b)
  return max === 0 ? 0 : (max - min) / max
}

// ─── Application sur la page de réservation ─────────────────────────────────

export type ThemeSite = {
  /** Page sombre : la page de réservation reprend alors sa version sombre, dont on remplace les gris. */
  sombre: boolean
  /** Variables CSS à poser sur le conteneur de la page. */
  style: CSSProperties
  /** Fond du bouton et de l'en-tête : le dégradé du site, ou sa couleur principale unie (écrite en dégradé d'une seule couleur pour servir de `background-image`). */
  degrade: string
  /** La couleur principale, rendue lisible sur le fond : bordures, cases à cocher, contour du focus. */
  principale: string
  /** Texte sombre sur l'en-tête et les boutons (couleur principale claire, un jaune par exemple). */
  texteSombre: boolean
}

/** Le site a-t-il un dégradé ? Les couleurs enregistrées avant le 2026-12-28 n'en disent rien : elles gardent le dégradé qu'elles avaient. */
export const avecDegrade = (c: Pick<CouleursSite, 'degrade'>) => c.degrade !== false

/**
 * Les couleurs du laveur → variables CSS. La page de réservation utilise les gris Tailwind (zinc, slate) : on les redéfinit dans la page
 * plutôt que de réécrire chaque composant, donc rien ne bouge pour les laveurs qui n'activent pas cette option.
 * Le bouton et l'en-tête gardent la couleur exacte du site (avant le 2026-12-28 on l'assombrissait pour du texte blanc : un jaune devenait
 * kaki) ; c'est la couleur du texte posé dessus qui s'adapte. Le texte de la page garde un contraste ≥ 4,5 avec le fond.
 */
export function themeSite(c: CouleursSite): ThemeSite {
  const sombre = estSombre(c.fond)
  const fondBouton = avecDegrade(c) ? [c.principale, c.secondaire] : [c.principale]
  const surPrincipale = texteSur(fondBouton)
  const principale = lisibleSur(c.principale, c.fond)
  const texte = contraste(c.texte, c.fond) >= 4.5 ? c.texte : sombre ? '#f4f4f5' : '#18181b'
  const degrade = fondBouton.length > 1 ? `linear-gradient(135deg, ${c.principale}, ${c.secondaire})` : `linear-gradient(${c.principale}, ${c.principale})`

  const vars: Record<string, string> = {
    '--booking-accent': principale,
    '--site-principale': principale,
    '--site-degrade': degrade,
    '--site-sur-principale': surPrincipale,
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
  return { sombre, style: vars as CSSProperties, degrade, principale, texteSombre: surPrincipale !== '#ffffff' }
}
