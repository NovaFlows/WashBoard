import { describe, it, expect } from 'vitest'
import { carteVisible, cleFidelite, etatCarte, jetonValide, libelleRecompense, nouveauJeton, numeroStable, partiesOffertes, phraseCarte, recompenseCourte, remiseFidelite, tamponsPour } from './fidelite'
import { ReglagesFideliteSchema, fideliteActive } from './fideliteSchema'

const fait = (n: number) => Array.from({ length: n }, () => ({ status: 'done' }))

describe('etatCarte', () => {
  it('compte les prestations terminées, pas les annulées ni celles en attente', () => {
    const e = etatCarte([...fait(7), { status: 'cancelled' }, { status: 'pending' }], 0, 10)
    expect(e).toEqual({ total: 7, progression: 7, requis: 10, disponibles: 0 })
  })
  it('une récompense par carte pleine, moins celles déjà utilisées', () => {
    expect(etatCarte(fait(10), 0, 10).disponibles).toBe(1)
    expect(etatCarte([...fait(10), { status: 'pending', fidelite_remise: 45 }], 0, 10).disponibles).toBe(0)
    expect(etatCarte(fait(23), 0, 10)).toMatchObject({ progression: 3, disponibles: 2 })
  })
  it('annuler la réservation qui utilisait la récompense la rend', () => {
    expect(etatCarte([...fait(10), { status: 'cancelled', fidelite_remise: 45 }], 0, 10).disponibles).toBe(1)
  })
  it('un tampon par véhicule quand le laveur l’a choisi, un par réservation sinon', () => {
    const resas = [{ status: 'done', vehicle_count: 3 }, { status: 'done', vehicle_count: 1 }, { status: 'cancelled', vehicle_count: 4 }]
    expect(etatCarte(resas, 0, 10).total).toBe(2)
    expect(etatCarte(resas, 0, 10, true).total).toBe(4)
    expect(tamponsPour({ vehicle_count: null }, true)).toBe(1)
    expect(tamponsPour({ vehicle_count: 3 }, false)).toBe(1)
  })
  it('l’ajustement du laveur ajoute ou retire des tampons, jamais sous zéro', () => {
    expect(etatCarte(fait(3), 2, 10).total).toBe(5)
    expect(etatCarte(fait(1), -5, 10).total).toBe(0)
  })
})

describe('récompense', () => {
  const prix = { prestation: 45, options: 14, deplacement: 10 }
  it('offerte : la prestation, plus options et déplacement selon le laveur', () => {
    expect(remiseFidelite({ recompense: 'offerte', valeur: 0, offre_options: true, offre_deplacement: false }, prix)).toBe(59)
    expect(remiseFidelite({ recompense: 'offerte', valeur: 0, offre_options: false, offre_deplacement: false }, prix)).toBe(45)
    expect(remiseFidelite({ recompense: 'offerte', valeur: 0, offre_options: true, offre_deplacement: true }, prix)).toBe(69)
  })
  it('remise en % ou en € : sur prestation et options, jamais le déplacement, jamais plus', () => {
    expect(remiseFidelite({ recompense: 'pourcentage', valeur: 20 }, prix)).toBe(11.8)
    expect(remiseFidelite({ recompense: 'montant', valeur: 80 }, prix)).toBe(59)
    expect(remiseFidelite({ recompense: 'montant', valeur: 10 }, { prestation: 0, options: 0, deplacement: 10 })).toBe(0)
  })
  it('dit ce qui est offert', () => {
    expect(partiesOffertes({ offre_options: true, offre_deplacement: true })).toBe('la prestation, les options et le déplacement')
    expect(partiesOffertes({ offre_options: false })).toBe('la prestation')
    expect(libelleRecompense({ recompense: 'offerte', valeur: 0, offre_options: true, offre_deplacement: true })).toBe('une prestation offerte (options et déplacement compris)')
  })
  it('phrases lisibles par le client', () => {
    expect(libelleRecompense({ recompense: 'pourcentage', valeur: 20 })).toBe('−20 % sur une prestation')
    expect(phraseCarte({ total: 7, progression: 7, requis: 10, disponibles: 0 }, { recompense: 'offerte', valeur: 0, offre_options: false })).toBe('Plus que 3 prestations avant une prestation offerte.')
    expect(phraseCarte({ total: 9, progression: 9, requis: 10, disponibles: 0 }, { recompense: 'offerte', valeur: 0, offre_options: false })).toBe('Plus que 1 prestation avant une prestation offerte.')
    expect(phraseCarte({ total: 10, progression: 0, requis: 10, disponibles: 1 }, { recompense: 'montant', valeur: 15 })).toMatch(/^Récompense débloquée : −15 € sur une prestation/)
  })
})

describe('client reconnu par son téléphone', () => {
  it('un même numéro, quelle que soit sa façon de l’écrire', () => {
    const cle = cleFidelite(null, '06 12 34 56 78')
    expect(cle).toBe('tel:33612345678')
    expect(cleFidelite('autre@mail.fr', '+33 6 12 34 56 78')).toBe(cle)
    expect(cleFidelite(null, '0033612345678')).toBe(cle)
    expect(cleFidelite(null, '06.12.34.56.78')).toBe(cle)
  })
  it('le téléphone passe avant l’email ; sans téléphone, l’email', () => {
    expect(cleFidelite('Nadia@Example.com', '')).toBe('nadia@example.com')
    expect(cleFidelite(null, null)).toBe('')
    expect(numeroStable('12')).toBeNull()
  })
})

describe('carte montrée seulement si l’email va avec le numéro (fuite fermée le 2026-10-19)', () => {
  const fait = (client_email: string | null, status = 'done') => ({ status, client_email })
  it('numéro neuf : sa carte ne porte que les siens', () => {
    expect(carteVisible([], 'qui@importe.fr')).toBe(true)
  })
  it('email d’une prestation terminée sur ce numéro, à la casse et aux espaces près', () => {
    expect(carteVisible([fait('nadia@example.com')], ' Nadia@Example.com ')).toBe(true)
  })
  it('le numéro d’un autre avec un autre email : non', () => {
    expect(carteVisible([fait('nadia@example.com')], 'curieux@exemple.fr')).toBe(false)
    expect(carteVisible([fait('nadia@example.com')], '')).toBe(false)
    expect(carteVisible([fait('nadia@example.com')], null)).toBe(false)
  })
  it('un email vu seulement sur une réservation pas terminée ne suffit pas', () => {
    expect(carteVisible([fait('nadia@example.com'), fait('curieux@exemple.fr', 'pending'), fait('curieux@exemple.fr', 'cancelled')], 'curieux@exemple.fr')).toBe(false)
  })
})

describe('réglages et jeton', () => {
  it('valide les réglages', () => {
    expect(fideliteActive({ actif: true, tampons: 10, recompense: 'offerte', valeur: 0 })).not.toBeNull()
    expect(fideliteActive({ actif: false, tampons: 10, recompense: 'offerte', valeur: 0 })).toBeNull()
    expect(ReglagesFideliteSchema.safeParse({ actif: true, tampons: 1, recompense: 'offerte', valeur: 0 }).success).toBe(false)
    expect(ReglagesFideliteSchema.safeParse({ actif: true, tampons: 10, recompense: 'pourcentage', valeur: 0 }).success).toBe(false)
    expect(fideliteActive('n’importe quoi')).toBeNull()
  })
  it('apparence de la carte : couleur, finition, logo ou initiale', () => {
    const base = { actif: true, tampons: 10, recompense: 'offerte', valeur: 0 }
    expect(ReglagesFideliteSchema.parse(base)).toMatchObject({ finition: 'holo' })
    expect(ReglagesFideliteSchema.parse({ ...base, couleur: '#0F7A55', finition: 'mate', embleme: 'initiale' })).toMatchObject({ couleur: '#0F7A55', finition: 'mate', embleme: 'initiale' })
    expect(ReglagesFideliteSchema.safeParse({ ...base, couleur: 'red' }).success).toBe(false)
    expect(ReglagesFideliteSchema.safeParse({ ...base, finition: 'paillettes' }).success).toBe(false)
  })
  it('récompense en deux mots pour le recto', () => {
    expect(recompenseCourte({ recompense: 'offerte', valeur: 0 })).toBe('Prestation offerte')
    expect(recompenseCourte({ recompense: 'pourcentage', valeur: 20 })).toBe('−20 %')
    expect(recompenseCourte({ recompense: 'montant', valeur: 12.5 })).toBe('−12,50 €')
  })
  it('jeton imprévisible et vérifiable', () => {
    const j = nouveauJeton()
    expect(jetonValide(j)).toBe(true)
    expect(j).not.toBe(nouveauJeton())
    expect(jetonValide('abc')).toBe(false)
  })
})
