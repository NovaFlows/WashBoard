import { COULEURS_SITE_PAR_DEFAUT, contraste, estSombre, luminance, melanger, saturation, versHexSur6, type CouleursSite } from '@/lib/couleursSite'

// Couleurs d'un site web, à partir de son HTML et de ses feuilles de style (serveur seulement : lib/lireSiteLaveur.ts).
// Depuis le 2026-12-28, ce n'est plus que le repli : la lecture principale ouvre le site dans un navigateur (lib/couleursRendues.ts).
//
// Refait le 2026-12-26 après essai sur 45 vrais sites de laveurs : compter toutes les couleurs écrites dans le CSS se trompait une fois sur
// deux, car WordPress, Hostinger ou Bootstrap livrent des dizaines de couleurs que le site n'utilise pas. On fait donc, en petit, ce que fait
// un navigateur : chaque règle est appliquée aux éléments réellement présents dans la page, la plus précise gagne, et seules comptent les
// couleurs portées par quelque chose (un bouton bien plus qu'un mot). Un site construit en JavaScript n'a presque pas d'éléments dans son
// HTML : on retombe alors sur ses variables nommées (`--primary`…) et sur ses règles.

type Bloc = { selecteur: string; corps: string }

/** Règles à plat, dans l'ordre. Les blocs conditionnels gardés sont ceux qui s'appliquent à une visite normale (ni impression, ni mode sombre). */
function lireRegles(brut: string): Bloc[] {
  const css = brut.replace(/\/\*[\s\S]*?\*\//g, '').replace(/url\(\s*(?:"[^"]*"|'[^']*'|[^)]*)\)/gi, 'url()').replace(/content\s*:\s*(?:"[^"]*"|'[^']*')/gi, 'content:x')
  const sortie: Bloc[] = []
  const pile: { entete: string; garde: boolean; groupe: boolean }[] = []
  let debut = 0
  for (let i = 0; i < css.length; i++) {
    const c = css[i]
    if (c === ';' && (pile.length === 0 || pile[pile.length - 1].groupe)) { debut = i + 1; continue }
    if (c === '{') {
      const entete = css.slice(debut, i).trim()
      const parent = pile[pile.length - 1]
      const groupe = /^@(?:media|supports|layer|container|scope)/i.test(entete)
      const garde = (parent?.garde ?? true) && !(entete.startsWith('@') && !groupe) && !/^@media[^{]*(?:print|prefers-color-scheme:\s*dark|max-width)/i.test(entete)
      pile.push({ entete, garde, groupe })
      debut = i + 1
    } else if (c === '}') {
      const bloc = pile.pop()
      if (bloc && bloc.garde && !bloc.groupe) sortie.push({ selecteur: bloc.entete, corps: css.slice(debut, i) })
      debut = i + 1
    }
  }
  return sortie
}

// ─── Valeurs ────────────────────────────────────────────────────────────────

type Variables = Map<string, string>
const NOMMEES: Record<string, string> = {
  white: '#ffffff', black: '#000000', red: '#ff0000', blue: '#0000ff', green: '#008000', orange: '#ffa500', yellow: '#ffff00', gold: '#ffd700', navy: '#000080',
}
const COULEUR = /#[0-9a-f]{3,8}\b|(?:rgb|hsl)a?\([^()]*\)|okl(?:ch|ab)\([^()]*\)|\b(?:white|black|red|blue|green|orange|yellow|gold|navy)\b/gi

const deTrio = (r: number, g: number, b: number) => '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')

function deHsl(h: number, s: number, l: number): string {
  const f = (n: number) => { const k = (n + h / 30) % 12; return 255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))) }
  return deTrio(f(0), f(8), f(4))
}

function deOklab(L: number, a: number, b: number): string {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3; const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3; const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  const g = (x: number) => 255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * Math.max(x, 0) ** (1 / 2.4) - 0.055)
  return deTrio(g(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), g(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s), g(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s))
}

/** Une couleur écrite en CSS → hex ; `null` si ce n'en est pas une, ou si elle est surtout transparente. */
export function versCouleur(brut: string): string | null {
  const v = brut.trim().toLowerCase()
  if (NOMMEES[v]) return NOMMEES[v]
  if (v.startsWith('#')) {
    const court = v.match(/^#([0-9a-f]{3})([0-9a-f])$/)
    if (court) return parseInt(court[2], 16) < 8 ? null : versHexSur6('#' + court[1])
    if (v.length === 9 && parseInt(v.slice(7), 16) < 128) return null
    return versHexSur6(v)
  }
  const m = v.match(/^(rgb|hsl|oklch|oklab)a?\(([^()]*)\)$/)
  if (!m) return null
  const nombres = (m[2].match(/-?[\d.]+(?:e-?\d+)?%?/g) ?? []).map(x => ({ v: parseFloat(x), pc: x.endsWith('%') }))
  if (nombres.length < 3) return null
  const [a, b, c, alpha] = nombres
  if (alpha && (alpha.pc ? alpha.v / 100 : alpha.v) < 0.5) return null
  if (m[1] === 'rgb') return deTrio(...[a, b, c].map(n => n.pc ? n.v * 2.55 : n.v) as [number, number, number])
  if (m[1] === 'hsl') return deHsl(((a.v % 360) + 360) % 360, b.v / 100, c.v / 100)
  const L = a.pc ? a.v / 100 : a.v
  if (m[1] === 'oklab') return deOklab(L, b.v, c.v)
  const chroma = b.pc ? b.v / 100 * 0.4 : b.v; const angle = c.v * Math.PI / 180
  return deOklab(L, chroma * Math.cos(angle), chroma * Math.sin(angle))
}

/** Remplace les `var(--x, repli)` par leur valeur, celle de l'élément d'abord. */
function resoudre(valeur: string, locales: Variables | null, globales: Variables): string {
  let v = valeur
  for (let tour = 0; tour < 8 && v.includes('var(') && v.length < 4000; tour++) {
    v = v.replace(/var\(\s*(--[\w-]+)\s*(?:,((?:[^()]|\([^()]*\))*))?\)/gi, (_, nom: string, repli?: string) => locales?.get(nom) ?? globales.get(nom) ?? repli ?? '')
  }
  return v
}

/** Valeur d'une variable seule : une couleur, ou les composantes nues de Wix (`255,0,0`) et de Tailwind (`220 80% 50%`). */
function couleurDeVariable(brut: string, globales: Variables): string | null {
  const v = resoudre(brut, null, globales).trim()
  if (/^\d{1,3}[\s,]+\d{1,3}[\s,]+\d{1,3}$/.test(v)) return versCouleur(`rgb(${v})`)
  if (/^[\d.]+(?:deg)?[\s,]+[\d.]+%[\s,]+[\d.]+%$/.test(v)) return versCouleur(`hsl(${v})`)
  return versCouleur(v)
}

type Fond = { couleur: string | null; degrade: string[] }
function lireFond(valeur: string): Fond {
  const degrade = [...valeur.matchAll(/gradient\(((?:[^()]|\([^()]*\))*)\)/gi)][0]
  if (degrade) return { couleur: null, degrade: (degrade[1].match(COULEUR) ?? []).map(versCouleur).filter((c): c is string => !!c) }
  const c = valeur.match(COULEUR)?.[0]
  return { couleur: c ? versCouleur(c) : null, degrade: [] }
}

// ─── Éléments et sélecteurs ─────────────────────────────────────────────────

type Regle = { poids: number; valeur: string }
type Element = {
  balise: string; id: string; classes: Set<string>; attributs: string; nombre: number; rang: number
  /** Bandeau de cookies, bouton WhatsApp ou réseau social : ses couleurs ne sont pas celles du laveur. */
  etranger: boolean
  fond?: Regle; image?: Regle; texte?: Regle; variables: Map<string, Regle>
}
type Compose = { balise: string; id: string; classes: string[]; attributs: string[] }

const ETRANGER = /cookie|consent|gdpr|rgpd|cmplz|tarteaucitron|axeptio|didomi|\bcky|moove|borlabs|whats-?app|\bwa[-_]|facebook|instagram|tiktok|youtube|social|trustpilot|google|error|alert|success|warning|danger|skip-link|screen-reader|sr-only|modal|popup|newsletter/i
const ELEMENTS_MAX = 8000
/** Sous ce nombre d'éléments, la page est construite en JavaScript : son HTML ne dit rien de ce qui s'affiche. */
const ELEMENTS_MIN = 25

function lireElements(html: string): Element[] {
  const propre = html.replace(/<(script|style|noscript|template|svg)\b[\s\S]*?<\/\1>/gi, '').replace(/<!--[\s\S]*?-->/g, '')
  const parCle = new Map<string, Element>()
  let rang = 0
  for (const m of propre.matchAll(/<([a-z][a-z0-9-]*)((?:\s+[^\s=>"']+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>"']+))?)*)\s*\/?>/gi)) {
    if (++rang > ELEMENTS_MAX) break
    const balise = m[1].toLowerCase()
    if (/^(?:meta|link|title|head|br|img|source|path|option)$/.test(balise)) continue
    const attr = (nom: string) => { const a = m[2].match(new RegExp(`\\s${nom}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i')); return a ? a[1] ?? a[2] ?? a[3] ?? '' : '' }
    const classe = attr('class'); const id = attr('id'); const style = attr('style'); const type = attr('type')
    const cle = `${balise}|${id}|${classe}|${style}|${type}`
    const connu = parCle.get(cle)
    if (connu) { connu.nombre++; continue }
    const e: Element = {
      balise, id, classes: new Set(classe.split(/\s+/).filter(Boolean)), attributs: m[2], nombre: 1, rang,
      etranger: balise !== 'body' && balise !== 'html' && (ETRANGER.test(`${id} ${classe}`) || /href\s*=\s*["']https?:\/\/(?:wa\.me|api\.whatsapp|www\.(?:facebook|instagram))/i.test(m[2])), variables: new Map(),
    }
    if (style) appliquer(e, declarations(style.replace(/&quot;/g, '"').replace(/url\([^)]*\)/gi, 'url()')), 1e12)
    parCle.set(cle, e)
  }
  return [...parCle.values()]
}

type Declaration = { nom: string; valeur: string; force: boolean }
function declarations(corps: string): Declaration[] {
  const sortie: Declaration[] = []
  for (const morceau of corps.split(';')) {
    const i = morceau.indexOf(':')
    if (i < 1) continue
    const nom = morceau.slice(0, i).trim().toLowerCase()
    if (!nom.startsWith('--') && nom !== 'color' && nom !== 'background' && nom !== 'background-color' && nom !== 'background-image') continue
    const brut = morceau.slice(i + 1).trim()
    sortie.push({ nom, valeur: brut.replace(/\s*!important\s*$/i, ''), force: /!important\s*$/i.test(brut) })
  }
  return sortie
}

function appliquer(e: Element, decls: Declaration[], poids: number) {
  for (const d of decls) {
    const r: Regle = { poids: d.force ? poids + 1e13 : poids, valeur: d.valeur }
    const bat = (avant?: Regle) => !avant || r.poids >= avant.poids
    if (d.nom.startsWith('--')) { if (bat(e.variables.get(d.nom))) e.variables.set(d.nom, r) }
    else if (d.nom === 'color') { if (bat(e.texte)) e.texte = r }
    else if (d.nom === 'background-image') { if (bat(e.image)) e.image = r }
    else { if (bat(e.fond)) e.fond = r; if (d.nom === 'background' && bat(e.image)) e.image = undefined }
  }
}

/** Découpe « a, b » en ignorant les virgules entre parenthèses. */
function decouper(selecteur: string): string[] {
  const sortie: string[] = []; let niveau = 0; let debut = 0
  for (let i = 0; i < selecteur.length; i++) {
    const c = selecteur[i]
    if (c === '\\') i++
    else if (c === '(' || c === '[') niveau++
    else if (c === ')' || c === ']') niveau--
    else if (c === ',' && niveau === 0) { sortie.push(selecteur.slice(debut, i)); debut = i + 1 }
  }
  sortie.push(selecteur.slice(debut))
  return sortie
}

/** Sélecteur → suite d'éléments ; `null` s'il vise un état (survol…), un pseudo-élément, ou une forme trop rare pour être suivie. */
function lireSelecteur(brut: string): Compose[] | null {
  let s = brut.trim()
  for (let i = 0; i < 3; i++) s = s.replace(/(?<!\\):(?:where|is)\(([^(),]*)\)/g, '$1')
  s = s.replace(/(?<!\\):not\((?:[^()]|\([^()]*\))*\)/g, '').replace(/(?<!\\):root\b/g, 'html').replace(/(?<!\\):(?:any-)?link\b/g, '').replace(/^:host\b/, 'html')
  if (/(?<!\\):/.test(s) || s.length > 400) return null
  const parties = s.split(/\s*(?<!\\)[>+~]\s*|\s+/).filter(Boolean)
  if (parties.length === 0) return null
  return parties.map(p => ({
    balise: p.match(/^[a-z][\w-]*/i)?.[0].toLowerCase() ?? '',
    id: p.replace(/\[[^\]]*\]/g, '').match(/(?<!\\)#([\w-]+)/)?.[1] ?? '',
    classes: [...p.replace(/(?<!\\)\[[^\]]*(?<!\\)\]/g, '').matchAll(/(?<!\\)\.((?:\\.|[\w-]|[^\x00-\x7f])+)/g)].map(m => m[1].replace(/\\/g, '')),
    attributs: [...p.matchAll(/(?<!\\)\[([^\]]*)(?<!\\)\]/g)].map(m => m[1]),
  }))
}

function attributConvient(e: Element, attribut: string): boolean {
  const m = attribut.match(/^\s*([\w-]+)\s*(?:([*^$~|]?)=\s*["']?([^"']*)["']?\s*)?$/)
  if (!m) return false
  if (m[1] === 'class' && m[3] !== undefined) {
    const classe = [...e.classes].join(' ')
    return m[2] === '^' ? classe.startsWith(m[3]) : classe.includes(m[3])
  }
  return m[3] === undefined ? new RegExp(`\\s${m[1]}(?:[\\s=]|$)`, 'i').test(e.attributs) : e.attributs.toLowerCase().includes(`${m[1]}="${m[3]}"`.toLowerCase())
}

const convient = (e: Element, c: Compose) =>
  (!c.balise || c.balise === e.balise) && (!c.id || c.id === e.id) && c.classes.every(x => e.classes.has(x)) && c.attributs.every(a => attributConvient(e, a))

function appliquerFeuilles(elements: Element[], regles: Bloc[]) {
  const parClasse = new Map<string, Element[]>(); const parBalise = new Map<string, Element[]>(); const parId = new Map<string, Element[]>()
  const ranger = (m: Map<string, Element[]>, cle: string, e: Element) => { const l = m.get(cle); if (l) l.push(e); else m.set(cle, [e]) }
  for (const e of elements) { ranger(parBalise, e.balise, e); if (e.id) ranger(parId, e.id, e); for (const c of e.classes) ranger(parClasse, c, e) }
  const present = (c: Compose) => (!c.balise || parBalise.has(c.balise)) && (!c.id || parId.has(c.id)) && c.classes.every(x => parClasse.has(x))
    && (c.attributs.length === 0 || (c.classes[0] ? parClasse.get(c.classes[0])! : parBalise.get(c.balise || 'html') ?? []).some(e => convient(e, c)))
  regles.forEach((r, ordre) => {
    const decls = declarations(r.corps)
    if (decls.length === 0) return
    for (const brut of decouper(r.selecteur)) {
      const s = lireSelecteur(brut)
      if (!s || !s.slice(0, -1).every(present)) continue
      const fin = s[s.length - 1]
      const candidats = fin.classes[0] ? parClasse.get(fin.classes[0]) : fin.id ? parId.get(fin.id) : fin.balise ? parBalise.get(fin.balise) : fin.attributs.length ? elements : null
      if (!candidats) continue
      const poids = s.reduce((n, c) => n + (c.id ? 1e4 : 0) + (c.classes.length + c.attributs.length) * 100 + (c.balise ? 1 : 0), 0) * 1e6 + ordre
      for (const e of candidats) if (convient(e, fin)) appliquer(e, decls, poids)
    }
  })
}

// ─── Choix des couleurs ─────────────────────────────────────────────────────

const MOTS = {
  fond: /^(?:background|bg|fond|body-bg|page-bg|surface-0)$/,
  carte: /^(?:card|cards|carte|surface|panel|bg-card|card-bg|background-card)$/,
  principale: /^(?:primary|primaire|main|brand|accent|accent-1|primary-color|brand-color|theme)$/,
  secondaire: /^(?:secondary|second|secondaire|accent-2|accent2|secondary-color|highlight)$/,
  texte: /^(?:text|foreground|fg|texte|body-color|text-color|font-color)$/,
}
type Cle = keyof typeof MOTS

function variablesNommees(globales: Variables): Partial<Record<Cle, string>> {
  const trouvees: Partial<Record<Cle, string>> = {}
  for (const [nom, valeur] of globales) {
    const n = nom.replace(/^--/, '').replace(/^(?:tw-|ion-|color-)/, '')
    const cle = (Object.keys(MOTS) as Cle[]).find(c => MOTS[c].test(n))
    if (!cle || trouvees[cle]) continue
    const hex = couleurDeVariable(valeur, globales)
    if (hex) trouvees[cle] = hex
  }
  return trouvees
}

const estVive = (hex: string) => saturation(hex) > 0.35 && luminance(hex) > 0.03 && luminance(hex) < 0.85
/** Écart entre la composante la plus forte et la plus faible : un jaune vif compte plus qu'un bleu-gris de texte. */
const eclat = (hex: string) => { const v = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)); return (Math.max(...v) - Math.min(...v)) / 255 }
const BOUTON = /(?:^|[-_\s])(?:btn|button|bouton|cta)(?:[-_\s]|$)/i
/** Jamais la charte du laveur : WhatsApp et Facebook, puis les couleurs d'usine de Hostinger, Bootstrap et WordPress. */
const PAS_LA_CHARTE = new Set(['#25d366', '#128c7e', '#1877f2', '#075e54', '#1ebe5d', '#20bd5a', '#673de6', '#5025d1', '#007bff', '#0693e3', '#00d084', '#cf2e2e'])
const PLAFOND_REPETITION = 6

type Bilan = { scores: Map<string, number>; paires: Map<string, string>; boutonsNeutres: Map<string, number> }

function compter(b: Bilan, hex: string, poids: number) {
  if (estVive(hex) && !PAS_LA_CHARTE.has(hex)) b.scores.set(hex, (b.scores.get(hex) ?? 0) + poids * eclat(hex))
}

function compterFond(b: Bilan, fond: Fond, poids: number, bouton: boolean) {
  const vives = fond.degrade.filter(estVive)
  if (vives[0]) { compter(b, vives[0], poids); if (vives[1] && vives[1] !== vives[0]) b.paires.set(vives[0], b.paires.get(vives[0]) ?? vives[1]) }
  if (fond.couleur) { compter(b, fond.couleur, poids); if (bouton) b.boutonsNeutres.set(fond.couleur, (b.boutonsNeutres.get(fond.couleur) ?? 0) + poids) }
}

function premier<V>(m: Map<V, number>, garder: (v: V) => boolean = () => true): V | null {
  return [...m.entries()].filter(([v]) => garder(v)).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
}

const PREMIERS_ELEMENTS = 12

/** Beaucoup de sites laissent `body` blanc et posent leur vrai fond sur la toute première boîte de la page. */
function fondEnveloppe(elements: Element[], fondDe: (e: Element) => string | null): string | null {
  for (const e of elements) {
    if (e.rang > PREMIERS_ELEMENTS || e.etranger || !/^(?:div|main)$/.test(e.balise)) continue
    if (!/(?:^|[-_\s])(?:page|site|wrapper|app|root|main|layout|min-h-screen)(?:[-_\s]|$)/i.test(`${e.id} ${[...e.classes].join(' ')}`)) continue
    const c = fondDe(e)
    if (c) return c
  }
  return null
}

/** Ou sur chacune de leurs sections : quand la plupart sont sombres, le site est sombre. Une section sans fond montre celui de la page. */
function fondSections(elements: Element[], fondDe: (e: Element) => string | null): string | null {
  const sombres = new Map<string, number>(); let nbSombres = 0; let total = 0
  for (const e of elements) {
    if (e.etranger || !(e.balise === 'section' || e.balise === 'footer' || /(?:^|\s)(?:e-parent|elementor-top-section|et_pb_section|vc_section|wp-block-cover|block)(?:\s|$)/.test([...e.classes].join(' ')))) continue
    total += e.nombre
    const c = fondDe(e)
    if (c && estSombre(c) && saturation(c) * luminance(c) < 0.05) { nbSombres += e.nombre; sombres.set(c, (sombres.get(c) ?? 0) + e.nombre) }
  }
  return total >= 3 && nbSombres > total / 2 ? premier(sombres) : null
}

export function extraireCouleursSite(html: string, feuilles: string[]): CouleursSite {
  const css = [...feuilles, ...[...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map(m => m[1])].join('\n')
  const regles = lireRegles(css)
  const elements = lireElements(html)
  const rendu = elements.reduce((n, e) => n + e.nombre, 0) >= ELEMENTS_MIN
  for (const balise of ['html', 'body']) {
    if (!elements.some(e => e.balise === balise)) elements.push({ balise, id: '', classes: new Set(), attributs: '', nombre: 1, rang: 0, etranger: false, variables: new Map() })
  }
  appliquerFeuilles(elements, regles)
  const racine = elements.find(e => e.balise === 'html')!; const corps = elements.find(e => e.balise === 'body')!

  // Variables de la page : celles de html et body, puis, pour les autres (thème clair posé en JavaScript…), leur première écriture.
  const globales: Variables = new Map()
  for (const e of [racine, corps]) for (const [nom, r] of e.variables) globales.set(nom, r.valeur)
  for (const r of regles) if (r.corps.includes('--')) for (const d of declarations(r.corps)) if (d.nom.startsWith('--') && !globales.has(d.nom)) globales.set(d.nom, d.valeur)
  const nommees = variablesNommees(globales)

  const fondDe = (e: Element): Fond => {
    const locales: Variables = new Map([...e.variables].map(([n, r]) => [n, r.valeur]))
    const image = e.image ? lireFond(resoudre(e.image.valeur, locales, globales)) : null
    return image && image.degrade.length > 0 ? image : lireFond(e.fond ? resoudre(e.fond.valeur, locales, globales) : '')
  }
  const texteDe = (e: Element) => e.texte ? versCouleur(resoudre(e.texte.valeur, new Map([...e.variables].map(([n, r]) => [n, r.valeur])), globales)) : null
  const aplat = (f: Fond) => f.couleur ?? f.degrade[0] ?? null

  const b: Bilan = { scores: new Map(), paires: new Map(), boutonsNeutres: new Map() }
  if (rendu) {
    for (const e of elements) {
      if (e.etranger || e === racine || e === corps) continue
      const n = Math.min(e.nombre, PLAFOND_REPETITION)
      const bouton = e.balise === 'button' || e.balise === 'a' || BOUTON.test([...e.classes].join(' ')) || /type\s*=\s*["']?submit/i.test(e.attributs)
      compterFond(b, fondDe(e), n * (bouton ? 6 : 2), bouton)
      const t = texteDe(e)
      if (t) compter(b, t, n)
    }
  } else {
    for (const r of regles) {
      if (ETRANGER.test(r.selecteur) || /:(?:hover|focus|active|disabled)/.test(r.selecteur)) continue
      const bouton = BOUTON.test(r.selecteur)
      for (const d of declarations(r.corps)) {
        if (d.nom.startsWith('--')) continue
        const v = resoudre(d.valeur, null, globales)
        if (d.nom === 'color') { const t = versCouleur(v); if (t) compter(b, t, 1) } else compterFond(b, lireFond(v), bouton ? 6 : 2, bouton)
      }
    }
  }

  // Wix écrit sa palette de la même façon partout : 11 = fond, 15 = texte, 18 = couleur de marque.
  const wix = globales.has('--color_11') && globales.has('--color_18')
  const deWix = (n: number) => wix ? couleurDeVariable(globales.get(`--color_${n}`) ?? '', globales) : null
  const marqueWix = deWix(18)

  const meta = html.match(/<meta[^>]+name=["']theme-color["'][^>]+content=["']([^"']+)["']/i) ?? html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']theme-color["']/i)
  const declare = aplat(fondDe(corps)) ?? aplat(fondDe(racine))
  let fond = deWix(11) ?? declare ?? (rendu ? '#ffffff' : nommees.fond ?? (meta ? versCouleur(meta[1]) : null) ?? COULEURS_SITE_PAR_DEFAUT.fond)
  if (rendu && !wix && luminance(fond) > 0.7) fond = fondEnveloppe(elements, e => aplat(fondDe(e))) ?? fondSections(elements, e => aplat(fondDe(e))) ?? fond
  const sombre = estSombre(fond)

  const nommee = nommees.principale && estVive(nommees.principale) && !PAS_LA_CHARTE.has(nommees.principale) ? nommees.principale : null
  // Le nom d'une variable ne suffit pas (les thèmes en livrent d'inutilisées), mais il départage deux couleurs vraiment utilisées.
  if (nommee && b.scores.has(nommee)) b.scores.set(nommee, b.scores.get(nommee)! * 1.5)
  const distincte = (c: string) => contraste(c, fond) > 1.25
  const principale = (marqueWix && estVive(marqueWix) ? marqueWix : null) ?? (rendu ? null : nommee) ?? premier(b.scores, distincte) ?? nommee
    ?? premier(b.boutonsNeutres, c => contraste(c, fond) > 3) ?? (rendu ? (sombre ? '#52525b' : '#18181b') : COULEURS_SITE_PAR_DEFAUT.principale)
  const meilleur = b.scores.get(principale) ?? 0
  const secondaire = (nommees.secondaire && estVive(nommees.secondaire) && (!rendu || (b.scores.get(nommees.secondaire) ?? 0) > 0) ? nommees.secondaire : null)
    ?? b.paires.get(principale)
    ?? premier(b.scores, c => c !== principale && distincte(c) && b.scores.get(c)! >= meilleur * 0.4)
    ?? melanger(principale, '#000000', 0.2)

  const proche = (c: string | null | undefined): c is string => !!c && c !== fond && Math.abs(luminance(c) - luminance(fond)) < 0.2 && eclat(c) <= eclat(fond) + 0.04
  const carte = [nommees.carte, ...elements.filter(e => /card|carte|tile/i.test([...e.classes].join(' '))).map(e => aplat(fondDe(e)))].find(proche)
    ?? (sombre ? melanger(fond, '#ffffff', 0.07) : luminance(fond) < 0.98 ? '#ffffff' : melanger(fond, '#000000', 0.04))
  const texte = [texteDe(corps), deWix(15), nommees.texte].find(c => c && contraste(c, fond) >= 4.5 && contraste(c, carte) >= 4.5) ?? (sombre ? '#f4f4f5' : '#18181b')

  // Dégradé seulement si la couleur secondaire vient d'un vrai dégradé posé avec la principale.
  const degrade = !!b.paires.get(principale) && secondaire === b.paires.get(principale)
  return { fond, carte, principale, secondaire, texte, degrade }
}
