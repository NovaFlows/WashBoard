import { describe, expect, it } from 'vitest'
import { chercherReponses, normaliser } from './chercher'
import { orienter, problemeConnu } from './orienter'
import { washEOuvert } from './ouverture'
import { COMPLEMENTS_WASH_E, GUIDE_WASH_E } from './complements'
import { en } from '@/lib/i18n/dictionnaires/en'
import { es } from '@/lib/i18n/dictionnaires/es'
import { de } from '@/lib/i18n/dictionnaires/de'

const fr = (s: string) => s
const ids = (q: string, t = fr) => chercherReponses(q, t).map(r => r.entry.id)

describe('normaliser', () => {
  it('enlève accents, majuscules et ponctuation', () => {
    expect(normaliser('Où est-ce ? Œuvre ÀÉÎ')).toBe('ou est ce oeuvre aei')
  })
})

describe('chercherReponses', () => {
  it('trouve les horaires', () => {
    expect(ids('comment changer mes horaires')[0]).toBe('horaires')
    expect(ids('je veux modifier mes heures douverture')).toContain('horaires')
  })
  it('trouve les tarifs des offres, au singulier comme au pluriel', () => {
    expect(ids('combien coûte le pro ?')[0]).toBe('offres-prix')
    expect(ids('quel est le prix de l’abonnement starter')).toContain('offres-prix')
  })
  it('trouve le pixel Meta', () => {
    expect(ids('comment mettre mon pixel facebook')[0]).toBe('pixel-meta')
  })
  it('trouve une réponse du guide', () => {
    expect(ids('où trouver mon lien de réservation')[0]).toBe('lien-reservation')
    expect(ids('comment connecter google agenda')[0]).toBe('google-agenda')
  })
  it('ne propose rien quand la question n’a aucun rapport', () => {
    expect(ids('quelle est la capitale du Japon')).toEqual([])
    expect(ids('')).toEqual([])
    expect(ids('???')).toEqual([])
  })
  it('cherche dans la langue de l’utilisateur', () => {
    const t = (s: string) => en[s] ?? s
    expect(ids('how do I change my opening hours', t)[0]).toBe('horaires')
    expect(ids('what are the plans and prices', t)[0]).toBe('offres-prix')
  })
  it('rend au plus trois réponses, la meilleure d’abord', () => {
    const r = chercherReponses('prix tarif offre', fr)
    expect(r.length).toBeLessThanOrEqual(3)
    expect(r.map(x => x.score)).toEqual([...r.map(x => x.score)].sort((a, b) => b - a))
  })
})

describe('orienter', () => {
  it('le cas de la vraie question : plus d’accès à l’ancienne adresse e-mail', () => {
    expect(orienter('Bonsoir j’ai soucis au niveau de l’adresse mail je n’arrive pas à la changer, je n’ai plus accès à l’ancienne adresse')).toBe('sensible')
  })
  it('sujets sensibles, dans les quatre langues', () => {
    for (const q of ['je veux être remboursé', 'comment supprimer mon compte', 'I want a refund', 'delete my account', 'quiero cancelar mi suscripción', 'ich möchte mein Konto löschen', 'mon compte a été piraté'])
      expect(orienter(q), q).toBe('sensible')
  })
  it('demandes de fonction, dans les quatre langues', () => {
    for (const q of ['j’aimerais pouvoir envoyer des factures groupées', 'ce serait bien d’avoir une intégration TikTok', 'it would be great to have dark mode', 'me gustaría una nueva función', 'ich wünsche mir eine neue Funktion'])
      expect(orienter(q), q).toBe('idee')
  })
  it('problèmes, dans les quatre langues', () => {
    for (const q of ['le calendrier ne marche pas', 'j’ai une erreur à l’enregistrement', 'the page is not working', 'no funciona el botón', 'es funktioniert nicht'])
      expect(orienter(q), q).toBe('bug')
  })
  it('une question ordinaire reste ordinaire', () => {
    for (const q of ['où trouver mon lien de réservation', 'combien coûte le pro', 'how do I add a service']) expect(orienter(q), q).toBe('normal')
  })
})

describe('problemeConnu', () => {
  it('ne signale rien tant que la liste est vide', () => {
    expect(problemeConnu('changer mon email')).toBeNull()
  })
})

describe('washEOuvert', () => {
  const avant = Date.parse('2026-12-23T15:59:59Z')
  it('ouvert à tous depuis le 2026-12-23, AutoNett seulement avant ; jamais sans adresse', () => {
    expect(washEOuvert('un-autre-laveur', avant)).toBe(false)
    expect(washEOuvert('autonettoyage', avant)).toBe(true)
    expect(washEOuvert('autonettoyage')).toBe(true)
    expect(washEOuvert('un-autre-laveur')).toBe(true)
    expect(washEOuvert('demo-eclat-mobile')).toBe(false)
    expect(washEOuvert(null)).toBe(false)
    expect(washEOuvert('')).toBe(false)
  })
})

describe('traductions de Wash-E', () => {
  it.each([['en', en], ['es', es], ['de', de]] as const)('%s : les réponses ajoutées au guide sont traduites', (_l, d) => {
    const manquants: string[] = []
    for (const texte of [COMPLEMENTS_WASH_E.title, COMPLEMENTS_WASH_E.summary, ...COMPLEMENTS_WASH_E.entries.flatMap(e => [e.question, e.answer])]) {
      if (!d[texte]) manquants.push(texte.slice(0, 80))
    }
    expect(manquants).toEqual([])
  })
  it('le guide complété garde ses identifiants uniques', () => {
    const tous = GUIDE_WASH_E.flatMap(s => s.entries.map(e => e.id))
    expect(new Set(tous).size).toBe(tous.length)
  })
})

describe('questions sans sujet', () => {
  it('« ça marche pas » et « je veux désactiver ça » sont trop vagues', async () => {
    const { tropVague } = await import('./orienter')
    expect(tropVague('Ça marche pas')).toBe(true)
    expect(tropVague('Je veux désactiver ça')).toBe(true)
    expect(tropVague('Les notifications ne marchent pas')).toBe(false)
    expect(tropVague('Je veux désactiver les rappels')).toBe(false)
  })
})
