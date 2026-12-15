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
  it('lit le numéro sans indice de pays : un 06 français et un +32 belge restent eux-mêmes', () => {
    // Le champ téléphone envoie un canonique ; relire un 06… sous le pays du laveur en ferait un numéro belge.
    for (const [saisie, attendu] of [['0612345678', '0612345678'], ['0694123456', '0694123456'], ['+32470123456', '+32470123456'], ['+41791234567', '+41791234567'], ['+4917612345678', '+4917612345678'], ['+68987123456', '+68987123456']]) {
      expect(contactRetenu({ client_phone: saisie })?.telephone, saisie).toBe(attendu)
    }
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

  it('pageProspects : 10 par page, tranche inclusive prête pour .range()', async () => {
    const { pageProspects, PROSPECTS_PAR_PAGE } = await import('./demandesAbandonnees')
    expect(PROSPECTS_PAR_PAGE).toBe(10)
    expect(pageProspects(undefined, 25)).toEqual({ page: 1, pages: 3, debut: 0, fin: 9 })
    expect(pageProspects('2', 25)).toEqual({ page: 2, pages: 3, debut: 10, fin: 19 })
    expect(pageProspects('3', 25)).toEqual({ page: 3, pages: 3, debut: 20, fin: 29 })
  })

  it('pageProspects : exactement 10 = une seule page, zéro = une page vide', async () => {
    const { pageProspects } = await import('./demandesAbandonnees')
    expect(pageProspects('1', 10).pages).toBe(1)
    expect(pageProspects('1', 11).pages).toBe(2)
    expect(pageProspects('1', 0)).toEqual({ page: 1, pages: 1, debut: 0, fin: 9 })
  })

  it('pageProspects : un numéro absurde, négatif ou trop grand est ramené dans les bornes', async () => {
    const { pageProspects } = await import('./demandesAbandonnees')
    expect(pageProspects('abc', 40).page).toBe(1)
    expect(pageProspects('-4', 40).page).toBe(1)
    expect(pageProspects('0', 40).page).toBe(1)
    expect(pageProspects('99', 25).page).toBe(3)
  })
})

describe('filtres des prospects : ville et jour', () => {
  it('villeDepuisAdresse : la ville après le code postal, jamais le reste de l’adresse', async () => {
    const { villeDepuisAdresse } = await import('./demandesAbandonnees')
    expect(villeDepuisAdresse('12 rue des Lilas, 73000 Chambéry, France')).toBe('Chambéry')
    expect(villeDepuisAdresse('Avenue Louise 54, 1050 Bruxelles, Belgique')).toBe('Bruxelles')
    expect(villeDepuisAdresse('3 place Bellecour, 69002 Lyon Cedex 02, France')).toBe('Lyon')
    expect(villeDepuisAdresse('3 place Bellecour, 69002 Lyon Cedex 02, France')).not.toContain('Bellecour')
  })

  it('villeDepuisAdresse : rien de lisible → null', async () => {
    const { villeDepuisAdresse } = await import('./demandesAbandonnees')
    expect(villeDepuisAdresse(null)).toBeNull()
    expect(villeDepuisAdresse('')).toBeNull()
    expect(villeDepuisAdresse('chez moi')).toBeNull()
  })

  it('jourValide : un vrai jour AAAA-MM-JJ, sinon null', async () => {
    const { jourValide } = await import('./demandesAbandonnees')
    expect(jourValide('2026-12-09')).toBe('2026-12-09')
    expect(jourValide('2026-02-31')).toBeNull()
    expect(jourValide('09/12/2026')).toBeNull()
    expect(jourValide(undefined)).toBeNull()
  })

  it('plageDuJour : minuit à minuit dans le fuseau du laveur', async () => {
    const { plageDuJour } = await import('./demandesAbandonnees')
    // Paris en décembre = UTC+1 ; Cayenne = UTC−3 ; Paris en été = UTC+2.
    expect(plageDuJour('2026-12-09', 'Europe/Paris')).toEqual({ debut: '2026-12-08T23:00:00.000Z', fin: '2026-12-09T23:00:00.000Z' })
    expect(plageDuJour('2026-12-09', 'America/Cayenne')).toEqual({ debut: '2026-12-09T03:00:00.000Z', fin: '2026-12-10T03:00:00.000Z' })
    expect(plageDuJour('2026-07-01', 'Europe/Paris')).toEqual({ debut: '2026-06-30T22:00:00.000Z', fin: '2026-07-01T22:00:00.000Z' })
  })

  it('plageDuJour : le changement d’heure ne décale pas la fin de la journée', async () => {
    const { plageDuJour } = await import('./demandesAbandonnees')
    // 2026-10-25 : Paris repasse à l’heure d’hiver, la journée dure 25 h.
    expect(plageDuJour('2026-10-25', 'Europe/Paris')).toEqual({ debut: '2026-10-24T22:00:00.000Z', fin: '2026-10-25T23:00:00.000Z' })
  })
})

describe('zone = département', () => {
  it('departementDepuisCodePostal : deux chiffres, trois outre-mer, 2A/2B en Corse', async () => {
    const { departementDepuisCodePostal } = await import('./demandesAbandonnees')
    expect(departementDepuisCodePostal('75008')).toBe('75')
    expect(departementDepuisCodePostal('92100')).toBe('92')
    expect(departementDepuisCodePostal('01000')).toBe('01')
    expect(departementDepuisCodePostal('97300')).toBe('973')
    expect(departementDepuisCodePostal('97400')).toBe('974')
    expect(departementDepuisCodePostal('20000')).toBe('2A')
    expect(departementDepuisCodePostal('20200')).toBe('2B')
  })

  it('departementDepuisCodePostal : pas un code français → null', async () => {
    const { departementDepuisCodePostal } = await import('./demandesAbandonnees')
    expect(departementDepuisCodePostal('1050')).toBeNull()
    expect(departementDepuisCodePostal('99999')).toBeNull()
    expect(departementDepuisCodePostal('abcde')).toBeNull()
  })

  it('departementDepuisAdresse : lit le code postal de l’adresse', async () => {
    const { departementDepuisAdresse } = await import('./demandesAbandonnees')
    expect(departementDepuisAdresse('12 rue Victor Hugo, 92100 Boulogne-Billancourt, France')).toBe('92')
    expect(departementDepuisAdresse('Avenue Louise 54, 1050 Bruxelles, Belgique')).toBeNull()
    expect(departementDepuisAdresse('chez moi')).toBeNull()
  })

  it('libelleDepartement : le nom seul, sans le numéro', async () => {
    const { libelleDepartement } = await import('./demandesAbandonnees')
    expect(libelleDepartement('92')).toBe('Hauts-de-Seine')
    expect(libelleDepartement('2A')).toBe('Corse-du-Sud')
    expect(libelleDepartement('inconnu')).toBe('inconnu')
  })
})

describe('facettesProspects : les choix de filtre et leurs nombres', () => {
  const l = (maj: string, departement: string | null) => ({ maj, departement })
  const lignes = [
    l('2026-12-09T10:00:00Z', '92'), l('2026-12-09T11:00:00Z', '92'), l('2026-12-09T12:00:00Z', '75'),
    l('2026-12-08T10:00:00Z', '92'), l('2026-12-08T11:00:00Z', null),
  ]

  it('sans filtre : tous les jours (récent d’abord) et tous les départements (le plus fourni d’abord, inconnu en dernier)', async () => {
    const { facettesProspects, ZONE_INCONNUE } = await import('./demandesAbandonnees')
    const f = facettesProspects(lignes, 'Europe/Paris', null, null)
    expect(f.jours).toEqual([{ jour: '2026-12-09', n: 3 }, { jour: '2026-12-08', n: 2 }])
    expect(f.zones).toEqual([{ nom: '92', n: 3 }, { nom: '75', n: 1 }, { nom: ZONE_INCONNUE, n: 1 }])
  })

  it('avec un département choisi, les jours ne comptent que ce département', async () => {
    const { facettesProspects } = await import('./demandesAbandonnees')
    expect(facettesProspects(lignes, 'Europe/Paris', null, '92').jours).toEqual([{ jour: '2026-12-09', n: 2 }, { jour: '2026-12-08', n: 1 }])
  })

  it('avec un jour choisi, les départements ne comptent que ce jour', async () => {
    const { facettesProspects, ZONE_INCONNUE } = await import('./demandesAbandonnees')
    expect(facettesProspects(lignes, 'Europe/Paris', '2026-12-08', null).zones).toEqual([{ nom: '92', n: 1 }, { nom: ZONE_INCONNUE, n: 1 }])
  })

  it('jourLocal : le jour est celui du fuseau du laveur (23 h 30 UTC = lendemain à Paris)', async () => {
    const { jourLocal } = await import('./demandesAbandonnees')
    expect(jourLocal('2026-12-09T23:30:00Z', 'Europe/Paris')).toBe('2026-12-10')
    expect(jourLocal('2026-12-09T23:30:00Z', 'America/Cayenne')).toBe('2026-12-09')
  })
})

describe('adresses saisies à la main (texte libre)', () => {
  it('lit le code postal n’importe où, avec ou sans virgules', async () => {
    const { villeDepuisAdresse, departementDepuisAdresse } = await import('./demandesAbandonnees')
    expect(villeDepuisAdresse('10 rue de la Paix 75002 Paris')).toBe('Paris')
    expect(departementDepuisAdresse('10 rue de la Paix 75002 Paris')).toBe('75')
    expect(villeDepuisAdresse('Paris 75008')).toBe('Paris')
    expect(departementDepuisAdresse('Paris 75008')).toBe('75')
    expect(departementDepuisAdresse('3 allée des Roses, 92000 Nanterre, France')).toBe('92')
  })

  it('un code postal sans ville lisible donne quand même le département (la ville n’est pas devinée)', async () => {
    const { villeDepuisAdresse, departementDepuisAdresse } = await import('./demandesAbandonnees')
    expect(villeDepuisAdresse('12 rue des Lilas 94000')).toBeNull()
    expect(departementDepuisAdresse('12 rue des Lilas 94000')).toBe('94')
  })

  it('sans code postal : ni département ni ville inventés', async () => {
    const { villeDepuisAdresse, departementDepuisAdresse } = await import('./demandesAbandonnees')
    expect(departementDepuisAdresse('10 rue de la Paix, Paris')).toBeNull()
    expect(villeDepuisAdresse('10 rue de la Paix, Paris')).toBeNull()
  })
})
