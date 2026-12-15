import { describe, it, expect } from 'vitest'
import { adresseDestination, lienCourtOuvert, sourceDuVisiteur } from './lienCourt'

const UA_INSTAGRAM = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 330.0.0.35.108'
const UA_TIKTOK = 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36 musical_ly_2023 BytedanceWebview/d8a21c6'
const UA_FACEBOOK = 'Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Mobile/15E148 [FBAN/FBIOS;FBAV/450.0.0.0.0]'
const UA_SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'

describe('sourceDuVisiteur', () => {
  it('reconnaît le navigateur intégré d’Instagram, TikTok et Facebook', () => {
    expect(sourceDuVisiteur({ userAgent: UA_INSTAGRAM })).toBe('instagram')
    expect(sourceDuVisiteur({ userAgent: UA_TIKTOK })).toBe('tiktok')
    expect(sourceDuVisiteur({ userAgent: UA_FACEBOOK })).toBe('facebook')
  })
  it('à défaut, lit la page d’origine', () => {
    expect(sourceDuVisiteur({ userAgent: UA_SAFARI, referer: 'https://l.instagram.com/?u=…' })).toBe('instagram')
    expect(sourceDuVisiteur({ userAgent: UA_SAFARI, referer: 'https://www.google.fr/' })).toBe('google')
    expect(sourceDuVisiteur({ userAgent: UA_SAFARI, referer: 'https://lm.facebook.com/l.php' })).toBe('facebook')
  })
  it('ne devine rien quand il n’y a aucun indice', () => {
    expect(sourceDuVisiteur({ userAgent: UA_SAFARI })).toBeNull()
    expect(sourceDuVisiteur({ userAgent: UA_SAFARI, referer: 'https://exemple.fr/' })).toBeNull()
    expect(sourceDuVisiteur({ referer: 'pas une adresse' })).toBeNull()
    expect(sourceDuVisiteur({})).toBeNull()
  })
})

describe('adresseDestination', () => {
  it('ajoute la source détectée', () => expect(adresseDestination('kookii-clean', 'instagram')).toBe('/book/kookii-clean?utm_source=instagram'))
  it('sans source : la page de réservation seule', () => expect(adresseDestination('kookii-clean', null)).toBe('/book/kookii-clean'))
  it('garde les paramètres reçus et ne remplace pas un utm_source déjà présent', () => {
    expect(adresseDestination('a-b', 'instagram', { utm_source: 'tiktok', utm_campaign: 'noel' })).toBe('/book/a-b?utm_source=tiktok&utm_campaign=noel')
    expect(adresseDestination('a-b', 'facebook', { utm_campaign: 'noel' })).toBe('/book/a-b?utm_campaign=noel&utm_source=facebook')
  })
})

describe('lienCourtOuvert', () => {
  it('ouvert au seul compte AutoNett pour l’instant', () => {
    expect(lienCourtOuvert('autonettoyage')).toBe(true)
    expect(lienCourtOuvert('kookii-clean')).toBe(false)
    expect(lienCourtOuvert('wp-login.php')).toBe(false)
  })
})
