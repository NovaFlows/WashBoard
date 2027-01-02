import { describe, expect, it, vi } from 'vitest'
import { fauxAdmin } from './fauxAdmin.test-aide'
import { appelerOutil, decrireOutils, type ContexteIA } from './outils'
import { OUTILS_GESTION } from './outilsGestion'

const U = (n: number) => `00000000-0000-4000-8000-00000000000${n}`
const MAINTENANT = Date.parse('2026-12-26T09:00:00Z') // samedi
const BUSINESS = { id: 'w1', slug: 'autonettoyage', name: 'Test', user_id: 'u1', plan: 'business', subscription_status: 'active' }
type Reponse = { ok: boolean; statut: number; donnees: Record<string, unknown> }
const oui = (donnees: Record<string, unknown> = {}): Reponse => ({ ok: true, statut: 200, donnees })

function monde({ washer = {}, tables = {}, repondre = () => oui(), pannes = [] }: { washer?: Record<string, unknown>; tables?: Record<string, Record<string, unknown>[]>; repondre?: (n: number) => Reponse; pannes?: string[] } = {}) {
  const appels: unknown[][] = []
  const ctx: ContexteIA = {
    admin: fauxAdmin(tables, pannes), washer: { ...BUSINESS, ...washer }, fuseau: 'Europe/Paris', peutModifier: true, maintenant: MAINTENANT,
    agir: f => f(async (...a) => { appels.push(a.filter(x => x !== undefined)); return repondre(appels.length) }),
  }
  const faire = async (nom: string, args: unknown = {}) => {
    const r = await appelerOutil(ctx, nom, args, vi.fn()), texte = r!.content[0].text
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return { refuse: !!r!.isError, texte, lu: (r!.isError ? null : JSON.parse(texte)) as any }
  }
  return { faire, appels }
}

const contrat = (id: string, plus = {}) => ({
  id, washer_id: 'w1', genre: 'entreprise', statut: 'actif', nom: 'Paul Martin', entreprise: 'Taxis du Port', email: 'paul@exemple.fr', telephone: '+33612345678', adresse: '1 quai Nord', prestation: '4 × Lavage',
  rythme: 'semaine', prix: '80', forfait: false, duree_minutes: 60, premier_le: '2026-12-01T09:00:00.000Z', fin_le: null, a_placer: ['2026-12-30'], created_at: '2026-11-01', importe: false, ...plus,
})

describe('contrats', () => {
  const tables = () => ({
    contrats: [contrat(U(1)), contrat(U(2), { genre: 'particulier', entreprise: null, statut: 'envoye', a_placer: [] }), contrat(U(9), { washer_id: 'w2', entreprise: 'Voisin' })],
    modeles_contrat: [{ washer_id: 'w1', genre: 'particulier', propose: false, contenu: { signature: 'M1 1L2 2', rythmes: { semaine: { actif: true, remise: 15 } } } }], bookings: [], availabilities: [], unavailabilities: [], washer_members: [],
  })
  const saisie = { entreprise: 'Taxis du Port', email: 'a@exemple.fr', adresse: '1 quai Nord, Nantes', lignes: [{ designation: 'Berline', quantite: 4, prix_euros: 20 }], rythme: 'semaine', duree_minutes: 120, date: '2027-01-04', heure: '09:00' }
  it('liste : l’entreprise ou le prénom, jamais les coordonnées, le lien de signature ni la signature', async () => {
    const { lu, texte } = await monde({ tables: tables() }).faire('voir_contrats')
    expect(lu.contrats.map((c: { client: string }) => c.client)).toEqual(['Taxis du Port', 'Paul'])
    expect(lu.contrats[0]).toMatchObject({ statut: 'en cours', prix_euros: 80, prix_par: 'passage', dates_a_placer: ['2026-12-30'] })
    for (const interdit of ['Martin', 'exemple.fr', '612345678', 'quai', 'http', 'Voisin', 'M1 1']) expect(texte).not.toContain(interdit)
  })
  it('crée et envoie ; l’heure est celle du laveur', async () => {
    const m = monde({ tables: tables(), repondre: () => oui({ id: 'k', lien: 'https://x/secret', envoye: true }) })
    const { lu, texte } = await m.faire('creer_contrat', { ...saisie, comment: 'envoyer', engagement_mois: 6 })
    expect(lu).toMatchObject({ fait: true, a_signer: true, client_prevenu: true })
    expect(texte).not.toContain('secret')
    expect(m.appels[0]).toEqual(['POST', '/api/contrats', expect.objectContaining({ existant: false, envoyer: true, premierLe: '2027-01-04T08:00:00.000Z', mois: 6, forfait: null, dureeMinutes: 120, lignes: [{ designation: 'Berline', quantite: 4, prix: 20 }] })])
  })
  it('e-mail non parti : le contrat existe, il ne faut pas le recréer', async () => {
    const { lu } = await monde({ repondre: () => oui({ id: 'k', envoye: false }) }).faire('creer_contrat', { ...saisie, comment: 'envoyer' })
    expect(lu.client_prevenu).toBe(false)
    expect(lu.a_faire).toContain('ne le recrée pas')
  })
  it('déjà signé : dans l’agenda tout de suite, et dit les dates sans place', async () => {
    const m = monde({ repondre: () => oui({ id: 'k', poses: 7, aPlacer: ['2027-02-01'] }) })
    expect((await m.faire('creer_contrat', { ...saisie, comment: 'deja_signe', fin: '2027-06-30' })).lu).toMatchObject({ lavages_ajoutes_a_l_agenda: 7, dates_a_placer: ['2027-02-01'], client_prevenu: false })
    expect(m.appels[0][2]).toMatchObject({ existant: true, envoyer: false, finLe: '2027-06-30', mois: null })
  })
  it('un prix manquant n’est jamais compté zéro', async () => {
    const m = monde(), lignes = [{ designation: 'Berline', quantite: 4, prix_euros: 20 }, { designation: 'Van', quantite: 1 }]
    expect((await m.faire('creer_contrat', { ...saisie, lignes, comment: 'preparer' })).texte).toContain('prix de chaque ligne')
    expect((await m.faire('creer_contrat', { ...saisie, comment: 'envoyer', fin: '2027-06-30' })).refuse).toBe(true)
    expect((await m.faire('creer_contrat', { ...saisie, comment: 'deja_signe', engagement_mois: 6 })).refuse).toBe(true)
    expect(m.appels).toEqual([])
  })
  it('place, ignore, arrête ; jamais le contrat d’un autre', async () => {
    const m = monde({ tables: { ...tables(), availabilities: [{ washer_id: 'w1', day_of_week: 4, start_time: '08:00:00', end_time: '18:00:00', centre_id: null }] } })
    expect((await m.faire('agir_sur_contrat', { id: U(1), action: 'placer_une_date', date_prevue: '2026-12-30', date: '2026-12-31', heure: '10:00' })).lu.lavage).toEqual({ date: '2026-12-31', heure: '10:00' })
    expect(m.appels[0]).toEqual(['POST', `/api/contrats/${U(1)}`, { action: 'placer', date: '2026-12-30', scheduled_at: '2026-12-31T09:00:00.000Z' }])
    expect((await m.faire('agir_sur_contrat', { id: U(1), action: 'placer_une_date', date_prevue: '2026-12-30', date: '2026-12-31', heure: '20:00' })).texte).toContain('horaires')
    expect((await m.faire('agir_sur_contrat', { id: U(1), action: 'ignorer_une_date', date_prevue: '2027-01-15' })).texte).toContain('2026-12-30')
    expect((await m.faire('agir_sur_contrat', { id: U(1), action: 'arreter' })).lu).toMatchObject({ arrete: true, client_prevenu: true })
    expect(m.appels).toHaveLength(2)
    expect((await m.faire('agir_sur_contrat', { id: U(9), action: 'arreter' })).texte).toContain('introuvable')
  })
  it('abonnement : seul le rythme nommé change, le reste et la signature restent', async () => {
    const m = monde({ tables: tables() })
    const { lu, texte } = await m.faire('regler_abonnement', { propose_aux_clients: true, rythmes: [{ rythme: 'mois', remise_pourcent: 8 }] })
    expect(lu.maintenant.propose_aux_clients).toBe(true)
    const corps = m.appels[0][2] as { genre: string; propose: boolean; modele: { signature: string; rythmes: Record<string, unknown> } }
    expect(corps).toMatchObject({ genre: 'particulier', propose: true, modele: { rythmes: { semaine: { actif: true, remise: 15 }, mois: { actif: true, remise: 8 } } } })
    expect(texte).not.toContain('M1 1')
  })
  it('hors de l’offre : refus, rien d’envoyé', async () => {
    const m = monde({ washer: { plan: 'starter' } })
    for (const [o, a] of [['voir_contrats', {}], ['creer_contrat', { ...saisie, comment: 'envoyer' }], ['regler_abonnement', { propose_aux_clients: true }]] as const) expect((await m.faire(o, a)).texte).toContain('offre')
    expect(m.appels).toEqual([])
  })
})

describe('dépenses mensuelles', () => {
  const tables = () => ({ washer_recurring_expenses: [{ id: U(1), washer_id: 'w1', label: 'Assurance', category: 'autre', amount: '45.50', day_of_month: 5, active: true }, { id: U(2), washer_id: 'w1', label: 'Box', category: 'abonnement', amount: 30, day_of_month: 1, active: false }, { id: U(9), washer_id: 'w2', label: 'Voisin', amount: 999, active: true }] as Record<string, unknown>[], washer_expenses: [] as Record<string, unknown>[] })
  it('total par mois sans celles en pause ni celles des autres', async () => {
    const { lu } = await monde({ tables: tables() }).faire('voir_depenses_mensuelles')
    expect(lu.total_par_mois_euros).toBe(45.5)
    expect(lu.depenses).toHaveLength(2)
  })
  it('ajoute, met en pause, supprime', async () => {
    const m = monde({ tables: tables(), repondre: () => oui({ recurring: { id: 'r' } }) })
    expect((await m.faire('enregistrer_depense_mensuelle', { libelle: 'Téléphone', montant_euros: 20, jour_du_mois: 3 })).lu.id).toBe('r')
    expect((await m.faire('enregistrer_depense_mensuelle', { id: U(1), en_cours: false })).lu.avant.montant_euros).toBe(45.5)
    await m.faire('supprimer_depense_mensuelle', { id: U(1) })
    expect(m.appels).toEqual([['POST', '/api/expenses/recurring', { label: 'Téléphone', category: 'autre', amount: 20, day_of_month: 3 }], ['PATCH', `/api/expenses/recurring/${U(1)}`, { active: false }], ['DELETE', `/api/expenses/recurring/${U(1)}`]])
    for (const a of [{ libelle: 'x' }, { id: U(1) }, { id: U(9), en_cours: false }, { libelle: 'x', montant_euros: 5, jour_du_mois: 31 }]) expect((await m.faire('enregistrer_depense_mensuelle', a)).refuse).toBe(true)
    expect(m.appels).toHaveLength(3)
  })
  it('comptées dans les dépenses de la période, sans doublon', async () => {
    const m = monde({ tables: tables() }), periode = { du: '2026-12-01', au: '2026-12-31' }
    for (let i = 0; i < 2; i++) expect((await m.faire('voir_depenses', periode)).lu).toMatchObject({ total_euros: 45.5, nombre: 1 })
    expect((await m.faire('voir_depenses', { du: '1900-01-01', au: '2100-01-01' })).lu.nombre).toBe(1)
  })
})

describe('promo par e-mail', () => {
  const client = (n: number, plus = {}) => ({ id: U(n), washer_id: 'w1', client_name: `Client${n} Nom${n}`, client_email: `c${n}@exemple.fr`, client_phone: '', scheduled_at: '2026-03-01T09:00:00Z', status: 'done', ...plus })
  const tables = () => ({ bookings: [client(1), client(2), client(3), client(9, { washer_id: 'w2' })], clients: [{ washer_id: 'w1', cle: 'c3@exemple.fr', ne_plus_contacter: true }], promos_desinscriptions: [{ email: 'c2@exemple.fr' }], promos_envoyees: [], codes_promo: [{ id: U(5), washer_id: 'w1', code: 'NOEL10' }] })
  const promo = { a: 'clients', audience: 'tous', objet: 'Offre', message: 'Bonjour {prenom}' }
  it('compte sans dire qui', async () => {
    const { lu, texte } = await monde({ tables: tables() }).faire('preparer_promo', { audience: 'tous' })
    expect(lu.clients).toBe(1)
    expect(texte).not.toMatch(/exemple|Client1|Nom1/)
  })
  it('ne part que si le nombre annoncé au laveur est le vrai', async () => {
    const m = monde({ tables: tables(), repondre: () => oui({ envoyes: 1, echecs: 0 }) })
    for (const n of [undefined, 3]) expect((await m.faire('envoyer_promo', { ...promo, nombre_de_clients: n })).texte).toContain('Rien n’est parti')
    expect(m.appels).toEqual([])
    expect((await m.faire('envoyer_promo', { ...promo, nombre_de_clients: 1, code_promo: 'noel10' })).lu).toEqual({ fait: true, envoyes: 1, non_partis: 0 })
    expect(m.appels).toEqual([['POST', '/api/promos', { action: 'envoyer', sujet: 'Offre', message: 'Bonjour {prenom}', codeId: U(5), audience: 'tous' }]])
  })
  it('l’essai ne va qu’au laveur, sans rendre son adresse', async () => {
    const m = monde({ tables: tables(), repondre: () => oui({ envoyeA: 'laveur@exemple.fr' }) })
    const { lu, texte } = await m.faire('envoyer_promo', { a: 'moi', objet: 'Offre', message: 'Bonjour' })
    expect(lu.clients_prevenus).toBe(0)
    expect(texte).not.toContain('laveur@')
    expect(m.appels[0][2]).toEqual({ action: 'test', sujet: 'Offre', message: 'Bonjour' })
  })
  it('coupure pendant l’envoi : ne jamais recommencer à l’aveugle', async () => {
    const m = monde({ tables: tables(), repondre: () => ({ ok: false, statut: 504, donnees: {} }) })
    expect((await m.faire('envoyer_promo', { ...promo, nombre_de_clients: 1 })).texte).toContain('Ne recommence pas')
  })
  it('refus : code inconnu, audience incomplète, liste des refus illisible, offre', async () => {
    const m = monde({ tables: tables() })
    expect((await m.faire('envoyer_promo', { ...promo, nombre_de_clients: 1, code_promo: 'FAUX' })).texte).toContain('n’existe pas')
    expect((await m.faire('preparer_promo', { audience: 'inactifs' })).texte).toContain('3, 6 ou 12')
    expect((await monde({ tables: tables(), pannes: ['promos_desinscriptions'] }).faire('envoyer_promo', { ...promo, nombre_de_clients: 1 })).refuse).toBe(true)
    const s = monde({ washer: { plan: 'starter' }, tables: tables() })
    for (const a of ['moi', 'clients']) expect((await s.faire('envoyer_promo', { ...promo, a, nombre_de_clients: 1 })).texte).toContain('offre')
    expect([...m.appels, ...s.appels]).toEqual([])
  })
})

describe('horaires d’un centre', () => {
  const centre_auto = { actif: true, lieux: 'les_deux', adresse: '5 avenue du Nord, Lyon', centres: [{ id: 'a', nom: 'Nord', adresse: '5 avenue du Nord, Lyon' }, { id: 'b', nom: 'Sud', adresse: '9 rue du Sud, Lyon' }] }
  const h = (id: number, day_of_week: number, plus = {}) => ({ id: U(id), washer_id: 'w1', day_of_week, start_time: '08:00:00', end_time: '18:00:00', centre_id: null, ...plus })
  const tables = () => ({ availabilities: [h(1, 1), h(2, 2), h(3, 1, { centre_id: 'b' }), h(4, 3, { centre_id: 'b' })] })
  it('première fois : part d’une copie des horaires généraux', async () => {
    const m = monde({ washer: { centre_auto }, tables: tables() })
    expect((await m.faire('definir_horaires', { centre: 'nord', jours: [{ jour: 'lundi', plages: [{ de: '09:00', a: '12:00' }] }] })).lu.avant).toContain('généraux')
    expect(m.appels.map(a => a[2])).toEqual([{ day_of_week: 1, start_time: '09:00', end_time: '12:00', centre_id: 'a' }, { day_of_week: 2, start_time: '08:00', end_time: '18:00', centre_id: 'a' }])
  })
  it('panne en pleine copie : tout est retiré, le centre suit encore les généraux', async () => {
    const m = monde({ washer: { centre_auto }, tables: tables(), repondre: n => (n === 2 ? { ok: false, statut: 500, donnees: {} } : oui({ data: { id: `h${n}` } })) })
    expect((await m.faire('definir_horaires', { centre: 'Nord', jours: [{ jour: 'lundi', plages: [{ de: '09:00', a: '12:00' }] }] })).refuse).toBe(true)
    expect(m.appels.at(-1)).toEqual(['DELETE', '/api/availabilities/h1'])
  })
  it('ensuite : ne touche que ce centre, et refuse de le vider', async () => {
    const m = monde({ washer: { centre_auto }, tables: tables() })
    await m.faire('definir_horaires', { centre: 'Sud', jours: [{ jour: 'lundi', plages: [] }] })
    expect(m.appels).toEqual([['DELETE', `/api/availabilities/${U(3)}`]])
    expect((await m.faire('definir_horaires', { centre: 'Sud', jours: [{ jour: 'lundi', plages: [] }, { jour: 'mercredi', plages: [] }] })).texte).toContain('ne serait pas fermé')
    expect((await m.faire('definir_horaires', { centre: 'Est', jours: [{ jour: 'lundi', plages: [] }] })).texte).toContain('Nord, Sud')
    await m.faire('definir_horaires', { centre: 'Sud', suivre_les_horaires_generaux: true })
    expect(m.appels.slice(1)).toEqual([['DELETE', `/api/availabilities/${U(3)}`], ['DELETE', `/api/availabilities/${U(4)}`]])
    expect((await m.faire('definir_horaires', { suivre_les_horaires_generaux: true })).refuse).toBe(true)
  })
})

describe('qui fait quel lavage', () => {
  const rdv = (id: number, membre: string | null, plus = {}) => ({ id: U(id), washer_id: 'w1', scheduled_at: '2026-12-28T09:00:00Z', ends_at: '2026-12-28T10:00:00Z', status: 'confirmed', client_name: 'Thomas Leroy', booked_price: 80, assigned_member_id: membre, services: { name: 'Complet', duration_minutes: 60 }, ...plus })
  const membre = (id: number, name: string, plus = {}) => ({ id: U(id), washer_id: 'w1', name, login: 'secret-login', active: true, ...plus })
  const tables = () => ({ bookings: [rdv(1, U(5)), rdv(2, U(6)), rdv(3, null), rdv(4, null, { washer_id: 'w2' })], washer_members: [membre(5, 'Karim Benali'), membre(6, 'Karim Dupuis'), membre(7, 'Ancien Parti', { active: false }), membre(8, 'Voisin', { washer_id: 'w2' })], unavailabilities: [] })
  it('l’équipe au prénom, et le laveur de chaque rendez-vous', async () => {
    const m = monde({ tables: tables() }), { lu, texte } = await m.faire('voir_equipe')
    expect(lu).toEqual({ laveurs: [{ id: U(5), prenom: 'Karim B.' }, { id: U(6), prenom: 'Karim D.' }], comptes_desactives: ['Ancien'] })
    expect(texte).not.toMatch(/Benali|secret-login|Voisin/)
    expect((await m.faire('voir_planning', { du: '2026-12-28', au: '2026-12-28' })).lu.rendez_vous.map((r: { laveur: string | null }) => r.laveur)).toEqual(['Karim B.', 'Karim D.', null])
  })
  it('confie, retire, échange', async () => {
    const m = monde({ tables: tables() })
    expect((await m.faire('attribuer_rendez_vous', { id: U(3), laveur_id: U(5) })).lu).toEqual({ fait: true, client: 'Thomas', laveur: 'Karim B.', avant: null })
    expect((await m.faire('attribuer_rendez_vous', { id: U(1), laveur_id: null })).lu.avant).toBe('Karim B.')
    expect((await m.faire('attribuer_rendez_vous', { id: U(1), laveur_id: U(5) })).lu.fait).toBe(false)
    expect((await m.faire('echanger_rendez_vous', { id: U(1), avec_id: U(2) })).lu.maintenant.map((x: { laveur: string }) => x.laveur)).toEqual(['Karim D.', 'Karim B.'])
    expect(m.appels).toEqual([['POST', `/api/bookings/${U(3)}/assignation`, { membreId: U(5) }], ['POST', `/api/bookings/${U(1)}/assignation`, { membreId: null }], ['POST', `/api/bookings/${U(1)}/intervertir`, { avecId: U(2) }]])
  })
  it('refuse un compte désactivé, un voisin, et hors de l’offre Business', async () => {
    const m = monde({ tables: tables() })
    for (const a of [{ id: U(3), laveur_id: U(7) }, { id: U(3), laveur_id: U(8) }, { id: U(4), laveur_id: U(5) }]) expect((await m.faire('attribuer_rendez_vous', a)).refuse).toBe(true)
    const p = monde({ washer: { plan: 'pro' }, tables: tables() })
    expect((await p.faire('attribuer_rendez_vous', { id: U(3), laveur_id: U(5) })).texte).toContain('Business')
    expect((await p.faire('voir_planning', { du: '2026-12-28', au: '2026-12-28' })).lu.rendez_vous[0]).not.toHaveProperty('laveur')
    expect([...m.appels, ...p.appels]).toEqual([])
  })
})

it('aucun de ces outils pour un assistant relié avant l’ouverture', () => {
  const noms = decrireOutils(true, undefined, 'un-laveur', false).map(o => o.name)
  for (const n of Object.keys(OUTILS_GESTION)) expect(noms).not.toContain(n)
})
