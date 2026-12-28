import { contraste, estSombre, luminance, melanger } from '@/lib/couleursSite'

// Couleurs d'un site à partir de ce qu'un vrai navigateur a peint (lib/lireSiteNavigateur.ts fait la mesure dans la page).
//
// Refait le 2026-12-28 : lire le CSS sans l'afficher (lib/couleursPage.ts) se trompait sur la plupart des sites (constat d'Alexandre :
// « ça ne marche que pour vista-clean.fr »), et la page de réservation prenait toujours un dégradé, même pour un site qui n'en a pas.
// Ici, chaque mesure vient de la page affichée : l'aire réellement couverte par chaque fond, la couleur et l'aire de chaque bouton,
// et la couleur de chaque texte au prorata de ce qu'il occupe.

export type MesurePage = {
  docFond: string
  meta: string | null
  /** Fonds peints, en nombre de points d'échantillonnage (le premier écran compte double). `image` = photo ou vidéo. */
  fonds: { c: string; n: number }[]
  /** Fonds des boîtes arrondies ou ombrées (cartes), mêmes unités. */
  cartes: { c: string; n: number }[]
  boutons: { c: string; deg?: string[] | null; aire: number; haut: boolean; contour?: boolean }[]
  /** Couleur des textes, en surface de lettres ; `titre` = police de plus de 22 px. */
  textes: { c: string; titre: boolean; n: number }[]
}

export type CouleursLues = { fond: string; carte: string; principale: string; secondaire: string; texte: string; degrade: boolean }

type Rgb = [number, number, number]
const rgb = (h: string): Rgb => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255] }
/** Écart entre la composante la plus forte et la plus faible (0 gris, 1 couleur pure). */
export const eclat = (h: string) => { const v = rgb(h); return (Math.max(...v) - Math.min(...v)) / 255 }
const distance = (a: string, b: string) => { const x = rgb(a); const y = rgb(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) }
function teinte(h: string): number {
  const [r, g, b] = rgb(h).map(v => v / 255); const max = Math.max(r, g, b); const min = Math.min(r, g, b); const d = max - min
  if (d === 0) return 0
  const t = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return (t * 60 + 360) % 360
}
const ecartTeinte = (a: string, b: string) => { const d = Math.abs(teinte(a) - teinte(b)); return Math.min(d, 360 - d) }

/** WhatsApp, Facebook, et les couleurs d'usine de Bootstrap, WordPress et Hostinger : jamais la charte du laveur. */
const PAS_LA_CHARTE = new Set([
  '#25d366', '#128c7e', '#075e54', '#1ebe5d', '#20bd5a', // WhatsApp
  '#1877f2', '#4267b2', '#3b5998', // Facebook
  '#e1306c', '#f77737', '#f58529', '#dd2a7b', '#8134af', '#515bd4', '#c13584', '#833ab4', '#fd1d1d', '#fcb045', '#feda77', // Instagram
  '#673de6', '#5025d1', '#007bff', '#0d6efd', '#0693e3', '#00d084', '#cf2e2e', '#0000ee', '#0000ff', '#551a8b', // couleurs d'usine, liens bruts
])
const vive = (h: string) => eclat(h) >= 0.16 && !PAS_LA_CHARTE.has(h)
/** Un fond possible : gris, ou couleur très claire ou très sombre (un bleu nuit, un crème). */
const fondPossible = (h: string) => eclat(h) < 0.16 || luminance(h) < 0.035 || luminance(h) > 0.8

/** Regroupe les teintes voisines (survol, arrondis de conversion) ; la plus présente du groupe le représente. */
function regrouper(entrees: [string, number][], seuil: number): Map<string, number> {
  const groupes: { c: string; n: number; max: number }[] = []
  for (const [c, n] of [...entrees].sort((a, b) => b[1] - a[1])) {
    const g = groupes.find(x => distance(x.c, c) < seuil)
    if (g) g.n += n; else groupes.push({ c, n, max: n })
  }
  return new Map(groupes.map(g => [g.c, g.n]))
}
const somme = (m: Map<string, number>, c: string, n: number) => m.set(c, (m.get(c) ?? 0) + n)
const premier = (m: Map<string, number>, garder: (c: string) => boolean = () => true) =>
  [...m].filter(([c]) => garder(c)).sort((a, b) => b[1] - a[1])[0] ?? null

/** Aire d'un point d'échantillonnage (20 × 20 px), pour comparer fonds, boutons et textes dans la même unité. */
const AIRE_POINT = 400

export function choisirCouleurs(m: MesurePage): CouleursLues {
  // ── Fond : le fond neutre qui couvre le plus de page.
  const fonds = regrouper(m.fonds.filter(f => f.c !== 'image').map(f => [f.c, f.n]), 14)
  const fond = premier(fonds, fondPossible)?.[0] ?? m.docFond
  const sombre = estSombre(fond)
  // Assez loin du fond pour se voir dessus (un jaune vif sur blanc compte, malgré son faible contraste).
  const distincte = (c: string) => contraste(c, fond) > 1.3 || Math.abs(eclat(c) - eclat(fond)) > 0.35

  // ── Couleur principale. Dans l'ordre : une couleur vive qui habille une grande partie de la page (le violet d'un site violet),
  // des boutons noirs qui écrasent tout bouton de couleur (Back Market, Qonto), le bouton de couleur du site, puis ce qui se voit le plus.
  const parBouton = new Map<string, number>(); const neutres = new Map<string, number>(); const paires = new Map<string, string>()
  let aireDegrade = 0; let aireBoutons = 0
  for (const b of m.boutons) {
    if (PAS_LA_CHARTE.has(b.c)) continue
    const aire = Math.min(b.aire, 40_000) * (b.haut ? 2 : 1)
    if (!vive(b.c)) {
      if (!b.contour && distincte(b.c) && (luminance(b.c) < 0.05 || luminance(b.c) > 0.8)) somme(neutres, b.c, aire)
      continue
    }
    somme(parBouton, b.c, aire)
    if (!b.contour) {
      aireBoutons += aire
      const autre = b.deg?.find(c => c !== b.c && vive(c) && distance(c, b.c) > 30)
      if (autre) { aireDegrade += aire; if (!paires.has(b.c)) paires.set(b.c, autre) }
    }
  }
  const total = new Map(parBouton)
  const surfaces = new Map<string, number>()
  const points = m.fonds.reduce((n, f) => n + f.n, 0) || 1
  for (const f of m.fonds) {
    if (f.c === 'image' || !vive(f.c) || f.c === fond) continue
    somme(total, f.c, f.n * AIRE_POINT * 0.15)
    if (luminance(f.c) >= 0.035 && luminance(f.c) <= 0.8) somme(surfaces, f.c, f.n)
  }
  for (const t of m.textes) if (vive(t.c)) somme(total, t.c, t.n * 128 * (t.titre ? 2 : 1))
  const boutonsG = regrouper([...parBouton], 40)
  const totalG = regrouper([...total], 40)
  const aireVue = (c: string) => [...totalG].filter(([x]) => distance(x, c) < 40).reduce((n, [, v]) => n + v, 0)

  const meilleurBouton = premier(boutonsG, distincte)
  const meilleurTotal = premier(totalG, distincte)
  const surface = premier(regrouper([...surfaces], 40), distincte)
  const surfaceMarque = surface && surface[1] / points >= 0.15 ? surface[0] : null
  // Un vrai bouton (en haut de page, ou plusieurs), pas un détail.
  const boutonFranc = meilleurBouton && (m.boutons.some(b => b.haut && !b.contour && distance(b.c, meilleurBouton[0]) < 40) || meilleurBouton[1] >= 12_000)
  // Des boutons blancs sur un site sombre cèdent la place à sa couleur vive quand il en a une.
  const neutre = premier(regrouper([...neutres], 30), c => contraste(c, fond) > 3)
  const neutreDomine = neutre && neutre[1] > 3 * (meilleurBouton?.[1] ?? 0) && (luminance(neutre[0]) < 0.5 || (meilleurTotal?.[1] ?? 0) < 15_000)
  const principale = surfaceMarque
    ?? (neutreDomine ? neutre[0] : null)
    ?? (boutonFranc ? meilleurBouton[0] : null)
    ?? (meilleurTotal && (meilleurTotal[1] >= 15_000 || !neutre) ? meilleurTotal[0] : null)
    ?? neutre?.[0]
    ?? (sombre ? '#e4e4e7' : '#18181b')

  // ── Dégradé : seulement si les boutons du site en ont un.
  const degrade = aireBoutons > 0 && aireDegrade >= aireBoutons * 0.5
  const pair = [...paires].find(([c]) => distance(c, principale) < 40)?.[1]
  const differente = (c: string) => distance(c, principale) >= 40 && distincte(c) && (ecartTeinte(c, principale) > 25 || Math.abs(luminance(c) - luminance(principale)) > 0.15)
  const autreBouton = meilleurBouton && differente(meilleurBouton[0]) && boutonFranc ? meilleurBouton[0] : null
  const autreCouleur = premier(totalG, c => differente(c) && (totalG.get(c) ?? 0) >= aireVue(principale) * 0.12)?.[0]
  const secondaire = (degrade ? pair : null) ?? autreBouton ?? autreCouleur ?? pair ?? melanger(principale, sombre ? '#ffffff' : '#000000', 0.22)

  // ── Cartes : une boîte arrondie ou ombrée, d'une couleur proche du fond ; sinon un léger écart avec lui.
  const cartes = regrouper(m.cartes.map(c => [c.c, c.n]), 10)
  const carte = premier(cartes, c => c !== fond && distance(c, fond) > 4 && Math.abs(luminance(c) - luminance(fond)) < 0.25 && eclat(c) < 0.2)?.[0]
    ?? (sombre ? melanger(fond, '#ffffff', 0.07) : luminance(fond) < 0.97 ? '#ffffff' : melanger(fond, '#000000', 0.04))

  // ── Texte : la couleur qui couvre le plus de texte courant, si elle reste lisible.
  const texteLu = m.textes.filter(t => !t.titre).sort((a, b) => b.n - a.n).map(t => t.c)
    .find(c => contraste(c, fond) >= 4.5 && contraste(c, carte) >= 4.5)
  const texte = texteLu ?? (sombre ? '#f4f4f5' : '#18181b')

  return { fond, carte, principale, secondaire, texte, degrade }
}
