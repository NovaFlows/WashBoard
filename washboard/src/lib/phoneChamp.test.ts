import { describe, it, expect } from 'vitest'
import { normalizePhone, normaliserMobile, telephoneDuPays, type PaysTelephone } from './phone'
import { sansTraduction } from './i18n/traduire'
import {
  PAYS_CHAMP, choisirPays, codeDepuisConnexion, codeParDefautDuTelephone, codesVerrouilles, composer, decomposer, detecterIndicatif, erreurChamp, estCodePaysChamp,
  etatInitial, evaluer, filtrerPays, grouper, paysChamp, quitter, saisir, type CodePaysChamp, type EtatChamp,
} from './phoneChamp'
import attendu from './phoneNonRegression.attendu.json'

const t = sansTraduction

describe('liste', () => {
  it('compte quinze pays en trois groupes, sans le Québec', () => {
    expect(PAYS_CHAMP).toHaveLength(15)
    expect(PAYS_CHAMP.map(p => p.groupe)).toEqual([0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 2, 2, 2, 2])
    expect(PAYS_CHAMP.some(p => p.indicatif === '+1')).toBe(false)
    expect(estCodePaysChamp('QC')).toBe(false)
    expect(estCodePaysChamp('PF')).toBe(true)
  })
})

describe('composer : la valeur envoyée ne change pas', () => {
  it.each([
    ['FR', '06 12 34 56 78', '0612345678'],
    ['FR', '612345678', '0612345678'],
    ['FR', '0612345678', '0612345678'],
    ['FR', '06.12.34.56.78', '0612345678'],
    ['GF', '0694 12 34 56', '0694123456'],
    ['GF', '694123456', '0694123456'],
    ['GP', '0690 12 34 56', '0690123456'],
    ['MQ', '0696 12 34 56', '0696123456'],
    ['RE', '0692 12 34 56', '0692123456'],
    ['YT', '0639 12 34 56', '0639123456'],
    ['RE', '0639 12 34 56', '0639123456'],
    ['BE', '0470 12 34 56', '+32470123456'],
    ['BE', '470123456', '+32470123456'],
    ['CH', '079 123 45 67', '+41791234567'],
    ['LU', '621 123 456', '+352621123456'],
    ['DE', '0176 12345678', '+4917612345678'],
    ['ES', '612 34 56 78', '+34612345678'],
    ['PF', '87 12 34 56', '+68987123456'],
    ['NC', '75 12 34', '+687751234'],
    ['WF', '82 12 34', '+681821234'],
    ['PM', '55 12 34', '+508551234'],
  ] as const)('%s « %s » donne %s', (code, saisie, attenduCanonique) => {
    const r = composer(code, saisie)
    expect(r.canonique).toBe(attenduCanonique)
    expect(r.valeur).toBe(attenduCanonique)
  })

  it('refuse un préfixe qui ne colle pas avec l’indicatif (0694 sous la Guadeloupe, 06 sous la Guyane)', () => {
    expect(composer('GP', '0694 12 34 56').canonique).toBeNull()
    expect(composer('GF', '06 12 34 56 78').canonique).toBeNull()
    expect(composer('GP', '0694 12 34 56').valeur).toBe('+590694123456')
  })

  it('renvoie la chaîne reconstruite brute tant que le numéro est incomplet, vide quand il n’y a rien', () => {
    expect(composer('FR', '06 12')).toEqual({ valeur: '+33612', canonique: null })
    expect(composer('FR', '')).toEqual({ valeur: '', canonique: null })
    expect(composer('FR', '0')).toEqual({ valeur: '', canonique: null })
  })

  it('ignore tous les zéros de tête, mais pas ceux du milieu', () => {
    expect(composer('FR', '00612345678').canonique).toBe('0612345678')
    expect(composer('BE', '0 0470 12 34 56').canonique).toBe('+32470123456')
  })

  it('refuse un 0 en tête sous un pays sans 0 (LU, ES, Pacifique) : un 06 français n’y devient pas un mobile local', () => {
    for (const code of ['LU', 'ES', 'PF', 'NC', 'WF', 'PM'] as CodePaysChamp[]) {
      expect(composer(code, '06 12 34 56 78').canonique, code).toBeNull()
      expect(composer(code, '0612345678').canonique, code).toBeNull()
    }
    // La valeur transmise garde le 0 : isValidPhone / normalizePhone des écrans la refusent aussi.
    for (const [code, saisie] of [['ES', '06 12 34 56 78'], ['LU', '0612345678'], ['BE', '06 12 34 56 78'], ['PF', '0612345678']] as [CodePaysChamp, string][]) {
      const v = composer(code, saisie).valeur
      expect(normalizePhone(v), `${code} ${v}`).toBeNull()
    }
    expect(composer('ES', '612 34 56 78').canonique).toBe('+34612345678')
    expect(composer('LU', '621 123 456').canonique).toBe('+352621123456')
    expect(composer('PF', '87 12 34 56').canonique).toBe('+68987123456')
  })

  it('refuse lettres et « + » restés dans la case plutôt que de les jeter', () => {
    expect(composer('FR', '06 12 34 56 7a').canonique).toBeNull()
    expect(composer('FR', '+3 06 12 34 56 78').canonique).toBeNull()
  })

  it('donne la même chaîne que la saisie d’aujourd’hui pour un numéro tapé sans indicatif (comparé à telephoneDuPays)', () => {
    const locaux = ['06 12 34 56 78', '0612345678', '612345678', '0470 12 34 56', '470 12 34 56', '079 123 45 67', '79 123 45 67', '621 123 456', '0176 12345678', '176 12345678', '612 34 56 78', '12', '', '0694123456']
    const pays: [CodePaysChamp, PaysTelephone][] = [['FR', 'FR'], ['BE', 'BE'], ['CH', 'CH'], ['LU', 'LU'], ['DE', 'DE'], ['ES', 'ES']]
    for (const [code, ancien] of pays) {
      for (const saisie of locaux) {
        const nouveau = composer(code, saisie).canonique
        const avant = telephoneDuPays(saisie, ancien)
        // Écart voulu : sous LU ou ES, un 0 en tête est refusé (un 06 français y deviendrait un mobile valide).
        if ((code === 'LU' || code === 'ES') && /^0/.test(saisie.trim())) { expect(nouveau, `${code} « ${saisie} »`).toBeNull(); continue }
        // Écart voulu : sous BE, un 06/07 de dix chiffres est refusé (aucun numéro belge n'a cette forme).
        if (code === 'BE' && /^0[1-35-9]\d{8}$/.test(saisie.replace(/\D/g, ''))) { expect(nouveau, `${code} « ${saisie} »`).toBeNull(); continue }
        expect(nouveau, `${code} « ${saisie} »`).toBe(avant)
      }
    }
  })

  it('reproduit chaque ligne de phoneNonRegression.attendu.json exprimable en (pays, numéro)', () => {
    let compares = 0
    for (const [entree, sortie] of Object.entries(attendu.sorties)) {
      const compact = entree.replace(/[\s.\-()]/g, '')
      const det = detecterIndicatif(entree)
      if (det && 'code' in det) {
        // Avec « + » ou « 00 » : le champ lit le numéro sous le pays détecté, comme normalizePhone sans indice.
        expect(composer(det.code, det.reste).canonique, entree).toBe(normalizePhone(entree))
        compares++
      } else if (!det && /^0[1-9]/.test(compact) && !/^(00)/.test(compact)) {
        // Tapé avec son zéro de tête sous la France, comme dans l'ancien champ de réservation.
        expect(composer('FR', entree).canonique, entree).toBe(sortie.normalizePhone_FR)
        compares++
      }
    }
    expect(compares).toBeGreaterThan(40)
  })
})

describe('decomposer', () => {
  it.each([
    ['0612345678', 'FR', '06 12 34 56 78'],
    ['0694123456', 'GF', '0694 12 34 56'],
    ['0690123456', 'GP', '0690 12 34 56'],
    ['0696123456', 'MQ', '0696 12 34 56'],
    ['0692123456', 'RE', '0692 12 34 56'],
    ['0639123456', 'YT', '0639 12 34 56'],
    ['0269123456', 'YT', '0269 12 34 56'],
    ['+32470123456', 'BE', '0470 12 34 56'],
    ['+41791234567', 'CH', '079 123 45 67'],
    ['+352621123456', 'LU', '621 123 456'],
    ['+4917612345678', 'DE', '0176 12345678'],
    ['+34612345678', 'ES', '612 34 56 78'],
    ['+68987123456', 'PF', '87 12 34 56'],
    ['+687751234', 'NC', '75 12 34'],
    ['+681821234', 'WF', '82 12 34'],
    ['+508551234', 'PM', '55 12 34'],
  ] as const)('%s donne %s / « %s »', (enregistre, code, saisie) => {
    expect(decomposer(enregistre)).toEqual({ code, saisie })
  })

  it('lit aussi une ancienne saisie libre qui se normalise', () => {
    expect(decomposer('06 12 34 56 78')).toEqual({ code: 'FR', saisie: '06 12 34 56 78' })
    expect(decomposer('+33 6 12 34 56 78')).toEqual({ code: 'FR', saisie: '06 12 34 56 78' })
  })

  it('un fixe belge à 8 chiffres garde sa forme non regroupée', () => {
    expect(decomposer('+3221234567')).toEqual({ code: 'BE', saisie: '021234567' })
  })

  it('rend null pour une valeur illisible, vide ou hors liste (+44, Québec)', () => {
    for (const v of ['', null, undefined, 'abc', '12345', 'appeler Marie', '+447911123456', '+15142345678']) expect(decomposer(v)).toBeNull()
  })

  it('aller-retour : composer(decomposer(x)) rend x pour tous les canoniques', () => {
    for (const c of ['0612345678', '0102030405', '0694123456', '0590123456', '0262123456', '0639123456', '+32470123456', '+41791234567', '+352621123456', '+4917612345678', '+34612345678', '+68987123456', '+687751234', '+681821234', '+508551234']) {
      const d = decomposer(c)
      expect(d, c).not.toBeNull()
      expect(composer(d!.code, d!.saisie).canonique, c).toBe(c)
    }
  })
})

describe('detecterIndicatif', () => {
  it('lit un numéro collé avec + ou 00 et retire le zéro après l’indicatif', () => {
    expect(detecterIndicatif('+32 470 12 34 56')).toEqual({ code: 'BE', reste: '470123456' })
    expect(detecterIndicatif('0032 470 12 34 56')).toEqual({ code: 'BE', reste: '470123456' })
    expect(detecterIndicatif('+33 (0)6 12 34 56 78')).toEqual({ code: 'FR', reste: '612345678' })
    expect(detecterIndicatif('+33612345678')).toEqual({ code: 'FR', reste: '612345678' })
    expect(detecterIndicatif('+352 621 123 456')).toEqual({ code: 'LU', reste: '621123456' })
    expect(detecterIndicatif('+689 87 12 34 56')).toEqual({ code: 'PF', reste: '87123456' })
  })

  it('+262 : Mayotte pour 0639 et 0269, La Réunion sinon', () => {
    expect(detecterIndicatif('+262 639 12 34 56')).toEqual({ code: 'YT', reste: '639123456' })
    expect(detecterIndicatif('+262 269 12 34 56')).toEqual({ code: 'YT', reste: '269123456' })
    expect(detecterIndicatif('+262 692 12 34 56')).toEqual({ code: 'RE', reste: '692123456' })
  })

  it('distingue les départements d’outre-mer par leur indicatif', () => {
    expect(detecterIndicatif('+590690123456')).toEqual({ code: 'GP', reste: '690123456' })
    expect(detecterIndicatif('+596696123456')).toEqual({ code: 'MQ', reste: '696123456' })
    expect(detecterIndicatif('+594694123456')).toEqual({ code: 'GF', reste: '694123456' })
  })

  it('un indicatif inconnu est signalé tout de suite', () => {
    expect(detecterIndicatif('+44 7911 123456')).toEqual({ inconnu: true })
    expect(detecterIndicatif('+1 514 234 5678')).toEqual({ inconnu: true })
    expect(detecterIndicatif('0044 7911')).toEqual({ inconnu: true })
  })

  it('ne dit rien tant que l’indicatif est en cours de frappe', () => {
    for (const debut of ['+', '+3', '+35', '+4', '+5', '+59', '+2', '+26', '+6', '00', '003']) expect(detecterIndicatif(debut), debut).toBeNull()
  })

  it('ne devine jamais un numéro sans + ni 00', () => {
    expect(detecterIndicatif('33612345678')).toBeNull()
    expect(detecterIndicatif('0612345678')).toBeNull()
    expect(detecterIndicatif('06 12 34 56 78')).toBeNull()
    expect(detecterIndicatif('')).toBeNull()
  })
})

describe('codeParDefautDuTelephone', () => {
  it.each([
    ['+68987123456', 'PF'], ['+687751234', 'NC'], ['+681821234', 'WF'], ['+508551234', 'PM'],
    ['0694123456', 'GF'], ['0690123456', 'GP'], ['0696123456', 'MQ'], ['0692123456', 'RE'], ['0639123456', 'YT'],
    ['+32470123456', 'BE'], ['+41791234567', 'CH'], ['+352621123456', 'LU'], ['+4917612345678', 'DE'], ['+34612345678', 'ES'],
    ['0612345678', 'FR'], ['06 12 34 56 78', 'FR'], ['+33612345678', 'FR'],
    ['+15142345678', 'FR'], ['', 'FR'], [null, 'FR'], [undefined, 'FR'], ['pas un numéro', 'FR'],
  ] as const)('%s donne %s', (tel, code) => {
    expect(codeParDefautDuTelephone(tel)).toBe(code)
  })
})

describe('codesVerrouilles', () => {
  it('garde les pays ouverts, l’outre-mer et les territoires ouverts, dans l’ordre de la liste', () => {
    expect(codesVerrouilles(['FR', 'BE', 'CH'], [])).toEqual(['FR', 'BE', 'CH', 'GP', 'MQ', 'GF', 'RE', 'YT'])
    expect(codesVerrouilles(['FR'], ['NC', 'PF'])).toEqual(['FR', 'GP', 'MQ', 'GF', 'RE', 'YT', 'PF', 'NC'])
    expect(codesVerrouilles(['FR', 'QC'], [])).not.toContain('QC')
  })
})

describe('filtrerPays', () => {
  const codes = (q: string) => filtrerPays(q).map(p => p.code)
  it('sans recherche, toute la liste', () => expect(codes('')).toHaveLength(15))
  it('par libellé, sans accent ni majuscule', () => {
    expect(codes('belg')).toEqual(['BE'])
    expect(codes('REUNION')).toEqual(['RE'])
    expect(codes('calédonie')).toEqual(['NC'])
  })
  it('par indicatif, avec ou sans +, début compris', () => {
    expect(codes('689')).toEqual(['PF'])
    expect(codes('+689')).toEqual(['PF'])
    expect(codes('59').sort()).toEqual(['GF', 'GP', 'MQ'])
    expect(codes('262')).toEqual(['RE', 'YT'])
  })
  it('par alias', () => {
    expect(codes('tahiti')).toEqual(['PF'])
    expect(codes('cayenne')).toEqual(['GF'])
    expect(codes('saint-martin')).toEqual(['GP'])
    expect(codes('deutschland')).toEqual(['DE'])
    expect(codes('miquelon')).toEqual(['PM'])
  })
  it('aucun résultat', () => expect(codes('zzz')).toEqual([]))
})

describe('grouper', () => {
  it('regroupe comme l’exemple quand le nombre de chiffres colle, sinon laisse tel quel', () => {
    expect(grouper('FR', '0612345678')).toBe('06 12 34 56 78')
    expect(grouper('BE', '0470123456')).toBe('0470 12 34 56')
    expect(grouper('PF', '87123456')).toBe('87 12 34 56')
    expect(grouper('FR', '061234')).toBe('061234')
  })
})

const ouvrir = (code: CodePaysChamp, texte = ''): EtatChamp => ({ code, texte, touche: false, inconnu: false, modifie: false })

describe('état du champ', () => {
  it('une valeur enregistrée illisible reste telle quelle, sans erreur, et quitter() n’y touche pas', () => {
    const e = etatInitial('appeler Marie 06 12', 'BE')
    expect(e).toMatchObject({ code: 'BE', texte: 'appeler Marie 06 12', modifie: false })
    expect(erreurChamp(e, {}, t)).toBeNull()
    expect(quitter(e)).toBe(e)
  })

  it('une valeur enregistrée lisible prend son pays, pas celui par défaut', () => {
    expect(etatInitial('0694123456', 'FR')).toMatchObject({ code: 'GF', texte: '0694 12 34 56' })
    expect(etatInitial('+32470123456', 'FR')).toMatchObject({ code: 'BE', texte: '0470 12 34 56' })
    expect(etatInitial('', 'PF')).toMatchObject({ code: 'PF', texte: '' })
    expect(etatInitial(null, 'PF')).toMatchObject({ code: 'PF', texte: '' })
  })

  it('une ancienne saisie « +… » à demi lisible retombe sur la détection', () => {
    expect(etatInitial('+32 470 12 34 56 (Marie', 'FR').code).toBe('FR')
    expect(etatInitial('+32 470 12 34 56', 'FR')).toMatchObject({ code: 'BE', texte: '0470 12 34 56' })
  })

  it('la frappe 06 12 34 56 78 sous +33 donne 0612345678, sans rien regrouper pendant la frappe', () => {
    let e = ouvrir('FR')
    for (const texte of ['0', '06', '06 1', '06 12 34 56 78']) e = saisir(e, texte).etat
    expect(e.texte).toBe('06 12 34 56 78')
    expect(evaluer(e)).toEqual({ valeur: '0612345678', canonique: '0612345678', valide: true })
    expect(saisir(ouvrir('FR'), '0612').etat.texte).toBe('0612')
  })

  it('le collage +32 470 12 34 56 bascule sur la Belgique et donne +32470123456', () => {
    const r = saisir(ouvrir('FR'), '+32 470 12 34 56')
    expect(r.annonce).toBe('BE')
    expect(r.etat).toMatchObject({ code: 'BE', texte: '0470 12 34 56', inconnu: false })
    expect(evaluer(r.etat)).toEqual({ valeur: '+32470123456', canonique: '+32470123456', valide: true })
  })

  it('le collage +33 (0)6 12 34 56 78 sous la Belgique repasse en France', () => {
    const r = saisir(ouvrir('BE'), '+33 (0)6 12 34 56 78')
    expect(r.etat).toMatchObject({ code: 'FR', texte: '06 12 34 56 78' })
  })

  it('+262 639… tombe sur Mayotte, +594 sur la Guyane : même canonique que la saisie locale', () => {
    expect(saisir(ouvrir('FR'), '+262 639 12 34 56').etat).toMatchObject({ code: 'YT', texte: '0639 12 34 56' })
    expect(evaluer(saisir(ouvrir('FR'), '+594 694 12 34 56').etat).canonique).toBe('0694123456')
  })

  it('taper « +32 » bascule déjà et laisse le zéro d’affichage ; « +3 » ne fait rien', () => {
    expect(saisir(ouvrir('FR'), '+3').etat).toMatchObject({ code: 'FR', texte: '+3', inconnu: false })
    expect(saisir(ouvrir('FR'), '+32').etat).toMatchObject({ code: 'BE', texte: '0' })
    expect(saisir(ouvrir('FR'), '+352').etat).toMatchObject({ code: 'LU', texte: '' })
  })

  it('un indicatif inconnu ne touche à rien, rend le numéro invalide et affiche tout de suite l’erreur', () => {
    const r = saisir(ouvrir('FR'), '+44 7911 123456')
    expect(r.annonce).toBeNull()
    expect(r.etat).toMatchObject({ code: 'FR', inconnu: true })
    expect(evaluer(r.etat)).toMatchObject({ canonique: null, valide: false })
    expect(erreurChamp(r.etat, {}, t)).toEqual({ texte: 'Cet indicatif n’est pas pris en charge.', lien: null })
  })

  it('un indicatif connu mais non autorisé (territoire fermé à l’inscription) est traité comme inconnu', () => {
    const r = saisir(ouvrir('FR'), '+689 87 12 34 56', ['FR', 'BE'])
    expect(r.etat.inconnu).toBe(true)
    expect(r.etat.code).toBe('FR')
  })

  it('un numéro sans + ni 00 n’est jamais deviné', () => {
    const r = saisir(ouvrir('FR'), '33612345678')
    expect(r.etat.code).toBe('FR')
    expect(evaluer(r.etat).canonique).toBeNull()
  })

  it('plus de quinze chiffres : la frappe est ignorée', () => {
    const e = saisir(ouvrir('FR'), '0612345678').etat
    expect(saisir(e, '0612345678 1234567').etat).toBe(e)
  })

  it('DOM : l’indicatif et le préfixe doivent s’accorder', () => {
    const guadeloupe = saisir(ouvrir('GP'), '0694 12 34 56').etat
    expect(evaluer(guadeloupe).valide).toBe(false)
    expect(evaluer(choisirPays(guadeloupe, 'GF'))).toMatchObject({ canonique: '0694123456', valide: true })
    expect(evaluer(saisir(ouvrir('GP'), '690 12 34 56').etat).canonique).toBe('0690123456')
  })

  it('changer de pays regroupe un numéro complet et marque le champ comme modifié', () => {
    const e = choisirPays(saisir(ouvrir('FR'), '0470123456').etat, 'BE')
    expect(e).toMatchObject({ code: 'BE', texte: '0470 12 34 56', modifie: true })
  })

  it('à la sortie, un numéro valide est regroupé, un numéro incomplet reste tel quel', () => {
    expect(quitter(saisir(ouvrir('FR'), '0612345678').etat)).toMatchObject({ texte: '06 12 34 56 78', touche: true })
    expect(quitter(saisir(ouvrir('FR'), '06123').etat)).toMatchObject({ texte: '06123', touche: true })
  })

  it('exigerMobile : un fixe français est valide comme numéro mais pas comme mobile', () => {
    const fixe = saisir(ouvrir('FR'), '01 23 45 67 89').etat
    expect(evaluer(fixe, false).valide).toBe(true)
    expect(evaluer(fixe, true)).toMatchObject({ canonique: '0123456789', valide: false })
    expect(normaliserMobile('0123456789')).toBeNull()
    expect(evaluer(saisir(ouvrir('FR'), '06 12 34 56 78').etat, true).valide).toBe(true)
    expect(evaluer(saisir(ouvrir('PF'), '87 12 34 56').etat, true).valide).toBe(true)
    expect(evaluer(saisir(ouvrir('PF'), '40 12 34 56').etat, true).valide).toBe(false)
  })
})

describe('erreurChamp', () => {
  const frappe = (code: CodePaysChamp, texte: string, touche = false) => ({ ...saisir(ouvrir(code), texte).etat, touche })

  it('pas d’erreur dès le premier chiffre, ni sur une case vide, ni sur un numéro valide', () => {
    expect(erreurChamp(frappe('FR', '0'), {}, t)).toBeNull()
    expect(erreurChamp(frappe('FR', '06 1'), {}, t)).toBeNull()
    expect(erreurChamp(frappe('FR', ''), { exigerMobile: true }, t)).toBeNull()
    expect(erreurChamp(frappe('FR', '06 12 34 56 78', true), {}, t)).toBeNull()
  })

  it('au blur, ou dès que le nombre de chiffres de l’exemple est atteint et reste invalide', () => {
    expect(erreurChamp(frappe('FR', '06 12', true), {}, t)?.texte).toBe('Indiquez un numéro valide (ex. 06 12 34 56 78).')
    expect(erreurChamp(frappe('FR', '06 12 34 56 789'), {}, t)?.texte).toBe('Indiquez un numéro valide (ex. 06 12 34 56 78).')
  })

  it('le message ne parle plus de +33 et s’adapte au pays et au tutoiement de l’inscription', () => {
    const m = erreurChamp(frappe('BE', '0470 12', true), {}, t)!.texte
    expect(m).toBe('Indiquez un numéro valide (ex. 0470 12 34 56).')
    expect(m).not.toContain('+33')
    expect(erreurChamp(frappe('BE', '0470 12', true), { tutoyer: true }, t)!.texte).toBe('Indique un numéro valide (ex. 0470 12 34 56).')
  })

  it('mobile exigé : un fixe valide donne la phrase du code SMS', () => {
    expect(erreurChamp(frappe('FR', '01 23 45 67 89', true), { exigerMobile: true }, t)?.texte)
      .toBe('Il faut un numéro de mobile (ex. 06 12 34 56 78) : le code de confirmation arrive par SMS.')
  })

  it('un 06 français chez un laveur de Polynésie propose le lien vers la France, sans basculer', () => {
    const e = frappe('PF', '06 12 34 56 78')
    const r = erreurChamp(e, {}, t)!
    expect(r.lien).toEqual({ code: 'FR', texte: 'Numéro français ? Choisir l’indicatif France' })
    expect(r.texte).toBe('Indiquez un numéro valide (ex. 87 12 34 56).')
    expect(e.code).toBe('PF')
  })

  it('un 06 français chez un laveur belge est refusé, avec le lien vers la France ; les numéros belges passent', () => {
    const r = erreurChamp(frappe('BE', '06 12 34 56 78', true), {}, t)!
    expect(r.lien).toEqual({ code: 'FR', texte: 'Numéro français ? Choisir l’indicatif France' })
    expect(composer('BE', '07 12 34 56 78').canonique).toBeNull()
    expect(composer('BE', '0470 12 34 56').canonique).toBe('+32470123456')
    expect(composer('BE', '02 123 45 67').canonique).toBe('+3221234567')
    expect(composer('BE', '071 12 34 56').canonique).toBe('+3271123456')
  })

  it('un 06 français chez un laveur espagnol ou luxembourgeois est refusé, avec le lien vers la France', () => {
    for (const code of ['ES', 'LU'] as CodePaysChamp[]) {
      const r = erreurChamp(frappe(code, '06 12 34 56 78'), {}, t)!
      expect(r.lien, code).toEqual({ code: 'FR', texte: 'Numéro français ? Choisir l’indicatif France' })
      expect(evaluer(frappe(code, '06 12 34 56 78')).valide, code).toBe(false)
    }
  })

  it('un numéro français tapé sous un territoire du plan français propose le bon pays', () => {
    const r = erreurChamp(frappe('GP', '0694 12 34 56'), {}, t)!
    expect(r.texte).toBe('Ce numéro n’est pas un numéro de Guadeloupe.')
    expect(r.lien).toEqual({ code: 'GF', texte: 'Choisir Guyane (+594)' })
    expect(erreurChamp(frappe('GF', '06 12 34 56 78'), {}, t)!.lien).toEqual({ code: 'FR', texte: 'Choisir France (+33)' })
  })

  it('jamais de lien quand le numéro est valide dans le pays courant (un 079 suisse chez un laveur suisse)', () => {
    expect(erreurChamp(frappe('CH', '079 123 45 67', true), {}, t)).toBeNull()
  })

  it('jamais de lien sous la France, ni quand le numéro n’est pas un numéro français', () => {
    expect(erreurChamp(frappe('FR', '06 12 34 56 7', true), {}, t)!.lien).toBeNull()
    expect(erreurChamp(frappe('PF', '12 34', true), {}, t)!.lien).toBeNull()
  })

  it('une valeur enregistrée non touchée n’affiche jamais d’erreur, même avec beaucoup de chiffres', () => {
    expect(erreurChamp(etatInitial('0123 4567 8901 2345', 'FR'), {}, t)).toBeNull()
  })
})

describe('paysChamp', () => {
  it('retombe sur la France pour un code inconnu', () => {
    expect(paysChamp('XX' as CodePaysChamp).code).toBe('FR')
  })
})

describe('codeDepuisConnexion', () => {
  const ouverts = codesVerrouilles(['FR', 'BE', 'CH', 'LU', 'DE', 'ES'], [])
  it('reprend le pays de la connexion quand il est proposé', () => {
    for (const code of ['BE', 'CH', 'LU', 'DE', 'ES', 'GP', 'MQ', 'GF', 'RE', 'YT'] as const) expect(codeDepuisConnexion(code, ouverts)).toBe(code)
    expect(codeDepuisConnexion(' re ', ouverts)).toBe('RE')
  })
  it('reste sur la France pour un territoire fermé, un pays inconnu ou une connexion sans pays', () => {
    for (const pays of ['PF', 'NC', 'WF', 'PM', 'US', 'GB', 'XX', '', null, undefined]) expect(codeDepuisConnexion(pays, ouverts)).toBe('FR')
  })
  it('prend un territoire du Pacifique une fois ouvert', () => {
    expect(codeDepuisConnexion('PF', codesVerrouilles(['FR'], ['PF']))).toBe('PF')
    expect(codeDepuisConnexion('NC', codesVerrouilles(['FR'], ['PF']))).toBe('FR')
  })
})
