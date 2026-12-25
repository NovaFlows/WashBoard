import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { aTraiter, devisEnLigneOuvert, dureeDevisValide, etatDevisClient, libelleDevis, ligneRendezVous, limiteConservationDevis, typePhoto } from './demandesDevis'
import { genererJetonAnnulation, genererJetonDevis, jetonDevisValide, lienDevis } from './bookingToken'
import { lignesFacture } from './facture'

describe('demandes de devis : règles', () => {
  it('ouvert à tous depuis le 2026-12-25, sauf la démo publique', () => {
    expect(devisEnLigneOuvert('autonettoyage')).toBe(true)
    expect(devisEnLigneOuvert('un-autre')).toBe(true)
    expect(devisEnLigneOuvert('demo-eclat-mobile')).toBe(false)
    expect(devisEnLigneOuvert(null)).toBe(false)
  })

  it('une demande reste à traiter tant qu’aucun devis ne lui répond, ou si son devis a été supprimé', () => {
    expect(aTraiter({ statut: 'nouvelle', document_id: null })).toBe(true)
    expect(aTraiter({ statut: 'devis_envoye', document_id: 'd' })).toBe(false)
    expect(aTraiter({ statut: 'devis_envoye', document_id: null })).toBe(true)
    expect(aTraiter({ statut: 'refusee_laveur', document_id: null })).toBe(false)
  })

  it('le type d’une photo vient de ses octets, pas de son nom', () => {
    const octets = (...d: number[]) => new Uint8Array([...d, ...new Array(16).fill(0)])
    expect(typePhoto(octets(0xff, 0xd8, 0xff))?.extension).toBe('jpg')
    expect(typePhoto(octets(0x89, 0x50, 0x4e, 0x47))?.type).toBe('image/png')
    expect(typePhoto(new TextEncoder().encode('RIFF0000WEBPVP8 '))?.extension).toBe('webp')
    expect(typePhoto(new TextEncoder().encode('<svg onload="alert(1)">'))).toBeNull()
    expect(typePhoto(new Uint8Array())).toBeNull()
  })

  it('ce que le client peut faire de son devis', () => {
    const doc = { statut: 'envoye', valable_jusquau: '2026-12-31' }
    const envoye = { statut: 'devis_envoye' as const, booking_id: null }
    expect(etatDevisClient(envoye, doc, '2026-12-31')).toBe('ouvert')
    expect(etatDevisClient(envoye, doc, '2027-01-01')).toBe('expire')
    expect(etatDevisClient(envoye, null, '2026-12-24')).toBe('indisponible')
    expect(etatDevisClient(envoye, { ...doc, statut: 'refuse' }, '2026-12-24')).toBe('indisponible')
    expect(etatDevisClient({ statut: 'acceptee', booking_id: null }, doc, '2026-12-24')).toBe('accepte')
    expect(etatDevisClient({ statut: 'refusee_client', booking_id: null }, doc, '2026-12-24')).toBe('refuse')
  })

  it('durée entre 30 min et 10 h', () => {
    expect(dureeDevisValide(90)).toBe(90)
    for (const v of [0, 29, 601, 45.5, '90', null, NaN]) expect(dureeDevisValide(v)).toBeNull()
  })

  it('conservation : six mois', () => {
    expect(limiteConservationDevis(new Date('2026-12-24T10:00:00Z')).slice(0, 10)).toBe('2026-06-24')
  })

  it('la facture du rendez-vous reprend le devis, sur sa ligne, au bon total', () => {
    const libelle = libelleDevis([{ designation: 'Lavage extérieur', quantite: 1 }, { designation: 'Tapis', quantite: 2 }])
    expect(libelle).toBe('Lavage extérieur + 2 × Tapis')
    const ligne = ligneRendezVous('doc', libelle, 90, 120)
    expect(ligne.duration_minutes).toBe(60)
    const lignes = lignesFacture({ booked_price: 90, services: null, selected_addons: [ligne], vehicle_count: 1, travel_fee: 0 } as unknown as Parameters<typeof lignesFacture>[0])
    expect(lignes).toHaveLength(1)
    expect(lignes[0]).toMatchObject({ designation: libelle, totalTtc: 90 })
  })
})

describe('jeton du devis', () => {
  beforeEach(() => { vi.stubEnv('BOOKING_LINK_SECRET', 'secret-de-test') })
  afterEach(() => { vi.unstubAllEnvs() })
  const id = '11111111-1111-4111-8111-111111111111'

  it('n’ouvre que sa demande, et aucun autre jeton ne l’ouvre', () => {
    const jeton = genererJetonDevis(id)
    expect(jeton).toBeTruthy()
    expect(jetonDevisValide(id, jeton)).toBe(true)
    expect(jetonDevisValide('22222222-2222-4222-8222-222222222222', jeton)).toBe(false)
    expect(jetonDevisValide(id, genererJetonAnnulation(id))).toBe(false)
    expect(jetonDevisValide(id, null)).toBe(false)
    expect(lienDevis(id, 'https://www.washboard.fr/')).toBe(`https://www.washboard.fr/devis/${id}?j=${jeton}`)
  })
})
