import { describe, it, expect } from 'vitest'
import {
  lienWhatsAppCarte, cleRepereCarte, jetonRetenuValide, couleurMarque, texteSurFond, initialeIcone, manifesteCarte,
} from './carteFideliteAcces'

describe('lienWhatsAppCarte', () => {
  it('prérempli le message et met le numéro au format international', () => {
    const l = lienWhatsAppCarte('0694 12 34 56', 'Bonjour, voici ma carte : https://x.fr/fidelite/abc')
    expect(l).toBe('https://wa.me/594694123456?text=' + encodeURIComponent('Bonjour, voici ma carte : https://x.fr/fidelite/abc'))
  })
  it('refuse un numéro vide ou trop court', () => {
    expect(lienWhatsAppCarte('', 'x')).toBeNull()
    expect(lienWhatsAppCarte(null, 'x')).toBeNull()
    expect(lienWhatsAppCarte('12', 'x')).toBeNull()
  })
})

describe('repère sur le téléphone', () => {
  it('range par laveur', () => {
    expect(cleRepereCarte('auto-clean')).toBe('wb-carte:auto-clean')
  })
  it('n’accepte qu’un vrai jeton', () => {
    expect(jetonRetenuValide('abcDEF1234567890abcDEF12')).toBe(true)
    expect(jetonRetenuValide('court')).toBe(false)
    expect(jetonRetenuValide('<script>alert(1)</script>')).toBe(false)
    expect(jetonRetenuValide(null)).toBe(false)
  })
})

describe('carte installable', () => {
  it('prend la couleur de marque valide, sinon le bleu WashBoard', () => {
    expect(couleurMarque('#12AB34')).toBe('#12AB34')
    expect(couleurMarque('rouge')).toBe('#1651E8')
    expect(couleurMarque(null)).toBe('#1651E8')
  })
  it('choisit un texte lisible', () => {
    expect(texteSurFond('#FFFFFF')).toBe('#16161A')
    expect(texteSurFond('#101010')).toBe('#FFFFFF')
  })
  it('met la première lettre en majuscule, sans accent', () => {
    expect(initialeIcone('Éclat Auto')).toBe('E')
    expect(initialeIcone('  zen')).toBe('Z')
    expect(initialeIcone('洗车')).toBe('W')
    expect(initialeIcone(undefined)).toBe('W')
  })
  it('limite la carte à celle du client', () => {
    const m = manifesteCarte('JETON', 'Mon Lavage Mobile Pro', '#112233')
    expect(m.start_url).toBe('/fidelite/JETON')
    expect(m.scope).toBe('/fidelite/JETON')
    expect(m.id).toBe('/fidelite/JETON')
    expect(m.short_name).toBe('Mon Lavage M')
    expect(m.theme_color).toBe('#112233')
    expect(m.icons.map(i => i.sizes)).toEqual(['192x192', '512x512', '512x512'])
    expect(m.icons[2].purpose).toBe('maskable')
    expect(m.icons[2].src).toContain('masque=1')
  })
})
