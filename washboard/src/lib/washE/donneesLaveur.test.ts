import { describe, it, expect } from 'vitest'
import { prenomDe, questionSurSesDonnees, resumeDonneesLaveur, type RdvResume } from './donneesLaveur'

// Mercredi 23 décembre 2026, midi à Paris.
const maintenant = Date.parse('2026-12-23T11:00:00Z')
const rdv = (scheduled_at: string, status: string, booked_price: number, plus: Partial<RdvResume> = {}): RdvResume =>
  ({ scheduled_at, status, booked_price, client_name: 'Camille Dupont', services: { name: 'Lavage extérieur' }, ...plus })
const resume = (rdvs: RdvResume[], voirCA = true) => resumeDonneesLaveur({ rdvs, fuseau: 'Europe/Paris', maintenant, voirCA })

describe('prenomDe', () => {
  it('ne garde que le premier mot, en lettres', () => {
    expect(prenomDe('  Jean-Luc  Martin ')).toBe('Jean-Luc')
    expect(prenomDe('0612345678')).toBe('')
    expect(prenomDe('x@exemple.fr')).not.toContain('@')
    expect(prenomDe(null)).toBe('')
  })
})

describe('questionSurSesDonnees', () => {
  it('reconnaît les questions sur ses rendez-vous et son chiffre d’affaires', () => {
    for (const q of ['j’ai quoi comme rendez-vous aujourd’hui ?', 'c’est quoi mon CA', 'combien j’ai gagné ce mois', 'et demain ?', 'my revenue this week']) expect(questionSurSesDonnees(q)).toBe(true)
  })
  it('laisse passer le reste sans rien lire', () => {
    for (const q of ['ca marche pas', 'combien coûte Pro ?', 'changer mon logo']) expect(questionSurSesDonnees(q)).toBe(false)
  })
})

describe('resumeDonneesLaveur', () => {
  it('liste le jour et le lendemain, à l’heure du laveur, sans nom de famille', () => {
    const t = resume([rdv('2026-12-23T15:00:00Z', 'pending', 95), rdv('2026-12-24T08:30:00Z', 'confirmed', 60)])
    expect(t).toContain('- 16:00 · Camille · Lavage extérieur · en attente de confirmation · 95 €')
    expect(t).toContain('- 09:30 · Camille · Lavage extérieur · confirmé · 60 €')
    expect(t).not.toContain('Dupont')
  })
  it('chiffre d’affaires : terminés seulement, par jour, semaine et mois', () => {
    const t = resume([
      rdv('2026-12-23T08:00:00Z', 'done', 50), rdv('2026-12-21T08:00:00Z', 'done', 30), rdv('2026-12-02T08:00:00Z', 'done', 20),
      rdv('2026-11-30T08:00:00Z', 'done', 1000), rdv('2026-12-23T15:00:00Z', 'confirmed', 500), rdv('2026-12-23T09:00:00Z', 'cancelled', 400),
    ])
    expect(t).toContain('aujourd\'hui 50 €, cette semaine 80 €, ce mois-ci 100 € (3 terminé(s)')
  })
  it('sans l’offre qui y donne droit, aucun montant de chiffre d’affaires', () => {
    const t = resume([rdv('2026-12-21T08:00:00Z', 'done', 50)], false)
    expect(t).toContain('non disponible')
    expect(t).not.toContain('50 €')
  })
  it('nomme la prestation d’un rendez-vous né d’un devis', () => {
    const t = resume([rdv('2026-12-23T15:00:00Z', 'confirmed', 95, { services: null, selected_addons: [{ id: 'prestation:x', label: 'Canapé', price: 95 }] })])
    expect(t).toContain('· Canapé ·')
  })
  it('une réservation verrouillée ne sort jamais', () => {
    const t = resume([rdv('2026-12-23T15:00:00Z', 'pending', 95, { client_name: 'Sacha', verrouillee: true })])
    expect(t).not.toContain('Sacha')
    expect(t).not.toContain('16:00')
  })
})
