import { describe, expect, it, vi } from 'vitest'
import { ReglagesAcompteSchema } from '@/lib/acompteSchema'
import { ReglagesCentreAutoSchema } from '@/lib/centreAutoSchema'
import { CodePromoSaisieSchema } from '@/lib/codesPromoSchema'
import { ReglagesFideliteSchema } from '@/lib/fideliteSchema'
import { PromotionSaisieSchema } from '@/lib/promotionSchema'
import { fauxAdmin } from './fauxAdmin.test-aide'
import { OUTILS, appelerOutil, type ContexteIA } from './outils'
import { OUTILS_REGLAGES, apparenceVisible, champsDeLaPage, retourArriere } from './outilsReglages'

const U = (n: number) => `00000000-0000-4000-8000-00000000000${n}`
const PALETTE = { fond: '#08060c', carte: '#100c18', principale: '#a855f7', secondaire: '#ec4899', texte: '#f4f4f5' }
const PRO = { id: 'w1', slug: 'autonettoyage', name: 'Test', user_id: 'u1', plan: 'pro', subscription_status: 'active' }

function monde(washer: Record<string, unknown> = {}, reponse = { ok: true, statut: 200, donnees: { data: { id: 'neuf' } } as Record<string, unknown> }) {
  const appels: [string, string, Record<string, unknown>?][] = []
  const h = (id: number, day_of_week: number, a: string, b: string, plus = {}) => ({ id: U(id), washer_id: 'w1', day_of_week, start_time: `${a}:00`, end_time: `${b}:00`, centre_id: null, ...plus })
  const admin = fauxAdmin({
    services: [
      { id: U(1), washer_id: 'w1', category_id: U(2), name: 'Complet', price: 80, duration_minutes: 60, vehicle_types: ['t1', 't2'], vehicle_price_overrides: { t2: 95 }, addons: [{ id: 'o1', label: 'Cire', price: 10, category: 'Finitions' }] },
      { id: U(9), washer_id: 'w2', category_id: U(8), name: 'Voisin', price: 5, vehicle_types: ['x'] },
    ],
    service_categories: [{ id: U(2), washer_id: 'w1', name: 'Voiture', types: [{ id: 't1', name: 'Citadine' }, { id: 't2', name: 'SUV' }, { id: 't3', name: 'Moto' }] }, { id: U(3), washer_id: 'w1', name: 'Vide', types: [] }, { id: U(8), washer_id: 'w2', name: 'Voisin', types: [] }],
    availabilities: [h(4, 1, '08:00', '12:00'), h(5, 1, '14:00', '18:00'), h(6, 1, '09:00', '10:00', { centre_id: 'c1' }), h(7, 2, '08:00', '18:00')],
    promotions: [{ id: U(1), washer_id: 'w1', nom: 'Noël', type_remise: 'pourcentage', valeur: '20.00', debut: '2026-12-19T23:00:00+00:00', fin: '2026-12-31T23:00:00+00:00', service_ids: null, bandeau_actif: true, bandeau_texte: null, bandeau_couleur: null, bandeau_compteur: true }, { id: U(9), washer_id: 'w2', nom: 'Voisin' }],
    codes_promo: [{ id: U(1), washer_id: 'w1', code: 'NOEL10', type_remise: 'pourcentage', valeur: 10, fin: '2026-12-31T22:59:59+00:00', actif: true }, { id: U(9), washer_id: 'w2' }],
    washer_expenses: [{ id: U(1), washer_id: 'w1', date: '2026-12-02', category: 'carburant', label: 'Plein', amount: '60.50' }, { id: U(9), washer_id: 'w2', date: '2026-12-02', amount: 999 }],
  })
  const ctx: ContexteIA = { admin, washer: { ...PRO, ...washer }, fuseau: 'Europe/Paris', peutModifier: true, maintenant: Date.parse('2026-12-26T09:00:00Z'), agir: f => f(async (m, c, corps) => { appels.push([m, c, corps as Record<string, unknown>]); return reponse }) }
  const faire = async (nom: string, args: unknown = {}) => {
    const r = await appelerOutil(ctx, nom, args, vi.fn()), texte = r!.content[0].text
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return { refuse: !!r!.isError, texte, lu: (r!.isError ? null : JSON.parse(texte)) as any }
  }
  return { faire, appels }
}

describe('la page de réservation : ce que le client voit vraiment', () => {
  const autonett = { booking_page_mode: 'default', brand_color: '#0284c7', couleurs_site: PALETTE, couleurs_site_actives: true, background_theme: 'photo1', welcome_message: 'Salut' }
  it('le cas d’Alexandre : changer la couleur éteint « Reprendre les couleurs de mon site », qui la cachait', async () => {
    const m = monde(autonett)
    const { lu } = await m.faire('modifier_ma_page', { couleur: '#39FF14' })
    expect(m.appels).toEqual([['PATCH', '/api/washer', { brand_color: '#39FF14', couleurs_site_actives: false }]])
    expect(lu.avant.apparence.couleur_des_boutons).toBe('#a855f7')
    expect(lu.page_maintenant).toMatchObject({ couleur_des_boutons: '#39FF14', palette_du_site_active: false })
    expect(lu.change_aussi[0]).toContain('éteint')
  })
  it('« remets comme avant » rend exactement la page d’avant, interrupteur compris', async () => {
    const eteint = { ...autonett, couleurs_site_actives: false }, custom = { ...autonett, booking_page_mode: 'custom', background_theme: 'photo2' }
    const cas: [Record<string, unknown>, Record<string, unknown>][] = [
      [autonett, { couleur: '#39FF14' }], [{ ...autonett, brand_color: null }, { couleur: '#39FF14' }], [autonett, { palette: { fond: '#ffffff' } }], [eteint, { palette: { fond: '#ffffff' } }],
      [autonett, { message_accueil: 'Bonjour', type_de_page: 'personnalisee' }], [custom, { fond: 'aucun' }], [{ ...custom, background_theme: null }, { fond: 'photo1' }], [custom, { palette: { fond: '#ffffff' }, type_de_page: 'standard' }],
      [autonett, { type_de_page: 'personnalisee', fond: 'photo2' }],
    ]
    for (const [w, a] of cas) {
      const avant = { ...PRO, ...w }, m = monde(w)
      const { lu } = await m.faire('modifier_ma_page', a)
      const change = { ...avant, ...m.appels[0][2] }
      const n = monde(change)
      expect((await n.faire('modifier_ma_page', lu.pour_revenir_en_arriere)).refuse).toBe(false)
      expect({ ...change, ...n.appels[0][2] }).toEqual(avant)
    }
  })
  it('remettre la couleur exacte du site rallume toute la palette, sauf demande contraire', () => {
    const eteint = { ...PRO, ...autonett, couleurs_site_actives: false }
    expect(champsDeLaPage(eteint, { couleur: '#A855F7' }).champs).toEqual({ brand_color: '#A855F7', couleurs_site_actives: true })
    expect(champsDeLaPage(eteint, { couleur: '#a855f7', palette_du_site_active: false }).champs.couleurs_site_actives).toBe(false)
    for (const w of [{ ...eteint, plan: 'starter' }, { ...eteint, booking_page_mode: 'custom' }]) expect(champsDeLaPage(w, { couleur: '#a855f7' }).champs).toEqual({ brand_color: '#a855f7' })
    expect(champsDeLaPage(eteint, { couleur: '#166534' }).champs).toEqual({ brand_color: '#166534' })
  })
  it('dit quand une photo de fond ne pourra pas être remise', async () => {
    const { lu } = await monde({ ...autonett, booking_page_mode: 'custom', background_theme: 'https://x/y.jpg' }).faire('modifier_ma_page', { fond: 'photo2' })
    expect(lu.attention[0]).toContain('photo de fond')
    expect(retourArriere(PRO, { welcome_message: 'x', besoin_eau: true, couleurs_site: PALETTE }).demande).toEqual({ message_accueil: '', eau_necessaire: false, palette_du_site_active: false })
  })
  it('voir_mon_compte dit ce qui est réglé mais invisible', async () => {
    const { lu } = await monde(autonett).faire('voir_mon_compte')
    expect(lu.apparence_de_la_page).toMatchObject({ type_de_page: 'standard', fond_visible: '#08060c', palette_du_site_active: true })
    expect(lu.apparence_de_la_page.regle_mais_invisible).toHaveLength(3)
  })
  it('la palette change toute la page, garde le reste et s’allume', () => {
    const { champs } = champsDeLaPage({ ...PRO, ...autonett, couleurs_site_actives: false }, { palette: { fond: '#052e16', principale: '#16a34a' } })
    expect(champs).toEqual({ couleurs_site: { ...PALETTE, fond: '#052e16', principale: '#16a34a' }, couleurs_site_actives: true })
    expect(apparenceVisible({ ...PRO, ...autonett, ...champs })).toMatchObject({ fond_visible: '#052e16', couleur_des_boutons: '#16a34a' })
  })
  it('ne change rien d’autre quand rien ne cache la couleur, ou quand le laveur décide lui-même', () => {
    expect(champsDeLaPage({ ...PRO, brand_color: null }, { couleur: '#111111' })).toEqual({ champs: { brand_color: '#111111' }, aussi: [] })
    expect(champsDeLaPage({ ...PRO, ...autonett }, { couleur: '#111111', palette_du_site_active: true }).champs).toEqual({ brand_color: '#111111', couleurs_site_actives: true })
    expect(champsDeLaPage({ ...PRO, ...autonett, plan: 'starter' }, { couleur: '#111111' }).aussi).toEqual([])
  })
  it('refuse un changement qui ne se verrait pas, et accepte de changer de page en même temps', () => {
    const custom = { ...PRO, ...autonett, booking_page_mode: 'custom' }
    expect(() => champsDeLaPage(custom, { palette: { fond: '#000000' } })).toThrow('page standard')
    expect(champsDeLaPage(custom, { palette: { fond: '#000000' }, type_de_page: 'standard' }).champs).toMatchObject({ booking_page_mode: 'default', couleurs_site_actives: true })
    expect(() => champsDeLaPage({ ...PRO, ...autonett }, { fond: 'photo2' })).toThrow('page personnalisée')
    expect(champsDeLaPage(custom, { fond: 'photo2' }).champs).toEqual({ background_theme: 'photo2' })
    expect(champsDeLaPage(custom, { fond: 'aucun' }).champs).toEqual({ background_theme: null })
  })
})

describe('prestations et catégories', () => {
  it('crée une prestation avec ses types, ses prix et ses options', async () => {
    const m = monde()
    expect((await m.faire('creer_prestation', { nom: 'Express', prix_euros: 30, duree_minutes: 30 })).texte).toContain('Précise la catégorie')
    const r = await m.faire('creer_prestation', { nom: 'Express', prix_euros: 30, duree_minutes: 30, categorie_id: U(2), types_de_vehicule: [{ nom: 'citadine' }, { nom: 'suv', prix_euros: 40 }], options: [{ nom: 'Jantes', prix_euros: 5 }] })
    expect(r.lu).toEqual({ fait: true, id: 'neuf' })
    expect(m.appels[0][2]).toMatchObject({ name: 'Express', price: 30, category_id: U(2), vehicle_types: ['t1', 't2'], vehicle_price_overrides: { t2: 40 }, addons: [{ label: 'Jantes', price: 5, category: 'Options' }] })
    expect((await m.faire('creer_prestation', { nom: 'X2', prix_euros: 1, duree_minutes: 30, categorie_id: U(2), types_de_vehicule: [{ nom: 'Tank' }] })).texte).toContain('Citadine, SUV, Moto')
    expect((await m.faire('creer_prestation', { nom: 'X2', prix_euros: 1, duree_minutes: 30, categorie_id: U(3) })).texte).toContain('aucun type')
    expect((await m.faire('creer_prestation', { nom: 'X2', prix_euros: 1, duree_minutes: 30, categorie_id: U(8) })).texte).toContain('introuvable')
  })
  it('modifie sans toucher au reste, et signale les prix propres restés tels quels', async () => {
    const m = monde()
    const { lu } = await m.faire('modifier_prestation', { id: U(1), prix_euros: 90, options: [{ nom: 'cire', prix_euros: 12 }], lieu: 'les_deux', heures_de_debut: [] })
    expect(m.appels[0]).toEqual(['PATCH', `/api/services/${U(1)}`, { price: 90, addons: [{ id: 'o1', label: 'cire', price: 12, category: 'Finitions' }], lieu_restreint: null, heures_debut: null }])
    expect(lu.prix_propres).toEqual([{ type: 'SUV', prix_euros: 95 }])
    expect((await m.faire('modifier_prestation', { id: U(1), prix_euros: 0 })).texte).toContain('sur devis')
  })
  it('protège les catégories utilisées et ce qui est à un autre', async () => {
    const m = monde()
    expect((await m.faire('enregistrer_categorie', { id: U(2), types: ['Citadine'] })).texte).toContain('Complet')
    expect((await m.faire('supprimer_categorie', { id: U(2) })).refuse).toBe(true)
    for (const [o, id] of [['supprimer_prestation', 9], ['supprimer_categorie', 8], ['enregistrer_categorie', 8], ['supprimer_promotion', 9], ['enregistrer_promotion', 9], ['supprimer_depense', 9]] as const) expect((await m.faire(o, { id: U(id), nom: 'z' })).texte).toContain('introuvable')
    expect((await m.faire('activer_code_promo', { id: U(9), actif: false })).texte).toContain('introuvable')
    expect(m.appels).toEqual([])
    await m.faire('enregistrer_categorie', { id: U(2), types: ['Citadine', 'SUV', 'Camion'] })
    expect(m.appels[0][2]).toEqual({ types: [{ id: 't1', name: 'Citadine' }, { id: 't2', name: 'SUV' }, { name: 'Camion' }] })
    await m.faire('supprimer_categorie', { id: U(3) })
    await m.faire('supprimer_prestation', { id: U(1) })
    expect(m.appels.slice(1).map(a => a.slice(0, 2))).toEqual([['DELETE', `/api/categories/${U(3)}`], ['DELETE', `/api/services/${U(1)}`]])
  })
})

describe('horaires', () => {
  it('ajoute avant de retirer, garde l’identique et les horaires d’un centre', async () => {
    const m = monde()
    const { lu } = await m.faire('definir_horaires', { jours: [{ jour: 'lundi', plages: [{ de: '08:00', a: '12:00' }, { de: '13:00', a: '19:00' }] }, { jour: 'mardi', plages: [] }] })
    expect(m.appels).toEqual([['POST', '/api/availabilities', { day_of_week: 1, start_time: '13:00', end_time: '19:00' }], ['DELETE', `/api/availabilities/${U(5)}`, undefined], ['DELETE', `/api/availabilities/${U(7)}`, undefined]])
    expect(lu.avant[1]).toEqual({ jour: 'mardi', plages: [{ de: '08:00', a: '18:00' }] })
  })
  it('refuse des horaires impossibles sans rien toucher', async () => {
    const m = monde()
    for (const plages of [[{ de: '08:10', a: '12:00' }], [{ de: '12:00', a: '08:00' }], [{ de: '08:00', a: '12:00' }, { de: '11:00', a: '14:00' }]]) expect((await m.faire('definir_horaires', { jours: [{ jour: 'lundi', plages }] })).refuse).toBe(true)
    expect((await m.faire('definir_horaires', { jours: [{ jour: 'lundi', plages: [] }, { jour: 'lundi', plages: [] }] })).refuse).toBe(true)
    expect(m.appels).toEqual([])
  })
})

describe('réglages', () => {
  const ACOMPTE = { actif: true, type: 'pourcentage', valeur: 30, liens: { paypal: 'https://paypal.me/secret' }, virement: { titulaire: 'Moi', iban: 'FR7630006000011234567890189' }, delai_heures: 24, remboursable: false, remboursement_heures: null }
  it('ne montre jamais où arrive l’argent', async () => {
    const { lu, texte } = await monde({ acompte: ACOMPTE }).faire('voir_mes_reglages')
    expect(lu.acompte.moyens_de_paiement).toEqual(['PayPal', 'Virement'])
    for (const s of ['paypal.me', 'FR76']) expect(texte).not.toContain(s)
  })
  it('une prestation offerte ne ressemble pas à un réglage à 0', async () => {
    const lire = async (fidelite: object) => (await monde({ fidelite }).faire('voir_mes_reglages')).lu.fidelite
    expect(await lire({ actif: true, tampons: 10, recompense: 'offerte', valeur: 0 })).toEqual({ actif: true, tampons: 10, recompense: 'prestation offerte' })
    expect((await lire({ recompense: 'pourcentage', valeur: 20 })).recompense).toBe('remise de 20 %')
    expect((await lire({ recompense: 'montant', valeur: 15 })).recompense).toBe('remise de 15 €')
  })
  it('change l’acompte sans perdre les moyens de paiement, et refuse sans moyen', async () => {
    const m = monde({ acompte: ACOMPTE })
    await m.faire('regler_acompte', { valeur: 50 })
    expect(m.appels[0]).toEqual(['PUT', '/api/washer/acompte', { ...ACOMPTE, valeur: 50 }])
    expect(ReglagesAcompteSchema.safeParse(m.appels[0][2]).success).toBe(true)
    expect((await monde().faire('regler_acompte', { actif: true })).texte).toContain('moyen de paiement')
  })
  it('fidélité et centre auto : corps acceptés par les vraies routes, identifiants gardés', async () => {
    const m = monde({ centre_auto: { actif: true, lieux: 'les_deux', adresse: '1 rue des Lilas', centres: [{ id: 'c1', nom: 'Un', adresse: '1 rue des Lilas' }] } })
    await m.faire('regler_fidelite', { actif: true, tampons: 8 })
    expect(ReglagesFideliteSchema.safeParse(m.appels[0][2]).success).toBe(true)
    await m.faire('regler_centre_auto', { centres: [{ nom: 'Un', adresse: '2 rue neuve' }, { nom: 'Deux', adresse: '3 rue neuve' }] })
    expect(ReglagesCentreAutoSchema.safeParse(m.appels[1][2]).success).toBe(true)
    expect(m.appels[1][2]!.centres).toEqual([{ id: 'c1', nom: 'Un', adresse: '2 rue neuve' }, { nom: 'Deux', adresse: '3 rue neuve' }])
    for (const o of ['regler_acompte', 'regler_fidelite', 'regler_centre_auto', 'modifier_mes_reglages', 'modifier_ma_page']) expect((await m.faire(o)).texte).toContain('Aucun changement')
  })
  it('traduit les réglages, et complète la zone avec l’existant', async () => {
    const m = monde({ zone_config: { enabled: true, type: 'road', center_address: 'Lyon', radius_km: 20 }, name: 'Test' })
    await m.faire('modifier_mes_reglages', { relances: { actif: true }, creneaux_intelligents: { type_remise: 'pourcentage', valeur: 5 }, frais_de_deplacement: { depart: 'rendez_vous_precedent', unite: 'km', paliers: [{ jusqua: 10, euros: 5 }] }, zone: { active: true, rayon_km: 35 } })
    expect(m.appels[0][2]).toEqual({ followup_enabled: true, smart_slot_discount_type: 'percent', smart_slot_discount_value: 5, travel_fee_mode: 'previous', travel_fee_tiers: [{ max_km: 10, fee: 5 }], zone_config: { enabled: true, type: 'road', center_address: 'Lyon', radius_km: 35 } })
    expect((await m.faire('modifier_mes_reglages', { frais_de_deplacement: { paliers: [{ jusqua: 10, euros: 5 }] } })).texte).toContain('km ou en minutes')
    expect((await monde().faire('modifier_mes_reglages', { zone: { active: true } })).refuse).toBe(true)
  })
})

describe('promotions et dépenses', () => {
  it('lit les dates telles que le laveur les a choisies', async () => {
    const { lu } = await monde().faire('voir_promotions')
    expect(lu.promotions).toHaveLength(1)
    expect(lu.promotions[0]).toMatchObject({ du: '2026-12-20', au: '2026-12-31', en_cours: true })
    expect(lu.codes_promo[0]).toMatchObject({ code: 'NOEL10', jusqu_au: '2026-12-31' })
  })
  it('crée et prolonge, avec des corps acceptés par les vraies routes', async () => {
    const m = monde()
    await m.faire('enregistrer_promotion', { nom: 'Rentrée', type_remise: 'pourcentage', valeur: 15, du: '2027-01-02', au: '2027-01-10' })
    await m.faire('enregistrer_promotion', { id: U(1), au: '2027-01-05' })
    for (const a of m.appels) expect(PromotionSaisieSchema.safeParse(a[2]).success).toBe(true)
    expect(m.appels[0][2]).toMatchObject({ debut: '2027-01-01T23:00:00.000Z', fin: '2027-01-10T23:00:00.000Z' })
    expect(m.appels[1][2]).toMatchObject({ nom: 'Noël', valeur: 20, fin: '2027-01-05T23:00:00.000Z' })
    await m.faire('creer_code_promo', { code: 'HIVER', type_remise: 'montant', valeur: 5, jusqu_au: '2027-02-01', prestation_ids: [U(1)] })
    expect(CodePromoSaisieSchema.safeParse(m.appels[2][2]).success).toBe(true)
    expect((await m.faire('creer_code_promo', { code: 'HIVER', type_remise: 'montant', valeur: 5, jusqu_au: '2027-02-01', prestation_ids: [U(9)] })).refuse).toBe(true)
    expect((await m.faire('enregistrer_promotion', { nom: 'X' })).refuse).toBe(true)
    await m.faire('activer_code_promo', { id: U(1), actif: false })
    await m.faire('supprimer_promotion', { id: U(1) })
    expect(m.appels.slice(3).map(a => a[0])).toEqual(['PATCH', 'DELETE'])
  })
  it('les dépenses de CE laveur, avec une offre qui les comprend', async () => {
    const m = monde()
    expect((await m.faire('voir_depenses', { du: '2026-12-01', au: '2026-12-31' })).lu).toMatchObject({ total_euros: 60.5, nombre: 1 })
    await m.faire('ajouter_depense', { date: '2026-12-26', categorie: 'produits', libelle: 'Shampoing', montant_euros: 12 })
    expect((await m.faire('supprimer_depense', { id: U(1) })).lu.supprimee).toEqual({ libelle: 'Plein', montant_euros: 60.5 })
    expect(m.appels.map(a => a[1])).toEqual(['/api/expenses', `/api/expenses/${U(1)}`])
    expect((await monde({ plan: 'decouverte' }).faire('voir_depenses', { du: '2026-12-01', au: '2026-12-31' })).texte).toContain('offre')
  })
})

describe('cas particuliers', () => {
  it('page personnalisée : fond choisi, photo, ou rien ; palette rangée mais invisible', () => {
    const w = { ...PRO, booking_page_mode: 'custom', couleurs_site: PALETTE, couleurs_site_actives: true }
    expect(apparenceVisible({ ...w, background_theme: 'theme2' })).toMatchObject({ type_de_page: 'personnalisee', fond_visible: 'Onyx', regle_mais_invisible: ['palette : visible seulement avec type_de_page = standard'] })
    expect(apparenceVisible({ ...w, background_theme: 'https://x/y.jpg' }).fond_visible).toBe('photo du laveur')
    expect(apparenceVisible(w).fond_visible).toBe('fond WashBoard')
    expect(apparenceVisible({ ...PRO, plan: 'decouverte', brand_color: '#111111' }).couleur_des_boutons).toBe('#2563eb')
    expect(champsDeLaPage(w, { type_de_page: 'personnalisee', message_accueil: 'Bonjour' }).champs).toEqual({ booking_page_mode: 'custom', welcome_message: 'Bonjour' })
    expect(champsDeLaPage({ ...w, couleurs_site_actives: false }, { palette: { fond: '#000000' }, palette_du_site_active: false }).champs).toEqual({ couleurs_site: { ...PALETTE, fond: '#000000' }, couleurs_site_actives: false })
  })
  it('zone : éteinte, par départements, à vol d’oiseau', async () => {
    const m = monde({ base_address: 'Lyon' })
    await m.faire('modifier_mes_reglages', { zone: { active: false } })
    await m.faire('modifier_mes_reglages', { zone: { active: true, type: 'departements', departements: ['69', '2A'] } })
    await m.faire('modifier_mes_reglages', { zone: { active: true, type: 'vol_d_oiseau', rayon_km: 12 } })
    expect(m.appels.map(a => a[2]!.zone_config)).toEqual([{ enabled: false }, { enabled: true, type: 'departments', departments: ['69', '2A'] }, { enabled: true, type: 'crow', center_address: 'Lyon', radius_km: 12 }])
    expect((await m.faire('modifier_mes_reglages', { zone: { active: true, type: 'departements' } })).texte).toContain('département')
  })
  it('déplacement en minutes, remise en euros, remise trop forte', async () => {
    const m = monde()
    await m.faire('modifier_mes_reglages', { frais_de_deplacement: { depart: 'adresse_de_depart', unite: 'minutes', paliers: [{ jusqua: 20, euros: 8 }] }, creneaux_intelligents: { type_remise: 'montant', valeur: 5 } })
    expect(m.appels[0][2]).toEqual({ travel_fee_mode: 'base', travel_fee_tiers: [{ max_minutes: 20, fee: 8 }], smart_slot_discount_type: 'fixed', smart_slot_discount_value: 5 })
    expect((await m.faire('modifier_mes_reglages', { creneaux_intelligents: { type_remise: 'pourcentage', valeur: 150 } })).texte).toContain('100 %')
  })
  it('compte presque vide : tout se lit sans planter', async () => {
    const { lu } = await monde().faire('voir_mes_reglages')
    expect(lu).toMatchObject({ acompte: null, fidelite: null, centre_auto: null, zone: { enabled: false }, frais_de_deplacement: { depart: 'adresse_de_depart', paliers: [] } })
    const plein = await monde({ smart_slot_discount_type: 'percent', travel_fee_mode: 'previous', centre_auto: { actif: true, lieux: 'centre', centres: [{ id: 'c1', nom: 'Un', adresse: '1 rue A' }] }, acompte: { actif: true, wero: { telephone: '0600000000' }, lien: 'https://x.fr' } }).faire('voir_mes_reglages')
    expect(plein.lu).toMatchObject({ creneaux_intelligents: { type_remise: 'pourcentage' }, frais_de_deplacement: { depart: 'rendez_vous_precedent' }, centre_auto: { centres: [{ nom: 'Un', adresse: '1 rue A' }] }, acompte: { moyens_de_paiement: ['Wero', 'Autre'] } })
    expect(plein.texte).not.toContain('0600000000')
  })
  it('premiers réglages, sans rien d’enregistré avant', async () => {
    const m = monde()
    expect((await m.faire('regler_acompte', { actif: false })).lu).toEqual({ fait: true, avant: null })
    expect((await m.faire('regler_centre_auto', { actif: true, centres: [{ nom: 'Un', adresse: '1 rue neuve' }] })).lu.avant).toBe(null)
    expect((await m.faire('enregistrer_categorie', { nom: 'Bateau', types: ['Voilier'] })).lu.id).toBe('neuf')
    expect((await m.faire('enregistrer_categorie', { types: ['Voilier'] })).texte).toContain('nom')
    expect((await m.faire('enregistrer_categorie', { id: U(2) })).texte).toContain('Aucun changement')
    expect((await m.faire('modifier_prestation', { id: U(1) })).texte).toContain('Aucun changement')
    expect((await m.faire('modifier_prestation', { id: U(9), nom: 'Volé' })).texte).toContain('introuvable')
    await m.faire('modifier_prestation', { id: U(1), lieu: 'centre', heures_de_debut: ['09:00'], en_ligne: true, types_de_vehicule: [{ nom: 'Moto', prix_euros: 80 }] })
    expect(m.appels.at(-1)![2]).toEqual({ category_id: U(2), vehicle_types: ['t3'], vehicle_price_overrides: {}, lieu_restreint: 'centre', heures_debut: ['09:00'], en_veille: false })
  })
  it('un refus au milieu des horaires remonte tel quel', async () => {
    const m = monde({}, { ok: false, statut: 400, donnees: { error: 'Jour invalide' } })
    expect((await m.faire('definir_horaires', { jours: [{ jour: 'mardi', plages: [{ de: '09:00', a: '10:00' }] }] })).texte).toBe('Jour invalide')
    expect(m.appels).toHaveLength(1)
  })
})

it('aucun outil de réglage n’est masqué ni dupliqué', () => {
  for (const nom of Object.keys(OUTILS_REGLAGES)) expect(OUTILS[nom]).toBe(OUTILS_REGLAGES[nom])
})
