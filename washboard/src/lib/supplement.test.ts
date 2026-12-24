import { describe, expect, it } from 'vitest'
import { lignesFacture, type ReservationFacturable } from '@/lib/facture'
import { lignesDetailPrix } from '@/lib/detailRendezVous'
import { ajouterPrestation } from '@/lib/prestationsRendezVous'
import { ajouterSupplement, retirerSupplement, supplementOuvert } from './supplement'

const rdv = {
  status: 'confirmed', booked_price: 180, facture_numero: null, scheduled_at: '2026-12-28T09:00:00.000Z', vehicle_count: 2,
  vehicles_detail: [{ type: 'citadine', count: 2, unit_price: 90, addons: [] }], selected_addons: [],
  services: { name: 'Lavage complet', price: 90, duration_minutes: 60 },
}
const ajout = (r: Parameters<typeof ajouterSupplement>[0] = rdv, motif: unknown = ' véhicule  très sale ', montant: unknown = '40') => ajouterSupplement(r, { motif, montant }, 'x1')

describe('supplément du laveur', () => {
  it('s’ajoute au prix, une seule fois même avec deux véhicules', () => {
    const v = ajout()
    if (!v.ok) throw new Error(v.erreur)
    expect(v).toMatchObject({ ancienPrix: 180, nouveauPrix: 220, libelle: 'Supplément : véhicule très sale' })
    const apres = { ...rdv, ...v.colonnes }
    expect(lignesDetailPrix(apres as Parameters<typeof lignesDetailPrix>[0]).map(l => [l.libelle, l.montant])).toEqual([['Lavage complet × 2', 180], ['Supplément : véhicule très sale', 40]])
    const facture = lignesFacture(apres as unknown as ReservationFacturable)
    expect(facture.map(l => l.totalTtc)).toEqual([180, 40])
    expect(facture[1].designation).toBe('Supplément : véhicule très sale')
  })

  it('se retire au prix où il avait été compté', () => {
    const v = ajout()
    if (!v.ok) throw new Error(v.erreur)
    expect(retirerSupplement({ ...rdv, ...v.colonnes }, 'supplement:x1')).toMatchObject({ ok: true, nouveauPrix: 180, colonnes: { booked_price: 180, selected_addons: [] } })
    expect(retirerSupplement(rdv, 'supplement:x1')).toMatchObject({ ok: false, statut: 404 })
  })

  it('garde le prix de chaque véhicule quand une prestation s’ajoute ensuite', () => {
    const main = { ...rdv, vehicles_detail: [{ type: 'citadine', count: 2, unit_price: 90 }] }
    const v = ajout(main)
    if (!v.ok) throw new Error(v.erreur)
    const p = ajouterPrestation({ ...main, ...v.colonnes }, { id: 'p', washer_id: 'w', name: 'Cire', price: 20, vehicle_price_overrides: {}, duration_minutes: 30, vehicle_types: ['citadine'] }, 'w')
    expect(p).toMatchObject({ ok: true, nouveauPrix: 260 })
  })

  it('devis accepté en ligne : la facture porte les deux lignes', () => {
    const devis = { ...rdv, booked_price: 130, vehicle_count: 1, vehicles_detail: null, services: null, selected_addons: [{ id: 'prestation:d', label: 'Lavage complet', price: 130, category: 'prestation' }] }
    const v = ajout(devis)
    if (!v.ok) throw new Error(v.erreur)
    expect(lignesFacture({ ...devis, ...v.colonnes } as unknown as ReservationFacturable).map(l => l.totalTtc)).toEqual([130, 40])
  })

  it.each([['', '40'], ['sale', '0'], ['sale', '-5'], ['sale', 'abc'], ['x'.repeat(81), '40'], [null, '40']])('refuse motif %s, montant %s', (motif, montant) => {
    expect(ajout(rdv, motif, montant)).toMatchObject({ ok: false, statut: 400 })
  })

  it('refuse un rendez-vous annulé ou déjà facturé', () => {
    expect(ajout({ ...rdv, status: 'cancelled' })).toMatchObject({ ok: false, statut: 409 })
    expect(ajout({ ...rdv, facture_numero: 'F-1' })).toMatchObject({ ok: false, statut: 409 })
  })

  it('ne descend pas sous l’acompte en le retirant', () => {
    const v = ajout({ ...rdv, acompte_statut: 'recu', acompte_montant: 200 })
    if (!v.ok) throw new Error(v.erreur)
    expect(retirerSupplement({ ...rdv, acompte_statut: 'recu', acompte_montant: 200, ...v.colonnes }, 'supplement:x1')).toMatchObject({ ok: false, statut: 409 })
  })

  it('AutoNett seul pour l’instant', () => {
    expect([supplementOuvert('autonettoyage'), supplementOuvert('autre'), supplementOuvert(null)]).toEqual([true, false, false])
  })
})
