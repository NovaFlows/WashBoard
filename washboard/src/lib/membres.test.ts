import { describe, it, expect } from 'vitest'
import { racineIdentifiant, genererIdentifiant, verifierNouveauMembre, estIdentifiantEmploye, DOMAINE_EMPLOYES } from './membres'

describe('identifiant technique des employés', () => {
  it('retire accents et caractères spéciaux', () => {
    expect(racineIdentifiant('Léa  Dupont-Martin')).toBe('lea.dupont.martin')
    expect(racineIdentifiant('  ')).toBe('laveur')
    expect(racineIdentifiant('***')).toBe('laveur')
  })

  it('coupe à 20 caractères sans point final', () => {
    const r = racineIdentifiant('Jean-Baptiste Montgolfier-Dupont')
    expect(r.length).toBeLessThanOrEqual(20)
    expect(r.endsWith('.')).toBe(false)
  })

  it('ajoute 4 caractères non ambigus et le domaine des employés', () => {
    const id = genererIdentifiant('Léa', () => 0)
    expect(id).toBe(`lea.aaaa@${DOMAINE_EMPLOYES}`)
    const autre = genererIdentifiant('Léa')
    expect(autre).toMatch(new RegExp(`^lea\.[a-hjkmnp-z2-9]{4}@${DOMAINE_EMPLOYES.replace(/\./g, '\.')}$`))
  })

  it('reconnaît un identifiant d’employé', () => {
    expect(estIdentifiantEmploye(`x@${DOMAINE_EMPLOYES}`)).toBe(true)
    expect(estIdentifiantEmploye('x@gmail.com')).toBe(false)
    expect(estIdentifiantEmploye(null)).toBe(false)
  })
})

describe('saisie du manager', () => {
  it('exige un nom et un mot de passe de 8 caractères', () => {
    expect(verifierNouveauMembre('Léa', 'motdepasse')).toBeNull()
    expect(verifierNouveauMembre('L', 'motdepasse')).toBe('nom')
    expect(verifierNouveauMembre('Léa', 'court')).toBe('mot_de_passe')
    expect(verifierNouveauMembre(undefined, undefined)).toBe('nom')
    expect(verifierNouveauMembre('Léa', 12345678)).toBe('mot_de_passe')
  })
})
