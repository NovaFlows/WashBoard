import { describe, it, expect } from 'vitest'
import { jetonDuLien, jetonValide, lienChangementEmail, masquerAdresse, verifierNouvelleAdresse } from './changerEmail'

describe('verifierNouvelleAdresse', () => {
  it('accepte une adresse bien formée, rognée et en minuscules', () => {
    expect(verifierNouvelleAdresse('  Nouvelle@Exemple.FR ', 'ancienne@exemple.fr')).toEqual({ adresse: 'nouvelle@exemple.fr' })
  })

  it.each([undefined, null, 42, '', '   ', 'sans-arobase', 'a@b', 'a b@c.fr', 'a@@b.fr'])('refuse %j', saisie => {
    expect(verifierNouvelleAdresse(saisie, 'ancienne@exemple.fr')).toEqual({ erreur: 'Adresse e-mail invalide.' })
  })

  it.each(['a<b>@c.fr', 'a,b@c.fr', 'a;b@c.fr', 'a"b@c.fr', 'a(b)@c.fr', 'a@c.fr,d@e.fr', 'a@c.fr;d@e.fr', 'Nom <a@c.fr>', 'a b@c.fr', 'a\tb@c.fr', 'a\n@c.fr'])('refuse les caractères interdits : %j', saisie => {
    expect(verifierNouvelleAdresse(saisie, 'ancienne@exemple.fr')).toEqual({ erreur: 'Adresse e-mail invalide.' })
  })

  it('refuse une adresse trop longue', () => {
    expect(verifierNouvelleAdresse(`${'a'.repeat(250)}@b.fr`, 'x@y.fr')).toEqual({ erreur: 'Adresse e-mail invalide.' })
  })

  it('refuse l’adresse actuelle, quelle que soit la casse', () => {
    expect(verifierNouvelleAdresse('ANCIENNE@exemple.fr', 'ancienne@exemple.fr')).toEqual({ erreur: 'C’est déjà votre adresse e-mail.' })
    expect(verifierNouvelleAdresse(' ancienne@exemple.fr', ' Ancienne@Exemple.fr ')).toEqual({ erreur: 'C’est déjà votre adresse e-mail.' })
  })

  it('accepte quand l’adresse actuelle est inconnue', () => {
    expect(verifierNouvelleAdresse('a@b.fr', null)).toEqual({ adresse: 'a@b.fr' })
    expect(verifierNouvelleAdresse('a@b.fr', undefined)).toEqual({ adresse: 'a@b.fr' })
  })

  it('refuse le domaine technique des comptes employés', () => {
    expect(verifierNouvelleAdresse('lea.k7m2@employes.washboard.fr', 'a@b.fr')).toEqual({ erreur: 'Adresse e-mail invalide.' })
  })
})

describe('jetonValide', () => {
  it('accepte une empreinte hexadécimale', () => {
    expect(jetonValide('a'.repeat(56))).toBe(true)
    expect(jetonValide('Ab3_-'.repeat(8))).toBe(true)
  })

  it.each([undefined, null, 12, '', 'court', 'a'.repeat(201), `${'a'.repeat(30)}&x=1`, `${'a'.repeat(30)} `, `${'a'.repeat(30)}/..`])('refuse %j', valeur => {
    expect(jetonValide(valeur)).toBe(false)
  })
})

describe('jetonDuLien', () => {
  const jeton = 'f'.repeat(56)

  it('lit le paramètre token du lien de Supabase', () => {
    expect(jetonDuLien(`https://projet.supabase.co/auth/v1/verify?token=${jeton}&type=email_change&redirect_to=https%3A%2F%2Fwww.washboard.fr`)).toBe(jeton)
  })

  it.each([undefined, null, '', 'pas une adresse', 'https://projet.supabase.co/auth/v1/verify?type=email_change', 'https://projet.supabase.co/auth/v1/verify?token=court'])('rend null pour %j', lien => {
    expect(jetonDuLien(lien)).toBeNull()
  })
})

describe('lienChangementEmail', () => {
  it('porte les deux jetons vers la page de confirmation (qui ne change rien à elle seule)', () => {
    const lien = new URL(lienChangementEmail('https://www.washboard.fr', 'a'.repeat(30), 'b'.repeat(30)))
    expect(lien.origin + lien.pathname).toBe('https://www.washboard.fr/changer-email')
    expect(lien.searchParams.get('a')).toBe('a'.repeat(30))
    expect(lien.searchParams.get('n')).toBe('b'.repeat(30))
  })
})

describe('masquerAdresse', () => {
  it('garde la première lettre et le domaine', () => {
    expect(masquerAdresse('jean.dupont@exemple.fr')).toBe('j***@exemple.fr')
    expect(masquerAdresse('a@b.fr')).toBe('a***@b.fr')
  })

  it('ne rend rien de lisible quand ce n’est pas une adresse', () => {
    expect(masquerAdresse('')).toBe('***')
    expect(masquerAdresse('@exemple.fr')).toBe('***')
    expect(masquerAdresse('sans-arobase')).toBe('***')
  })
})
