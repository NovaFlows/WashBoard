import { extraireCouleursSite, versCouleur } from './couleursPage'
import { describe, it, expect, vi, afterEach } from 'vitest'

// Le vrai navigateur n'est pas lancé ici (lib/lireSiteNavigateur.ts) : chaque test dit ce qu'il aurait mesuré.
const { mesurerSite } = vi.hoisted(() => ({ mesurerSite: vi.fn() }))
vi.mock('./lireSiteNavigateur', () => ({ mesurerSite }))
import {
  themeSite, versHexSur6, contraste, COULEURS_SITE_PAR_DEFAUT, type CouleursSite,
} from './couleursSite'
import { couleursSiteAppliquees, lireCouleursSite } from './couleursSiteSchema'
import { couleursDuSite, normaliserAdresseSite } from './lireSiteLaveur'

// Variables CSS de vista-clean.fr (le site d'exemple d'Alexandre, 2026-12-15).
const CSS_VISTA = `:root{--primary:#a855f7;--second:#ec4899;--accent3:#ef4444;--background:#08060c;--background-violet:#130d1a;--card:#100c18;
--border:rgba(168,85,247,.12);--muted:#8f9bb8;--gradient:linear-gradient(135deg,#a855f7,#ec4899 55%,#ef4444)}`

describe('versHexSur6', () => {
  it('lit #rgb, #rrggbb, #rrggbbaa et rgb()', () => {
    expect(versHexSur6('#abc')).toBe('#aabbcc')
    expect(versHexSur6('#A855F7')).toBe('#a855f7')
    expect(versHexSur6('#a855f780')).toBe('#a855f7')
    expect(versHexSur6('rgb(168, 85, 247)')).toBe('#a855f7')
    expect(versHexSur6('rgba(168 85 247 / .5)')).toBe('#a855f7')
    expect(versHexSur6('red')).toBeNull()
  })
})

describe('extraireCouleursSite', () => {
  it('lit les variables nommées du site de Vista Clean', () => {
    const c = extraireCouleursSite('<html></html>', [CSS_VISTA])
    expect(c.principale).toBe('#a855f7')
    expect(c.secondaire).toBe('#ec4899')
    expect(c.fond).toBe('#08060c')
    expect(c.carte).toBe('#100c18')
  })
  it('à défaut de variables, prend la couleur la plus portée, puis sa voisine de dégradé', () => {
    const css = '.a{color:#ff3d8b}.b{background:#ff3d8b}.c{background:linear-gradient(100deg,#8b3dff,#ff3d8b)}body{background:#000}'
    const c = extraireCouleursSite('<meta name="theme-color" content="#08060c">', [css])
    expect(c.fond).toBe('#000000') // ce que `body` déclare passe avant theme-color
    expect(c.principale).toBe('#ff3d8b')
    expect(c.secondaire).toBe('#8b3dff')
  })
  it('site clair : le fond déclaré par `body`, la couleur la plus utilisée, ni `--dark` ni le dégradé pâle', () => {
    const css = ':root{--dark:#0b1524;--white:#fff;--blue:#3d80d1;--blue-d:#2a68b8}body{background:var(--white);color:var(--dark)}'
      + '.hero{background:linear-gradient(180deg,#eef4fc,#f8fafb)}.btn{background:linear-gradient(135deg,var(--blue),var(--blue-d))}' + 'a{color:var(--blue)}'.repeat(6)
    expect(extraireCouleursSite('', [css])).toMatchObject({ fond: '#ffffff', principale: '#3d80d1', secondaire: '#2a68b8', texte: '#0b1524' })
  })
  it('site Wix : lit sa palette numérotée', () => {
    const css = ':root{--color_11:255,255,255;--color_15:20,20,20;--color_18:200,30,40}body{background:#000}.x{color:rgb(var(--color_18))}'
    expect(extraireCouleursSite('', [css])).toMatchObject({ fond: '#ffffff', principale: '#c81e28', texte: '#141414' })
  })
  it('des variables qui se renvoient l’une à l’autre ne bloquent pas la lecture', () => {
    expect(extraireCouleursSite('', [':root{--a:var(--b);--b:var(--a)}body{background:var(--a)}']).fond).toBe(COULEURS_SITE_PAR_DEFAUT.fond)
  })
  // Une vraie page : assez d'éléments pour que ce soit eux, et non les variables, qui décident.
  const page = (classeBody: string, contenu: string) => `<html><body class="${classeBody}">${contenu}${'<p>texte</p>'.repeat(30)}</body></html>`
  it('ignore les couleurs livrées par le thème mais portées par aucun élément', () => {
    const css = ':root{--primary:#ff00aa}.has-red{color:#cf2e2e}.badge-vert{background:#00aa00}.btn-x{background:#1a6dd6}.btn-x:hover{background:#ff8800}'
    expect(extraireCouleursSite(page('', '<a class="btn-x">Réserver</a>'), [css])).toMatchObject({ fond: '#ffffff', principale: '#1a6dd6' })
  })
  it('la règle la plus précise gagne, et le mode sombre comme l’impression sont ignorés', () => {
    const css = '.btn{background:#1a6dd6}.hero .btn.fort{background:#d61a3c}@media (prefers-color-scheme:dark){body{background:#000}}@media print{.btn{background:#00ff00}}@media (min-width:600px){body{background:hsl(40 30% 96%)}}'
    const c = extraireCouleursSite(page('', '<div class="hero"><button class="btn fort">Réserver</button></div>'), [css])
    expect(c.principale).toBe('#d61a3c')
    expect(c.fond).toBe('#f8f6f2')
  })
  it('ni le bouton WhatsApp ni le bandeau de cookies ne donnent la couleur', () => {
    const css = '.wa{background:#25d366}.cookie-ok{background:#ff0000}.lien{color:#1a6dd6}'
    expect(extraireCouleursSite(page('', '<a class="wa">x</a><button class="cookie-ok">ok</button><a class="lien">y</a>'), [css]).principale).toBe('#1a6dd6')
  })
  it('sections presque toutes noires sur un `body` blanc : le site est sombre', () => {
    const css = 'body{background:#fff}.n{background:#111}'
    expect(extraireCouleursSite(page('', '<section class="n"></section>'.repeat(4) + '<section></section>'), [css]).fond).toBe('#111111')
  })
  it('versCouleur : hsl, oklch, transparence', () => {
    expect(versCouleur('hsl(0 100% 50%)')).toBe('#ff0000')
    expect(versCouleur('oklch(1 0 0)')).toBe('#ffffff')
    expect(versCouleur('rgba(0,0,0,.2)')).toBeNull()
    expect(versCouleur('rgb(10 20 30 / 1)')).toBe('#0a141e')
  })
  it('un site sans rien d’exploitable donne des couleurs par défaut lisibles', () => {
    const c = extraireCouleursSite('<html></html>', [])
    expect(c.fond).toBe(COULEURS_SITE_PAR_DEFAUT.fond)
    expect(contraste(c.texte, c.fond)).toBeGreaterThanOrEqual(4.5)
  })
  it('écarte un texte illisible sur le fond', () => {
    const c = extraireCouleursSite('', [':root{--background:#08060c;--text:#0a0a0a}'])
    expect(contraste(c.texte, c.fond)).toBeGreaterThanOrEqual(4.5)
  })
})

describe('themeSite', () => {
  const vista: CouleursSite = { fond: '#08060c', carte: '#100c18', principale: '#a855f7', secondaire: '#ec4899', texte: '#f4f4f5' }
  it('page sombre : redéfinit les gris, pose le dégradé et force un texte lisible', () => {
    const t = themeSite(vista)
    expect(t.sombre).toBe(true)
    expect(t.style).toMatchObject({ '--color-zinc-950': '#08060c', '--color-zinc-900': '#100c18', '--color-slate-900': '#100c18' })
    expect(t.degrade).toContain('linear-gradient')
  })
  it('garde la couleur exacte du site : sur un jaune, c’est le texte qui passe en noir', () => {
    const t = themeSite({ ...vista, fond: '#ffffff', texte: '#111111', principale: '#ffee00', secondaire: '#ffcc00' })
    expect(t.degrade).toBe('linear-gradient(135deg, #ffee00, #ffcc00)')
    expect(t.texteSombre).toBe(true)
    expect(t.style).toMatchObject({ '--site-sur-principale': '#111111' })
    // Bordures et cases cochées, elles, doivent se voir sur le fond blanc.
    expect(contraste(t.principale, '#ffffff')).toBeGreaterThanOrEqual(3)
  })
  it('sans dégradé : la couleur principale unie partout, texte blanc sur une couleur foncée', () => {
    const t = themeSite({ ...vista, degrade: false })
    expect(t.degrade).toBe('linear-gradient(#a855f7, #a855f7)')
    expect(t.texteSombre).toBe(false)
    expect(t.style).toMatchObject({ '--site-sur-principale': '#ffffff' })
  })
  it('des couleurs enregistrées avant le choix du dégradé le gardent', () => {
    expect(themeSite(vista).degrade).toContain('#ec4899')
  })
  it('fond clair : seules les couleurs de bouton changent, les gris restent', () => {
    const t = themeSite({ ...vista, fond: '#ffffff', texte: '#111111' })
    expect(t.sombre).toBe(false)
    expect(t.style).not.toHaveProperty('--color-zinc-950')
    expect(t.style).toHaveProperty('--booking-accent')
  })
})

describe('couleursSiteAppliquees', () => {
  const couleurs: CouleursSite = { fond: '#08060c', carte: '#100c18', principale: '#a855f7', secondaire: '#ec4899', texte: '#f4f4f5' }
  const fiche = { booking_page_mode: 'default', couleurs_site: couleurs, couleurs_site_actives: true }
  it('s’applique au Pro qui l’a activée', () => expect(couleursSiteAppliquees(fiche, true)).toEqual(couleurs))
  it('plus appliquée hors Pro, mais les couleurs restent en base', () => expect(couleursSiteAppliquees(fiche, false)).toBeNull())
  it('jamais sur la page personnalisée', () => expect(couleursSiteAppliquees({ ...fiche, booking_page_mode: 'custom' }, true)).toBeNull())
  it('rien si éteinte ou si les couleurs sont abîmées', () => {
    expect(couleursSiteAppliquees({ ...fiche, couleurs_site_actives: false }, true)).toBeNull()
    expect(couleursSiteAppliquees({ ...fiche, couleurs_site: { fond: 'rouge' } }, true)).toBeNull()
    expect(lireCouleursSite(null)).toBeNull()
  })
  it('lit le choix du dégradé, et refuse une valeur qui n’en est pas un', () => {
    expect(lireCouleursSite({ ...couleurs, degrade: false })).toEqual({ ...couleurs, degrade: false })
    expect(lireCouleursSite({ ...couleurs, degrade: 'oui' })).toBeNull()
  })
})

describe('lecture d’un site', () => {
  afterEach(() => { vi.unstubAllGlobals(); mesurerSite.mockReset() })

  it('normalise l’adresse saisie', () => {
    expect(normaliserAdresseSite('vista-clean.fr/reservation')).toBe('https://vista-clean.fr/reservation')
    expect(normaliserAdresseSite('ftp://x.fr')).toBeNull()
    expect(normaliserAdresseSite('')).toBeNull()
  })

  it('lit la page et sa feuille de style', async () => {
    const reponses: Record<string, string> = {
      'https://vista-clean.fr/': '<link rel="stylesheet" href="/_nuxt/entry.css">',
      'https://vista-clean.fr/_nuxt/entry.css': CSS_VISTA,
    }
    vi.stubGlobal('fetch', vi.fn(async (u: string) => new Response(reponses[u] ?? '', { status: reponses[u] ? 200 : 404 })))
    mesurerSite.mockResolvedValue(null) // page de contrôle anti-robot, par exemple : on lit le CSS
    const c = await couleursDuSite('https://vista-clean.fr/', async () => [{ address: '203.0.113.5' }])
    expect(c.principale).toBe('#a855f7')
  })

  it('prend d’abord ce que le navigateur a vu', async () => {
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    mesurerSite.mockResolvedValue({
      docFond: '#ffffff', meta: null, cartes: [], textes: [{ c: '#222222', titre: false, n: 5000 }],
      fonds: [{ c: '#ffffff', n: 3000 }], boutons: [{ c: '#e4572e', aire: 9000, haut: true }],
    })
    const c = await couleursDuSite('https://exemple.fr/', async () => [{ address: '203.0.113.5' }])
    expect(c).toMatchObject({ fond: '#ffffff', principale: '#e4572e', degrade: false, texte: '#222222' })
    expect(fetch).not.toHaveBeenCalled()
  })

  it('si le navigateur ne démarre pas, la lecture du CSS prend le relais', async () => {
    mesurerSite.mockRejectedValue(new Error('Chromium absent'))
    vi.stubGlobal('fetch', vi.fn(async () => new Response(`<style>${CSS_VISTA}</style>`, { status: 200 })))
    const c = await couleursDuSite('https://vista-clean.fr/', async () => [{ address: '203.0.113.5' }])
    expect(c.principale).toBe('#a855f7')
  })

  it('refuse un site qui pointe vers une adresse interne, y compris après une redirection', async () => {
    const f = vi.fn(async () => new Response('', { status: 302, headers: { location: 'http://intranet.local/' } }))
    vi.stubGlobal('fetch', f)
    const resoudre = async (h: string) => [{ address: h === 'intranet.local' ? '10.0.0.5' : '203.0.113.5' }]
    await expect(couleursDuSite('https://exemple.fr/', resoudre)).rejects.toThrow()
    expect(f).toHaveBeenCalledTimes(1)
    await expect(couleursDuSite('https://exemple.fr/', async () => [{ address: '127.0.0.1' }])).rejects.toThrow()
  })
})
