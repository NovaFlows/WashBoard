import { describe, it, expect } from 'vitest'
import { fichiersImagesDuLaveur, logoDuCompte } from './imagesLaveur'

const ID = '0b7d3c2e-4f1a-4c8e-9d2b-7a6f5e4d3c2b'

describe('fichiersImagesDuLaveur (F20)', () => {
  it('ne vise que les fichiers du compte, dans ses deux dossiers', () => {
    const r = fichiersImagesDuLaveur(ID)
    expect(r.map(x => x.bucket)).toEqual(['logos', 'backgrounds'])
    for (const { chemins } of r) expect(chemins.every(c => c.startsWith(`${ID}.`))).toBe(true)
  })
  it('rien pour un identifiant qui n’en est pas un (chemin, autre dossier)', () => {
    expect(fichiersImagesDuLaveur('../autre')).toEqual([])
    expect(fichiersImagesDuLaveur('')).toEqual([])
  })
})

describe('logoDuCompte (F20)', () => {
  const URL_SB = 'https://projet.supabase.co'
  it('accepte l’adresse écrite par le serveur pour ce compte', () => {
    expect(logoDuCompte(`${URL_SB}/storage/v1/object/public/logos/${ID}.png`, ID, URL_SB)).toBe(true)
    expect(logoDuCompte(`${URL_SB}/storage/v1/object/public/logos/${ID}.webp?v=3`, ID, URL_SB)).toBe(true)
  })
  it('refuse le logo d’un autre compte, un autre dossier ou une adresse libre', () => {
    expect(logoDuCompte(`${URL_SB}/storage/v1/object/public/logos/11111111-1111-4111-8111-111111111111.png`, ID, URL_SB)).toBe(false)
    expect(logoDuCompte(`${URL_SB}/storage/v1/object/public/factures-importees/${ID}.png`, ID, URL_SB)).toBe(false)
    expect(logoDuCompte('https://exemple.fr/logo.png', ID, URL_SB)).toBe(false)
    expect(logoDuCompte(`${URL_SB}/storage/v1/object/public/logos/${ID}.png`, ID, undefined)).toBe(false)
  })
})
