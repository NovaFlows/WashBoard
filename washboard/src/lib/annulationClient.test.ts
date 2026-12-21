import { describe, expect, it } from 'vitest'
import { situationAcompte, verdictAnnulation } from './annulationClient'

const maintenant = new Date('2026-12-21T10:00:00Z')
const dans = (h: number) => new Date(maintenant.getTime() + h * 3_600_000).toISOString()

describe('verdictAnnulation', () => {
  it('accepte à 24 h pile et au-delà, en attente comme confirmé', () => {
    expect(verdictAnnulation({ status: 'pending', scheduled_at: dans(24) }, maintenant)).toEqual({ ok: true })
    expect(verdictAnnulation({ status: 'confirmed', scheduled_at: dans(90) }, maintenant)).toEqual({ ok: true })
  })
  it('refuse à moins de 24 h', () => {
    expect(verdictAnnulation({ status: 'confirmed', scheduled_at: dans(23.9) }, maintenant)).toEqual({ ok: false, raison: 'trop_tard' })
  })
  it('refuse un rendez-vous passé, annulé ou terminé', () => {
    expect(verdictAnnulation({ status: 'confirmed', scheduled_at: dans(-2) }, maintenant)).toEqual({ ok: false, raison: 'passee' })
    expect(verdictAnnulation({ status: 'cancelled', scheduled_at: dans(72) }, maintenant)).toEqual({ ok: false, raison: 'annulee' })
    expect(verdictAnnulation({ status: 'done', scheduled_at: dans(72) }, maintenant)).toEqual({ ok: false, raison: 'terminee' })
  })
  it('refuse une date illisible', () => {
    expect(verdictAnnulation({ status: 'pending', scheduled_at: 'n’importe quoi' }, maintenant)).toEqual({ ok: false, raison: 'passee' })
  })
})

describe('situationAcompte', () => {
  const nonRemb = { remboursable: false, remboursement_heures: null }
  it('sans acompte : rien à dire', () => {
    expect(situationAcompte({ acompte_statut: null, scheduled_at: dans(48) }, nonRemb, maintenant)).toEqual({ cas: 'aucun' })
    expect(situationAcompte({ scheduled_at: dans(48) }, null, maintenant)).toEqual({ cas: 'aucun' })
  })
  it('acompte demandé mais pas versé : rien à perdre', () => {
    expect(situationAcompte({ acompte_statut: 'en_attente', acompte_montant: 20, scheduled_at: dans(48) }, nonRemb, maintenant)).toEqual({ cas: 'non_verse' })
  })
  it('acompte versé et non remboursable : perdu', () => {
    expect(situationAcompte({ acompte_statut: 'recu', acompte_montant: '20', scheduled_at: dans(48) }, nonRemb, maintenant)).toEqual({ cas: 'perdu', montant: 20 })
  })
  it('acompte versé et remboursable assez tôt : remboursé', () => {
    const r = { remboursable: true, remboursement_heures: 48 }
    expect(situationAcompte({ acompte_statut: 'recu', acompte_montant: 20, scheduled_at: dans(48) }, r, maintenant)).toEqual({ cas: 'rembourse', montant: 20 })
    expect(situationAcompte({ acompte_statut: 'recu', acompte_montant: 20, scheduled_at: dans(30) }, r, maintenant)).toEqual({ cas: 'perdu', montant: 20 })
  })
  it('réglages disparus : par prudence, non remboursé', () => {
    expect(situationAcompte({ acompte_statut: 'recu', acompte_montant: 20, scheduled_at: dans(72) }, null, maintenant)).toEqual({ cas: 'perdu', montant: 20 })
  })
})
