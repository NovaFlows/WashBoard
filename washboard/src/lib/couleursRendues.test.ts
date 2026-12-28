import { describe, it, expect } from 'vitest'
import { choisirCouleurs, type MesurePage } from './couleursRendues'
import { contraste } from './couleursSite'

// Mesures simplifiées de ce qu'un navigateur voit (lib/lireSiteNavigateur.ts). Unités : points d'échantillonnage pour les fonds,
// pixels pour les boutons, surface de lettres pour les textes. Cas tirés des sites essayés le 2026-12-28.
const page = (m: Partial<MesurePage>): MesurePage => ({
  docFond: '#ffffff', meta: null, cartes: [], boutons: [], textes: [{ c: '#1d1e20', titre: false, n: 6000 }],
  fonds: [{ c: '#ffffff', n: 20_000 }], ...m,
})

describe('choisirCouleurs', () => {
  it('site clair à boutons orange : fond blanc, orange uni, pas de dégradé', () => {
    const c = choisirCouleurs(page({ boutons: [{ c: '#e38707', aire: 9000, haut: true }, { c: '#e38707', aire: 9000, haut: false }] }))
    expect(c).toMatchObject({ fond: '#ffffff', principale: '#e38707', degrade: false, texte: '#1d1e20' })
  })

  it('le dégradé n’est retenu que si les boutons du site en ont un', () => {
    const c = choisirCouleurs(page({
      fonds: [{ c: '#0b0b0d', n: 20_000 }], textes: [{ c: '#ffffff', titre: false, n: 6000 }],
      boutons: [{ c: '#d4111c', deg: ['#d4111c', '#ff3a45'], aire: 12_000, haut: true }],
    }))
    expect(c).toMatchObject({ fond: '#0b0b0d', principale: '#d4111c', secondaire: '#ff3a45', degrade: true, texte: '#ffffff' })
  })

  it('une couleur qui habille une grande partie de la page passe devant un petit bouton', () => {
    const c = choisirCouleurs(page({
      fonds: [{ c: '#8c52ff', n: 5000 }, { c: '#ffffff', n: 6500 }],
      boutons: [{ c: '#f0d720', aire: 14_500, haut: false }],
    }))
    expect(c).toMatchObject({ principale: '#8c52ff', secondaire: '#f0d720' })
  })

  it('des boutons noirs bien plus présents qu’un bouton de couleur : le noir est la charte', () => {
    const c = choisirCouleurs(page({ boutons: [{ c: '#110f15', aire: 40_000, haut: false }, { c: '#110f15', aire: 20_000, haut: false }, { c: '#d8bcf1', aire: 3700, haut: true }] }))
    expect(c.principale).toBe('#110f15')
  })

  it('ni WhatsApp ni un bandeau qui n’est pas le laveur ne donnent la couleur', () => {
    const c = choisirCouleurs(page({ boutons: [{ c: '#25d366', aire: 30_000, haut: true }, { c: '#1a6dd6', aire: 6000, haut: true }] }))
    expect(c.principale).toBe('#1a6dd6')
  })

  it('un jaune vif sur fond blanc compte, malgré son faible contraste', () => {
    const c = choisirCouleurs(page({ fonds: [{ c: '#ffffff', n: 20_000 }, { c: '#fff70a', n: 4000 }] }))
    expect(c.principale).toBe('#fff70a')
  })

  it('site sombre : le fond des sections l’emporte sur un body blanc, et le texte reste lisible', () => {
    const c = choisirCouleurs(page({
      fonds: [{ c: '#0a0a09', n: 18_000 }, { c: '#ffffff', n: 2000 }], textes: [{ c: '#0a0a0a', titre: false, n: 9000 }],
      boutons: [{ c: '#c8a96e', aire: 8000, haut: true }],
    }))
    expect(c.fond).toBe('#0a0a09')
    expect(c.principale).toBe('#c8a96e')
    expect(contraste(c.texte, c.fond)).toBeGreaterThanOrEqual(4.5)
  })

  it('rien de coloré : des couleurs neutres lisibles', () => {
    const c = choisirCouleurs(page({}))
    expect(c.fond).toBe('#ffffff')
    expect(contraste(c.principale, c.fond)).toBeGreaterThanOrEqual(3)
  })
})
