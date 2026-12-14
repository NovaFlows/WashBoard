import { describe, it, expect } from 'vitest'
import { lieuDuRendezVous, refusClientRendezVous } from './useRendezVousManuel'

const centre = { adresse: '8 avenue Foch, 69006 Lyon', domicile: true }
const saisie = { address: '12 rue de la Paix, 75001 Paris', lat: 48.87, lng: 2.33 }

describe('lieuDuRendezVous', () => {
  it('à domicile : garde l’adresse et les coordonnées saisies', () => {
    expect(lieuDuRendezVous({ ...saisie, lieu: 'domicile' }, centre))
      .toEqual({ lieu: 'domicile', address: saisie.address, lat: 48.87, lng: 2.33 })
  })

  it('au centre : adresse du centre, sans coordonnées', () => {
    expect(lieuDuRendezVous({ ...saisie, lieu: 'centre' }, centre))
      .toEqual({ lieu: 'centre', address: centre.adresse, lat: null, lng: null })
  })

  it('au centre sans adresse saisie : l’adresse du centre suffit', () => {
    expect(lieuDuRendezVous({ address: '', lat: null, lng: null, lieu: 'centre' }, centre).address).toBe(centre.adresse)
  })

  it('sans centre proposé : toujours à domicile', () => {
    expect(lieuDuRendezVous({ ...saisie, lieu: 'centre' }, null))
      .toEqual({ lieu: 'domicile', address: saisie.address, lat: 48.87, lng: 2.33 })
  })
})

describe('lieuDuRendezVous — plusieurs centres', () => {
  const nord = { nom: 'Nord', adresse: '8 avenue Foch, 69006 Lyon' }
  const sud = { nom: 'Sud', adresse: '3 rue du Port, 13002 Marseille' }
  const deux = { adresse: nord.adresse, domicile: true, centres: [nord, sud] }

  it('au centre choisi : son adresse', () => {
    expect(lieuDuRendezVous({ ...saisie, lieu: 'centre', centre: sud.adresse }, deux).address).toBe(sud.adresse)
  })
  it('aucun centre choisi : le premier', () => {
    expect(lieuDuRendezVous({ ...saisie, lieu: 'centre' }, deux).address).toBe(nord.adresse)
  })
  it('à domicile : le centre choisi avant ne remplace pas l’adresse saisie', () => {
    expect(lieuDuRendezVous({ ...saisie, lieu: 'domicile', centre: sud.adresse }, deux).address).toBe(saisie.address)
  })
})

describe('refusClientRendezVous : le téléphone', () => {
  const client = { client_name: 'Jean', ...saisie, lieu: 'domicile' as const }
  it('exige un téléphone', () => {
    expect(refusClientRendezVous({ ...client, client_phone: '  ' }, null)).toBe('Téléphone du client requis')
  })
  it('refuse un numéro que le champ ne sait pas lire', () => {
    expect(refusClientRendezVous({ ...client, client_phone: '+33612' }, null)).toBe('Numéro de téléphone du client invalide')
    expect(refusClientRendezVous({ ...client, client_phone: 'appeler Marie' }, null)).toBe('Numéro de téléphone du client invalide')
  })
  it('accepte les canoniques de la liste : France, outre-mer, étranger, Pacifique', () => {
    for (const tel of ['0612345678', '0694123456', '+32470123456', '+41791234567', '+68987123456']) {
      expect(refusClientRendezVous({ ...client, client_phone: tel }, null), tel).toBeNull()
    }
  })
})
