import { describe, expect, it } from 'vitest'
import {
  arretEnLigne, composerPapier, dureesProposees, lirePro, papierPourPro, partiesDuContrat, euros, tailleNom, contratFini, contratsOuverts, dateDuPassage, finDuContrat, lireModele, lireSaisie, manqueAuModele,
  modeleParDefaut, moisDeForfait, passages, prixAbonnement, prixDuPassage, signatureValide, traceSignature, TEXTE_RETRACTATION,
} from './contrats'

const SIGNATURE = 'M10 10L20 20L30 10L40 20L50 10L60 20'

describe('dates des passages', () => {
  it('garde le même samedi du mois', () => {
    expect([0, 1, 2, 3].map(n => dateDuPassage('2026-12-26', 'mois', n))).toEqual(['2026-12-26', '2027-01-23', '2027-02-27', '2027-03-27'])
  })
  it('un 5e samedi devient le dernier du mois', () => {
    expect(dateDuPassage('2027-01-30', 'mois', 1)).toBe('2027-02-27')
  })
  it('compte les semaines et les trimestres', () => {
    expect(dateDuPassage('2026-12-26', 'semaine', 2)).toBe('2027-01-09')
    expect(dateDuPassage('2026-12-26', 'quinzaine', 1)).toBe('2027-01-09')
    expect(dateDuPassage('2026-12-26', 'trimestre', 1)).toBe('2027-03-27')
  })
  it('garde la même heure locale après le passage à l’heure d’été', () => {
    const p = passages('2027-03-27T09:00:00.000Z', 'semaine', { max: 2 })
    expect(p.map(x => x.debut)).toEqual(['2027-03-27T09:00:00.000Z', '2027-04-03T08:00:00.000Z'])
  })
  it('ne rend que la période demandée', () => {
    expect(passages('2026-12-26T09:00:00.000Z', 'mois', { apres: '2026-12-26', jusqua: '2027-02-28' }).map(p => p.date)).toEqual(['2027-01-23', '2027-02-27'])
  })
})

describe('forfait', () => {
  it('un seul passage porte le forfait du mois', () => {
    expect(moisDeForfait('2027-01-23', '2027-02-20')).toBe(0)
    expect(moisDeForfait('2027-01-23', '2027-02-27')).toBe(1)
    const c = { prix: 150, forfait: true }
    expect(prixDuPassage(c, '2027-01-23', '2027-01-23', new Set())).toBe(150)
    expect(prixDuPassage(c, '2027-01-23', '2027-01-30', new Set([0]))).toBe(0)
    expect(prixDuPassage({ prix: 60, forfait: false }, '2027-01-23', '2027-01-30', new Set([0]))).toBe(60)
  })
})

describe('modèle', () => {
  it('garde l’ordre choisi, complète ce qui manque et ignore l’inconnu', () => {
    const m = lireModele('particulier', { articles: [{ id: 'arret', titre: '  Fin ', texte: 'Quand on veut', actif: true }, { id: 'pirate', texte: 'x' }, { id: 'prix', texte: 'gratuit', actif: false }] })
    expect(m.articles.slice(0, 2)).toEqual([{ id: 'arret', titre: 'Fin', texte: 'Quand on veut', actif: true }, { id: 'prix', titre: 'Prix', texte: '', actif: true }])
    expect(m.articles).toHaveLength(8)
  })
  it('borne les réductions', () => {
    const m = lireModele('particulier', { rythmes: { mois: { actif: true, remise: 900 }, semaine: { actif: true, remise: 'x' } } })
    expect(m.rythmes.mois.remise).toBe(50)
    expect(m.rythmes.semaine).toEqual({ actif: true, remise: 0 })
  })
  it('dit ce qui manque avant de servir', () => {
    const m = modeleParDefaut('particulier')
    expect(manqueAuModele('particulier', m)).toContain('signature')
    m.signature = SIGNATURE
    expect(manqueAuModele('particulier', m)).toBeNull()
    m.articles.find(a => a.id === 'libre')!.actif = true
    expect(manqueAuModele('particulier', m)).toContain('vide')
    const sans = { ...modeleParDefaut('particulier'), signature: SIGNATURE, rythmes: lireModele('particulier', { rythmes: { mois: {}, quinzaine: {} } }).rythmes }
    expect(manqueAuModele('particulier', sans)).toContain('rythme')
  })
})

describe('signature', () => {
  it('n’accepte qu’un vrai tracé', () => {
    expect(signatureValide(SIGNATURE)).toBe(SIGNATURE)
    for (const v of ['', null, 'M1 1L2 2', '<script>', `${SIGNATURE}"/><x`, 'M1 1' + 'L2 2'.repeat(4000)]) expect(signatureValide(v)).toBeNull()
  })
  it('fabrique un tracé que la vérification accepte', () => {
    const t = traceSignature([Array.from({ length: 8 }, (_, i) => ({ x: i * 10.4 - 5, y: 500 })), [{ x: 1, y: 1 }]])
    expect(signatureValide(t)).toBe(t)
  })
})

describe('feuille', () => {
  const d = { genre: 'particulier' as const, prestation: 'Lavage complet', adresse: '12 rue des Lilas', rythme: 'mois' as const, prix: 60, prixPlein: 65, forfait: false, premier: 'samedi 23 janvier 2027', fin: null }
  const vendeur = { nom: 'AutoNett', adresse: null, siret: null, telephone: null, logoUrl: null, couleur: null }
  it('écrit les vraies valeurs et le droit de rétractation du particulier', () => {
    const p = composerPapier(modeleParDefaut('particulier'), d, vendeur, { nom: 'Julie', entreprise: null, adresse: 'x' })
    expect(p.articles.find(a => a.titre === 'Prix')?.texte).toMatch(/60.€ par passage au lieu de 65/)
    expect(p.articles.at(-1)?.texte).toBe(TEXTE_RETRACTATION)
    expect(p.articles.some(a => a.titre === 'Retard de paiement')).toBe(false)
  })
  it('entreprise : forfait, durée, pas de rétractation', () => {
    const p = composerPapier(modeleParDefaut('entreprise'), { ...d, genre: 'entreprise', forfait: true, fin: '22 juillet 2027' }, vendeur, { nom: 'Garage', entreprise: 'Garage', adresse: 'x' })
    expect(p.articles.find(a => a.titre === 'Prix et facturation')?.texte).toContain('Forfait')
    expect(p.articles.find(a => a.titre === 'Rythme')?.texte).toContain('22 juillet 2027')
    expect(p.articles.some(a => a.texte === TEXTE_RETRACTATION)).toBe(false)
  })
})

describe('client professionnel', () => {
  const d = { genre: 'particulier' as const, prestation: 'Lavage complet', adresse: '12 rue des Lilas', rythme: 'mois' as const, prix: 60, forfait: false, premier: 'samedi 23 janvier 2027', fin: null }
  const vendeur = { nom: 'Éclat Mobile', adresse: '8 rue des Ateliers', siret: '73282932000074', telephone: null, logoUrl: null, couleur: null, nomLegal: 'Sam Petit EI', tva: 'TVA non applicable.', retard: 'Pénalités de retard.' }
  const infos = { entreprise: ' Garage du Parc ', siret: '732 829 320 00074', facturation: '', fonction: 'gérante' }
  it('facturation, retard et litiges remplacent la rétractation', () => {
    const p = composerPapier(modeleParDefaut('particulier'), d, vendeur, { nom: 'Julie', entreprise: 'Garage', adresse: 'x' })
    expect(p).toMatchObject({ pro: true, titre: 'Contrat d’entretien de véhicules' })
    expect(p.articles.find(a => a.titre === 'Prix et facturation')?.texte).toMatch(/TVA non applicable\. .*chaque passage/)
    expect(p.articles.map(a => a.titre)).toEqual(expect.arrayContaining(['Retard de paiement', 'Litiges', 'Signature']))
    expect(p.articles.some(a => a.texte === TEXTE_RETRACTATION)).toBe(false)
  })
  it('la partie « retard » du laveur est gardée et complétée, jamais doublée', () => {
    const m = modeleParDefaut('particulier')
    m.articles.find(a => a.id === 'retard')!.actif = true
    const r = composerPapier(m, d, vendeur, { nom: 'Julie', entreprise: 'Garage', adresse: 'x' }).articles.filter(a => a.titre === 'Retard de paiement')
    expect(r).toHaveLength(1)
    expect(r[0].texte).toMatch(/suspendre.*Pénalités de retard/)
  })
  it('passe la feuille au nom de l’entreprise et présente les deux parties', () => {
    expect(lirePro({ ...infos, entreprise: '' }).ok).toBe(false)
    // Clé fausse, puis un chiffre oublié.
    for (const siret of ['12345678901234', '1855465468416']) expect(lirePro({ ...infos, siret }).ok).toBe(false)
    const lu = lirePro(infos)
    if (!lu.ok) throw new Error(lu.erreur)
    const base = composerPapier(modeleParDefaut('particulier'), d, vendeur, { nom: 'Julie', entreprise: null, adresse: '12 rue des Lilas' })
    expect(papierPourPro(base, base.articles, lu.pro, 'Inès Roy').client.nom).toBe('Inès Roy')
    const [presta, client] = partiesDuContrat(papierPourPro(base, base.articles, lu.pro))
    expect(presta).toMatchObject({ nom: 'Sam Petit EI', lignes: ['Nom commercial : Éclat Mobile', '8 rue des Ateliers', 'SIRET 732 829 320 00074'] })
    expect(client).toEqual({ role: 'Le client', nom: 'Garage du Parc', lignes: ['12 rue des Lilas', 'SIRET 732 829 320 00074', 'Représenté par Julie, gérante'] })
  })
})

describe('nom du laveur en tête de feuille', () => {
  it('garde sa taille s’il est court, rétrécit s’il a un mot long, sans descendre sous le minimum', () => {
    expect(tailleNom('AutoNett', 195, 22)).toBe(22)
    const long = tailleNom('Prestige Nettoyageautomobile', 195, 22)
    expect(long).toBeLessThan(22)
    expect(long).toBeGreaterThan(9)
    expect(tailleNom('X'.repeat(80), 195, 22)).toBe(9)
    expect(tailleNom('', 195, 22)).toBe(22)
  })
})

describe('prix de l’abonnement', () => {
  it('s’écrit à la française', () => expect(euros(114.75)).toBe('114,75 €'))
  it('ne propose pas 3 mois pour un lavage tous les 3 mois', () => {
    expect(dureesProposees('mois')).toEqual([3, 6, 12, null])
    expect(dureesProposees('trimestre')).toEqual([6, 12, null])
  })
  it('repart du prix habituel et ne réduit pas le déplacement', () => {
    expect(prixAbonnement({ booked_price: 65, travel_fee: 10, promo_remise: 5 }, 10)).toEqual({ plein: 70, prix: 64, remise: 6 })
    expect(prixAbonnement({ booked_price: 65, travel_fee: null }, 0)).toEqual({ plein: 65, prix: 65, remise: 0 })
  })
})

describe('contrat d’entreprise', () => {
  const maintenant = new Date('2026-12-25T10:00:00Z')
  const ok = { entreprise: 'Garage du Parc', nom: '', email: 'A@b.fr', telephone: '', adresse: '1 rue X', lignes: [{ designation: 'Citadine', quantite: 4, prix: 35 }], rythme: 'semaine', forfait: null, dureeMinutes: 120, premierLe: '2027-01-04T08:00:00Z', mois: 6 }
  it('accepte une saisie complète', () => {
    const r = lireSaisie(ok, maintenant)
    expect(r.ok && r.saisie).toMatchObject({ nom: 'Garage du Parc', email: 'a@b.fr', mois: 6, forfait: null })
  })
  it.each([
    [{ entreprise: '' }, 'nom'], [{ email: 'pasbon' }, 'e-mail'], [{ email: '' }, 'e-mail ou un téléphone'], [{ adresse: '' }, 'adresse'],
    [{ lignes: [] }, 'ligne'], [{ lignes: [{ designation: '', quantite: 1, prix: 1 }] }, 'nom'], [{ lignes: [{ designation: 'a', quantite: 1.5, prix: 1 }] }, 'quantité'],
    [{ lignes: [{ designation: 'a', quantite: 1, prix: -1 }] }, 'prix'], [{ lignes: Array(13).fill(ok.lignes[0]) }, 'Trop'], [{ rythme: 'jour' }, 'rythme'],
    [{ forfait: 0 }, 'forfait'], [{ forfait: 100, rythme: 'trimestre' }, 'forfait'], [{ lignes: [{ designation: 'a', quantite: 1, prix: 0 }] }, 'total'],
    [{ dureeMinutes: 5 }, 'durée'], [{ premierLe: '2026-12-01T08:00:00Z' }, 'à venir'], [{ premierLe: '2029-12-01T08:00:00Z' }, 'loin'], [{ mois: 7 }, 'durée'], [{ siret: '123' }, 'numéro d’entreprise'],
  ])('refuse %j', (champs, mot) => {
    const r = lireSaisie({ ...ok, ...champs }, maintenant)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.erreur).toContain(mot)
  })
  it('déjà signé : coordonnées facultatives, fin à la date écrite', () => {
    const lire = (champs: object) => lireSaisie({ ...ok, email: '', ...champs }, maintenant, true)
    expect(lire({ finLe: '2027-05-31' })).toMatchObject({ ok: true, saisie: { mois: null, finLe: '2027-05-31' } })
    expect(lire({})).toMatchObject({ ok: true, saisie: { finLe: null } })
    expect(lire({ finLe: '2026-12-31' })).toMatchObject({ ok: false, erreur: 'La date de fin est avant le prochain passage.' })
    expect(lire({ finLe: 'demain' })).toMatchObject({ ok: false, erreur: 'La date de fin n’est pas valide.' })
    expect(lire({ premierLe: '2026-12-01T08:00:00Z' })).toMatchObject({ ok: false, erreur: 'Choisissez une date à venir pour le prochain passage.' })
  })
  it('s’arrête la veille de l’anniversaire', () => {
    expect(finDuContrat('2027-01-04', 6)).toBe('2027-07-03')
    expect(finDuContrat('2027-08-31', 6)).toBe('2028-02-28')
  })
  it('engagement et fin', () => {
    expect(arretEnLigne({ genre: 'entreprise', fin_le: '2027-07-03' })).toBe(false)
    expect(arretEnLigne({ genre: 'particulier', fin_le: null })).toBe(true)
    expect(contratFini({ statut: 'actif', fin_le: '2027-07-03' }, '2027-07-04')).toBe(true)
    expect(contratsOuverts('autonettoyage')).toBe(true)
    expect(contratsOuverts('autre')).toBe(true)
    expect(contratsOuverts('demo-eclat-mobile')).toBe(false)
    expect(contratsOuverts(null)).toBe(false)
  })
})
