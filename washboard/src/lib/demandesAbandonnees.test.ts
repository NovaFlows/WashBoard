import { describe, it, expect } from 'vitest'
import {
  BrouillonSchema, DELAI_ABANDON_MIN, contactRetenu, emailSurPourFiltre, estAbandonnee, lienAppel, lienSms, limiteConservation, messageRelance, prenomDe, MENTION_STOP, lienEmail,
} from './demandesAbandonnees'

describe('contactRetenu', () => {
  it('garde un téléphone valide sous sa forme canonique', () => {
    expect(contactRetenu({ client_phone: '06 12 34 56 78' })?.telephone).toBe('0612345678')
  })
  it('garde un e-mail valide, en minuscules', () => {
    expect(contactRetenu({ client_email: 'Marie@Exemple.fr' })?.email).toBe('marie@exemple.fr')
  })
  it('rien à rappeler : null (rien n’est stocké)', () => {
    expect(contactRetenu({ client_name: 'Marie' })).toBeNull()
    expect(contactRetenu({ client_phone: '12', client_email: 'pas-un-mail' })).toBeNull()
  })
  it('un nom seul ne suffit pas, mais accompagne un contact', () => {
    expect(contactRetenu({ client_name: '  Marie  ', client_phone: '0612345678' })?.nom).toBe('Marie')
  })
  it('refuse une adresse qui casserait un filtre PostgREST', () => {
    expect(contactRetenu({ client_email: 'a,b@exemple.fr' })).toBeNull()
    expect(contactRetenu({ client_email: 'a(b)@exemple.fr' })).toBeNull()
    expect(emailSurPourFiltre('marie@exemple.fr')).toBe(true)
  })
})

describe('estAbandonnee', () => {
  const now = Date.parse('2026-12-08T12:00:00Z')
  it('pas avant le délai', () => {
    expect(estAbandonnee(new Date(now - (DELAI_ABANDON_MIN - 1) * 60_000).toISOString(), now)).toBe(false)
  })
  it('au délai et après', () => {
    expect(estAbandonnee(new Date(now - DELAI_ABANDON_MIN * 60_000).toISOString(), now)).toBe(true)
    expect(estAbandonnee(new Date(now - 5 * 3600_000).toISOString(), now)).toBe(true)
  })
  it('date illisible : jamais abandonnée', () => {
    expect(estAbandonnee('n’importe quoi', now)).toBe(false)
  })
})

describe('limiteConservation', () => {
  it('30 jours avant', () => {
    expect(limiteConservation(Date.parse('2026-12-31T00:00:00Z'))).toBe('2026-12-01T00:00:00.000Z')
  })
})

describe('message et liens', () => {
  it('prénom : premier mot', () => {
    expect(prenomDe('  Marie Dupont ')).toBe('Marie')
    expect(prenomDe(null)).toBe('')
  })
  it('message avec prénom et prestation', () => {
    const m = messageRelance('Yanis', 'Marie Dupont', 'Lavage complet')
    expect(m).toContain('Bonjour Marie,')
    expect(m).toContain('Yanis')
    expect(m).toContain('Lavage complet')
  })
  it('message sans nom ni prestation', () => {
    expect(messageRelance('Yanis', null, null).startsWith('Bonjour, c')).toBe(true)
  })
  it('la mention STOP finit toujours le message, même personnalisé', () => {
    expect(messageRelance('Yanis', 'Marie', null).endsWith(MENTION_STOP)).toBe(true)
    const m = messageRelance('Yanis', 'Marie Dupont', 'Lavage', 'Salut {prenom}, {laveur} ici. {prestation} ? {lien}', 'https://x/book/y')
    expect(m).toBe(`Salut Marie, Yanis ici. « Lavage » ? https://x/book/y
${MENTION_STOP}`)
    expect(messageRelance('Y', null, null, '   ').endsWith(MENTION_STOP)).toBe(true)
  })
  it('le lien de réservation est glissé dans le message par défaut', () => {
    expect(messageRelance('Yanis', 'Marie', null, null, 'https://x/book/y')).toContain('https://x/book/y')
  })
  it('lien e-mail', () => {
    expect(lienEmail('a@b.fr', 'Sujet', 'x y')).toBe('mailto:a@b.fr?subject=Sujet&body=x%20y')
  })
  it('liens sms et appel', () => {
    expect(lienAppel('+33 6 12 34 56 78')).toBe('tel:+33612345678')
    expect(lienSms('0612345678', 'a b')).toBe('sms:0612345678?&body=a%20b')
  })
})

describe('BrouillonSchema', () => {
  const ok = { washer_id: '11111111-1111-4111-8111-111111111111', session_id: '22222222-2222-4222-8222-222222222222' }
  it('accepte le minimum', () => { expect(BrouillonSchema.safeParse(ok).success).toBe(true) })
  it('refuse un identifiant qui n’est pas un uuid', () => {
    expect(BrouillonSchema.safeParse({ ...ok, washer_id: 'x' }).success).toBe(false)
  })
  it('refuse un nom démesuré', () => {
    expect(BrouillonSchema.safeParse({ ...ok, client_name: 'a'.repeat(500) }).success).toBe(false)
  })
})

describe('demandesAbandonneesActives (ouverte à tout le Pro)', () => {
  it('ouverte pour tout laveur Pro, fermée sous l’offre Pro', async () => {
    const { demandesAbandonneesActives } = await import('./demandesAbandonnees')
    expect(demandesAbandonneesActives({ plan: 'pro', slug: 'autonettoyage' })).toBe(true)
    expect(demandesAbandonneesActives({ plan: 'pro', slug: 'un-autre-laveur' })).toBe(true)
    expect(demandesAbandonneesActives({ plan: 'starter', slug: 'autonettoyage' })).toBe(false)
    expect(demandesAbandonneesActives(null)).toBe(false)
  })
})

describe('pagination des prospects', () => {
  it('vueProspects : « à rappeler » par défaut et pour toute valeur inconnue', async () => {
    const { vueProspects } = await import('./demandesAbandonnees')
    expect(vueProspects(undefined)).toBe('a_rappeler')
    expect(vueProspects('contactees')).toBe('contactees')
    expect(vueProspects('n’importe quoi')).toBe('a_rappeler')
  })

  it('pageProspects : 15 par page, tranche inclusive prête pour .range()', async () => {
    const { pageProspects, PROSPECTS_PAR_PAGE } = await import('./demandesAbandonnees')
    expect(PROSPECTS_PAR_PAGE).toBe(15)
    expect(pageProspects(undefined, 40)).toEqual({ page: 1, pages: 3, debut: 0, fin: 14 })
    expect(pageProspects('2', 40)).toEqual({ page: 2, pages: 3, debut: 15, fin: 29 })
    expect(pageProspects('3', 40)).toEqual({ page: 3, pages: 3, debut: 30, fin: 44 })
  })

  it('pageProspects : exactement 15 = une seule page, zéro = une page vide', async () => {
    const { pageProspects } = await import('./demandesAbandonnees')
    expect(pageProspects('1', 15).pages).toBe(1)
    expect(pageProspects('1', 16).pages).toBe(2)
    expect(pageProspects('1', 0)).toEqual({ page: 1, pages: 1, debut: 0, fin: 14 })
  })

  it('pageProspects : un numéro absurde, négatif ou trop grand est ramené dans les bornes', async () => {
    const { pageProspects } = await import('./demandesAbandonnees')
    expect(pageProspects('abc', 40).page).toBe(1)
    expect(pageProspects('-4', 40).page).toBe(1)
    expect(pageProspects('0', 40).page).toBe(1)
    expect(pageProspects('99', 40).page).toBe(3)
  })
})
