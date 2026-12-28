import { urlPubliqueResolue } from '@/lib/googleReviews'
import type { MesurePage } from '@/lib/couleursRendues'

// Ouvre le site du laveur dans un vrai navigateur (Chromium sans écran) et mesure ce qui s'y affiche : l'aire de chaque fond, la couleur
// et la taille de chaque bouton, la couleur de chaque texte (lib/couleursRendues.ts en tire les couleurs). Le 2026-12-28, essayé sur une
// centaine de sites : bien plus juste que la lecture du CSS seul (lib/couleursPage.ts), qui reste le repli si le navigateur échoue.
//
// Sur Vercel, le Chromium vient de @sparticuz/chromium (décompressé dans /tmp au premier appel) ; en local, celui de Playwright.
// Sécurité : l'adresse vient d'un formulaire. Chaque requête de la page est refusée si son hôte n'est pas public (même règle que
// lib/lireSiteLaveur.ts), y compris l'adresse finale après redirection. Images, vidéos et polices ne sont pas téléchargées.

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'
/** Sous ce nombre d'éléments affichés, la page n'a pas vraiment chargé : mieux vaut la lecture du CSS. */
const ELEMENTS_MIN = 25

type Resoudre = Parameters<typeof urlPubliqueResolue>[1]
type MesureBrute = MesurePage & { controle: boolean; nbElements: number }

async function lancer() {
  const { chromium } = await import('playwright-core')
  if (process.env.VERCEL) {
    const Chromium = (await import('@sparticuz/chromium')).default
    return chromium.launch({ executablePath: await Chromium.executablePath(), args: Chromium.args, headless: true })
  }
  return chromium.launch({ headless: true })
}

/**
 * Mesure la page affichée. `null` quand le navigateur ne peut rien dire de fiable : page de contrôle anti-robot, page presque vide,
 * redirection vers une adresse non publique. Lève une erreur si le navigateur lui-même ne démarre pas.
 */
export async function mesurerSite(adresse: string, resoudre?: Resoudre): Promise<MesurePage | null> {
  const navigateur = await lancer()
  try {
    const contexte = await navigateur.newContext({ viewport: { width: 1280, height: 900 }, userAgent: UA, locale: 'fr-FR', serviceWorkers: 'block' })
    const page = await contexte.newPage()
    const hotes = new Map<string, Promise<boolean>>()
    await page.route('**/*', async route => {
      const requete = route.request()
      if (['image', 'media', 'font'].includes(requete.resourceType())) return route.abort()
      const url = requete.url()
      if (url.startsWith('data:')) return route.continue()
      if (!/^https?:\/\//i.test(url)) return route.abort()
      const hote = new URL(url).host
      let publique = hotes.get(hote)
      if (!publique) { publique = urlPubliqueResolue(url, resoudre); hotes.set(hote, publique) }
      return (await publique) ? route.continue() : route.abort()
    })
    await page.goto(adresse, { waitUntil: 'domcontentloaded', timeout: 15_000 })
    await page.waitForLoadState('load', { timeout: 6_000 }).catch(() => {})
    await page.waitForTimeout(1_200)
    if (!(await urlPubliqueResolue(page.url(), resoudre))) return null
    const mesure = await page.evaluate(MESURE) as MesureBrute
    if (mesure.controle || mesure.nbElements < ELEMENTS_MIN) return null
    return mesure
  } finally {
    await navigateur.close().catch(() => {})
  }
}

// Exécuté DANS la page. Écrit en JavaScript simple, sans dépendance : il est envoyé tel quel au navigateur.
const MESURE = String.raw`(() => {
  const nomDe = e => (e.id || '') + ' ' + ((e.getAttribute && e.getAttribute('class')) || '')
  const RETIRER = /cookie|consent|gdpr|rgpd|cmplz|tarteaucitron|axeptio|didomi|cookiebot|onetrust|iubenda|borlabs|modal|popup|pop-up|newsletter|lightbox|elementor-popup/i
  for (const e of [...document.body.querySelectorAll('*')]) {
    if (!e.isConnected) continue
    const cs = getComputedStyle(e)
    if (cs.position !== 'fixed' && cs.position !== 'absolute' && cs.position !== 'sticky') continue
    const r = e.getBoundingClientRect()
    const couvre = cs.position === 'fixed' && (parseInt(cs.zIndex) || 0) >= 10 && r.width * r.height > innerWidth * innerHeight * 0.35
    if (couvre || (RETIRER.test(nomDe(e)) && cs.position !== 'sticky')) e.remove()
  }
  document.documentElement.style.overflow = ''; document.body.style.overflow = ''
  const ETR = /cookie|consent|gdpr|rgpd|cmplz|tarteaucitron|axeptio|didomi|\bcky|moove|borlabs|cookiebot|onetrust|iubenda|whats-?app|\bwa[-_]|joinchat|facebook|instagram|tiktok|youtube|trustpilot|google|recaptcha|grecaptcha|crisp|tawk|intercom|hubspot|zendesk|messenger|elfsight|tidio|chat-widget|livechat|skip-link|screen-reader|sr-only|modal|popup|newsletter/i
  const cv = document.createElement('canvas'); cv.width = cv.height = 1
  const cx = cv.getContext('2d', { willReadFrequently: true })
  const cache = new Map()
  const hex = v => {
    if (!v || v === 'transparent' || v === 'none') return null
    if (cache.has(v)) return cache.get(v)
    cx.fillStyle = '#010203'; cx.fillStyle = v
    let h = null
    if (cx.fillStyle !== '#010203' || /^#010203$/i.test(v)) {
      cx.clearRect(0, 0, 1, 1); cx.fillRect(0, 0, 1, 1)
      const d = cx.getImageData(0, 0, 1, 1).data
      h = d[3] < 128 ? null : '#' + [d[0], d[1], d[2]].map(x => x.toString(16).padStart(2, '0')).join('')
    }
    cache.set(v, h); return h
  }
  const RE_C = /(?:rgba?|hsla?|oklch|oklab|lab|lch|color)\([^()]*\)|#[0-9a-f]{3,8}\b/gi
  const etrCache = new WeakMap()
  const etranger = e => {
    if (!e || e.nodeType !== 1) return false
    if (etrCache.has(e)) return etrCache.get(e)
    const v = (e !== document.body && e !== document.documentElement && ETR.test(nomDe(e))) || etranger(e.parentElement)
    etrCache.set(e, v); return v
  }
  const fixeCache = new WeakMap()
  const fixe = e => {
    if (!e || e.nodeType !== 1) return false
    if (fixeCache.has(e)) return fixeCache.get(e)
    const p = getComputedStyle(e).position
    const v = p === 'fixed' || p === 'sticky' || fixe(e.parentElement)
    fixeCache.set(e, v); return v
  }
  const docFond = hex(getComputedStyle(document.documentElement).backgroundColor) ?? hex(getComputedStyle(document.body).backgroundColor) ?? '#ffffff'
  const peintCache = new WeakMap()
  const peint = el => {
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
      if (peintCache.has(e)) return peintCache.get(e)
      let r = null
      if (/^(IMG|VIDEO|CANVAS|PICTURE|IFRAME|svg|OBJECT|EMBED)$/i.test(e.tagName)) r = { image: true, el: e }
      else {
        const cs = getComputedStyle(e)
        const bi = cs.backgroundImage
        if (bi && bi !== 'none') {
          if (/url\(/.test(bi)) r = { image: true, el: e }
          else { const cols = (bi.match(RE_C) || []).map(hex).filter(Boolean); if (cols.length) r = { couleur: cols[0], degrade: cols, el: e } }
        }
        if (!r) { const c = hex(cs.backgroundColor); if (c) r = { couleur: c, el: e } }
      }
      if (r) { peintCache.set(e, r); return r }
    }
    return { couleur: docFond, el: document.documentElement }
  }
  // 1. Fonds peints, par échantillonnage de la page entière (écran par écran).
  const fonds = new Map(); const surfaces = new Map()
  const H = Math.min(document.documentElement.scrollHeight, 9000); const vw = innerWidth; const vh = innerHeight
  const PAS = 20
  let ecrans = 0
  for (let y0 = 0; y0 < H; y0 += vh) {
    window.scrollTo(0, y0)
    const reel = window.scrollY
    for (let y = PAS / 2; y < vh && reel + y < H; y += PAS) for (let x = PAS / 2; x < vw; x += PAS) {
      const el = document.elementFromPoint(x, y)
      if (!el || etranger(el)) continue
      if (ecrans > 0 && fixe(el)) continue
      const p = peint(el)
      const cle = p.image ? 'image' : p.couleur
      const poids = reel + y < vh ? 2 : 1
      fonds.set(cle, (fonds.get(cle) || 0) + poids)
      if (!p.image && p.el) surfaces.set(p.el, (surfaces.get(p.el) || 0) + poids)
    }
    ecrans++
  }
  window.scrollTo(0, 0)
  // Surfaces (pour les cartes) : couleur, aire, arrondi/ombre
  const cartes = []
  for (const [e, n] of surfaces) {
    if (e === document.documentElement || e === document.body) continue
    const cs = getComputedStyle(e); const p = peintCache.get(e)
    const r = e.getBoundingClientRect()
    const arrondi = parseFloat(cs.borderTopLeftRadius) || 0
    const ombre = cs.boxShadow && cs.boxShadow !== 'none'
    if ((arrondi >= 6 || ombre) && r.width < vw * 0.8) cartes.push({ c: p.couleur, n })
  }
  // 2. Boutons et liens qui ressemblent à des boutons
  const boutons = []
  for (const b of document.querySelectorAll('a, button, input[type=submit], input[type=button], [role=button], .btn, .button, [class*="btn"], [class*="button"]')) {
    if (etranger(b)) continue
    if (/\b(?:accepter|j[’']accepte|tout accepter|refuser|tout refuser|personnaliser|paramétrer|cookies?|consent)/i.test(b.textContent || '')) continue
    if (/wa\.me|whatsapp|facebook\.com|instagram\.com|tiktok\.com|youtube\.com|google\.[a-z]+\/maps|g\.page|linkedin/i.test(b.getAttribute('href') || '')) continue
    const r = b.getBoundingClientRect()
    if (r.width < 40 || r.height < 22 || r.width > 720 || r.height > 160) continue
    const cs = getComputedStyle(b)
    if (cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.3) continue
    let fond = null; let deg = null
    const bi = cs.backgroundImage
    if (bi && bi !== 'none' && !/url\(/.test(bi)) { const cols = [...new Set((bi.match(RE_C) || []).map(hex).filter(Boolean))]; if (cols.length) { fond = cols[0]; if (cols.length > 1) deg = cols } }
    if (!fond) fond = hex(cs.backgroundColor)
    const dessous = b.parentElement ? peint(b.parentElement).couleur : docFond
    const haut = r.top + scrollY < vh * 1.1
    const bord = parseFloat(cs.borderTopWidth) >= 1 ? hex(cs.borderTopColor) : null
    if (fond && fond !== dessous) boutons.push({ c: fond, deg, aire: r.width * r.height, haut, texte: hex(cs.color) })
    else if (bord && bord !== dessous) boutons.push({ c: bord, aire: r.width * r.height * 0.35, haut, contour: true })
  }
  // 3. Textes
  const textes = new Map()
  const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  let nb = 0
  while (tw.nextNode() && nb < 6000) {
    const t = tw.currentNode; const s = t.textContent.trim()
    if (s.length < 2) continue
    const e = t.parentElement
    if (!e || etranger(e) || /^(SCRIPT|STYLE|NOSCRIPT)$/.test(e.tagName)) continue
    const r = e.getBoundingClientRect(); if (r.width === 0 || r.height === 0) continue
    const cs = getComputedStyle(e); if (cs.visibility === 'hidden') continue
    const fs = parseFloat(cs.fontSize) || 16
    let c = hex(cs.color)
    // texte en dégradé (background-clip: text)
    if ((cs.webkitBackgroundClip === 'text' || cs.backgroundClip === 'text') && cs.backgroundImage !== 'none') { const cols = (cs.backgroundImage.match(RE_C) || []).map(hex).filter(Boolean); if (cols[0]) c = cols[0] }
    if (!c) continue
    const k = c + '|' + (fs > 22 ? 'titre' : 'corps')
    textes.set(k, (textes.get(k) || 0) + s.length * fs * fs / 256)
    nb++
  }
  const texteBrut = (document.body.innerText || '').slice(0, 3000)
  const controle = /confirm you are human|verify you are human|just a moment|checking your browser|attention required|access denied|un instant|vérification de sécurité|are you a robot|captcha|êtes humain|êtes un robot|été bloqué|accès temporairement restreint|temporairement suspendue/i.test(texteBrut + ' ' + document.title)
  const nbElements = document.querySelectorAll('body *').length
  const meta = document.querySelector('meta[name="theme-color"]')?.content || null
  return {
    docFond, meta, ecrans, controle, nbElements,
    fonds: [...fonds].map(([c, n]) => ({ c, n })).sort((a, b) => b.n - a.n),
    cartes, boutons,
    textes: [...textes].map(([k, n]) => ({ c: k.split('|')[0], titre: k.endsWith('titre'), n })).sort((a, b) => b.n - a.n),
  }
})()`
