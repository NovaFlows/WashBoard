import { describe, it, expect } from 'vitest'
import { assainirPourEmploye } from './rendezVousEmploye'

// Ce qui sort d'ici part dans la page d'un employé : aucun montant, aucun e-mail client.
const ligne = {
  id: 'r1',
  client_name: 'Marie Durand',
  client_email: 'marie@example.com',
  client_phone: '0600000000',
  address: '12 rue des Lilas, Lyon',
  lieu: 'domicile',
  lat: 45.7,
  lng: 4.8,
  scheduled_at: '2026-11-24T09:00:00Z',
  status: 'confirmed',
  notes: 'Code portail 1234',
  is_smart_slot: true,
  smart_discount: 5,
  booked_price: 80,
  remise_laveur: 10,
  saisie_par_laveur: true,
  travel_fee: 7,
  facture_numero: 'F-2026-001',
  closed_late: true,
  acompte_montant: 20,
  stripe_payment_intent: 'pi_123',
  selected_addons: [{ id: 'a', label: 'Cire', price: 15, category: 'Option', duration_minutes: 20 }],
  vehicle_count: 1,
  vehicles_detail: [{ type: 'berline', count: 1, unit_price: 60, models: ['Golf'] }],
  assigned_member_id: 'm1',
  is_professional: false,
  services: { name: 'Lavage complet', price: 60, duration_minutes: 90, service_categories: { name: 'Voiture' } },
}

describe('assainirPourEmploye', () => {
  const r = assainirPourEmploye(ligne)

  it('garde ce qui sert à faire le travail', () => {
    expect(r.client_name).toBe('Marie Durand')
    expect(r.client_phone).toBe('0600000000')
    expect(r.address).toBe('12 rue des Lilas, Lyon')
    expect(r.notes).toBe('Code portail 1234')
    expect(r.scheduled_at).toBe('2026-11-24T09:00:00Z')
    expect(r.services?.name).toBe('Lavage complet')
    expect(r.services?.duration_minutes).toBe(90)
    expect(r.selected_addons?.[0].label).toBe('Cire')
    expect(r.vehicles_detail?.[0].models).toEqual(['Golf'])
  })

  it('retire tout montant', () => {
    expect(r.booked_price).toBeNull()
    expect(r.remise_laveur).toBeNull()
    expect(r.travel_fee).toBeNull()
    expect(r.smart_discount).toBe(0)
    expect(r.is_smart_slot).toBe(false)
    expect(r.services?.price).toBe(0)
    expect(r.selected_addons?.[0].price).toBe(0)
    expect(r.vehicles_detail?.[0].unit_price).toBe(0)
  })

  it('retire l’e-mail du client et la facture', () => {
    expect(r.client_email).toBe('')
    expect(r.facture_numero).toBeNull()
  })

  it('ne laisse passer aucun autre champ (acompte, paiement…)', () => {
    const json = JSON.stringify(r)
    expect(json).not.toContain('marie@example.com')
    expect(json).not.toContain('F-2026-001')
    expect(json).not.toContain('pi_123')
    expect(json).not.toContain('acompte')
  })

  it('accepte un rendez-vous sans prestation', () => {
    expect(assainirPourEmploye({ ...ligne, services: null }).services).toBeNull()
  })
})
