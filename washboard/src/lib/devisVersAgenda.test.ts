import { describe, it, expect } from 'vitest'
import { planificationDepuisDevis, prestationDuDevis } from './devisVersAgenda'
import type { Document } from './documents'

const devis = {
  id: 'd1', numero: 'D-00007',
  contenu: {
    client: { nom: 'Marie Durand', email: 'm@example.test', telephone: '0612345678', professionnel: true, entreprise: 'Durand SARL', siren: null, adresseFacturation: '1 rue A, Lyon' },
    prestation: { date: null, lieu: '12 rue Mercière, 69002 Lyon', nature: 'Prestation de services' },
    lignes: [
      { designation: 'Intérieur — SUV', quantite: 1, prixUnitaireTtc: 45, totalTtc: 45 },
      { designation: 'Jantes', quantite: 2, prixUnitaireTtc: 10, totalTtc: 20 },
    ],
    totaux: { ht: 54.17, tva: 10.83, ttc: 65 },
  },
} as unknown as Document

describe('planificationDepuisDevis', () => {
  it('reprend le client, le lieu, le prix et résume les lignes', () => {
    const p = planificationDepuisDevis(devis)
    expect(p).toMatchObject({ client_name: 'Marie Durand', client_phone: '0612345678', address: '12 rue Mercière, 69002 Lyon', prix: 65, company_name: 'Durand SARL', is_professional: true })
    expect(p.notes).toBe('Devis D-00007 — Intérieur — SUV, 2 × Jantes (65 € TTC)')
  })

  it('sans lieu de prestation, retombe sur l’adresse de facturation', () => {
    const d = { ...devis, contenu: { ...devis.contenu, prestation: { ...devis.contenu.prestation, lieu: '' } } } as Document
    expect(planificationDepuisDevis(d).address).toBe('1 rue A, Lyon')
  })

  it('un particulier n’a pas de nom d’entreprise', () => {
    const d = { ...devis, contenu: { ...devis.contenu, client: { ...devis.contenu.client, professionnel: false } } } as Document
    expect(planificationDepuisDevis(d).company_name).toBe('')
  })
})

describe('prestationDuDevis', () => {
  const services = [{ id: 's1', name: 'Intérieur' }, { id: 's2', name: 'Intérieur complet' }]
  const types = () => [{ id: 'citadine', name: 'Citadine' }, { id: 'suv', name: 'SUV' }]

  it('retrouve la prestation et le type', () => {
    expect(prestationDuDevis('Intérieur — SUV', services, types)).toEqual({ service_id: 's1', vehicle_type: 'suv' })
  })
  it('prend la prestation au nom le plus long', () => {
    expect(prestationDuDevis('Intérieur complet — Citadine', services, types)).toEqual({ service_id: 's2', vehicle_type: 'citadine' })
  })
  it('sans type dans la ligne : le premier type', () => {
    expect(prestationDuDevis('Intérieur', services, types)).toEqual({ service_id: 's1', vehicle_type: 'citadine' })
  })
  it('ligne libre : rien de reconnu', () => {
    expect(prestationDuDevis('Débarras du coffre', services, types)).toBeNull()
    expect(prestationDuDevis('', services, types)).toBeNull()
  })
})
