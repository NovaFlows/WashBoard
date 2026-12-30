import { z } from 'zod'
import { APPLIS_PAIEMENT, type LiensPaiement } from '@/lib/acompte'
import { horaireAligne } from '@/lib/bookingWindow'
import { bookingPageMode } from '@/lib/bookingPageMode'
import { ajouterJours } from '@/lib/chiffresPeriode'
import { COULEURS_SITE_PAR_DEFAUT } from '@/lib/couleursSite'
import { couleursSiteAppliquees, lireCouleursSite } from '@/lib/couleursSiteSchema'
import { instantSaisi, saisieDe } from '@/lib/dateUtils'
import { CATEGORIES_DEPENSE } from '@/lib/depenses'
import { centresDeReglages } from '@/lib/centreAuto'
import { ReglagesCentreAutoSchema } from '@/lib/centreAutoSchema'
import { plagesGenerales, plagesPropres } from '@/lib/horairesCentre'
import { materializeRecurring } from '@/lib/materializeRecurring'
import { couleursSiteOuvertes, hasFeature, SITE_URL_FALLBACK } from '@/lib/plan'
import { lireDureesParType } from '@/lib/prestation'
import { toutesLesLignes } from '@/lib/supabase/toutesLesLignes'
import { BG_THEME_PRESETS } from '@/lib/themes'
import { VEHICLE_LABELS } from '@/lib/vehicle-labels'
import { Refus, envoyer, heure, heureCourte, identifiant, jour, ligneDe, lireCategories, lirePrestations, sansAccents, verifierCompta, verifierReponse, type ContexteIA, type Outil, type Rdv } from './socle'
import { lienReservationPublic } from '@/lib/slug'
import { terrainOuvert } from './services'

// Tous les réglages du laveur, ouverts à son assistant (Alexandre, 2026-12-26 : « il peut vraiment modifier l'entièreté de ce qu'il veut »).
//
// Le piège qui a motivé ce fichier : changer la couleur de la marque ne se voyait pas, parce que « Reprendre les couleurs de mon site » passait
// devant, et l'assistant ne pouvait ni le savoir ni l'éteindre. Chaque outil rend donc ce que le CLIENT voit vraiment, pas ce qui est enregistré.
//
// Restent dans l'application : le compte qui REÇOIT les acomptes (IBAN, PayPal, Wero) et l'adresse de la page. Une erreur y coûte de l'argent, ou casse
// tous les liens déjà donnés aux clients.

const couleur = z.string().regex(/^#[0-9a-fA-F]{6}$/).describe('Couleur #RRVVBB')
const euros = z.number().min(0).max(10_000)
const objet = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : null)
/** Retire les champs non demandés : une valeur absente ne doit jamais écraser un réglage. */
const demandes = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined))

// ─── La page de réservation ─────────────────────────────────────────────────

export const REGLAGES_PAGE = {
  message_accueil: 'welcome_message', reservation_jour_meme: 'reservation_jour_meme', silhouette_vehicule: 'silhouettes_vehicules',
  silhouette_en_couleur: 'silhouettes_couleur', plusieurs_prestations: 'plusieurs_prestations', recherche_voiture: 'recherche_voiture', demander_type_vehicule: 'demander_type_vehicule',
  prise_electrique_necessaire: 'besoin_prise', eau_necessaire: 'besoin_eau', demandes_de_devis: 'demandes_devis',
} as const

/** Ce que le client voit vraiment, et ce qui est réglé mais sans effet. Mêmes règles que `book/[slug]/page.tsx`. */
export function apparenceVisible(w: Record<string, unknown>) {
  const mode = bookingPageMode(w.booking_page_mode)
  const palette = couleursSiteAppliquees(w, couleursSiteOuvertes(w as never))
  const payante = hasFeature(w as never, 'page_personnalisee')
  const principale = palette?.principale ?? (payante && typeof w.brand_color === 'string' ? w.brand_color : '#2563eb')
  const sansEffet: string[] = []
  if (palette && w.brand_color) sansEffet.push('couleur : la palette du site passe devant')
  if (mode === 'default' && w.background_theme) sansEffet.push('fond : visible seulement avec type_de_page = personnalisee')
  if (mode === 'default' && w.welcome_message) sansEffet.push('message_accueil : dans la page, visible seulement avec type_de_page = personnalisee')
  if (mode === 'custom' && w.couleurs_site_actives === true) sansEffet.push('palette : visible seulement avec type_de_page = standard')
  const theme = BG_THEME_PRESETS.find(b => b.id === w.background_theme)
  return {
    type_de_page: mode === 'custom' ? 'personnalisee' : 'standard',
    couleur_des_boutons: principale,
    fond_visible: palette ? palette.fond : mode === 'custom' ? theme?.name ?? (w.background_theme ? 'photo du laveur' : 'fond WashBoard') : 'fond WashBoard',
    palette_du_site_active: !!palette, palette_enregistree: lireCouleursSite(w.couleurs_site),
    couleur_de_la_marque: w.brand_color ?? null, regle_mais_invisible: sansEffet,
  }
}

/** Demande de l'assistant → champs de `PATCH /api/washer`, en éteignant ce qui cacherait le changement. Pure. */
export function champsDeLaPage(w: Record<string, unknown>, a: Record<string, unknown>): { champs: Record<string, unknown>; aussi: string[] } {
  const aussi: string[] = []
  const champs = demandes(Object.fromEntries(Object.entries(REGLAGES_PAGE).map(([nom, colonne]) => [colonne, a[nom]])))
  Object.assign(champs, demandes({ brand_color: a.couleur === 'aucune' ? null : a.couleur, background_theme: a.fond === 'aucun' ? null : a.fond, couleurs_site_actives: a.palette_du_site_active }))
  if (a.type_de_page !== undefined) champs.booking_page_mode = a.type_de_page === 'personnalisee' ? 'custom' : 'default'
  const mode = bookingPageMode(champs.booking_page_mode ?? w.booking_page_mode)
  const palette = objet(a.palette)

  if (palette && a.palette_du_site_active === false) {
    // Rangée sans être montrée : sert à remettre l'état d'avant, à l'identique.
    champs.couleurs_site = { ...COULEURS_SITE_PAR_DEFAUT, ...lireCouleursSite(w.couleurs_site), ...demandes(palette) }
  } else if (palette) {
    // type_de_page redonné explicitement : c'est un retour en arrière, on range la palette même si cette page ne la montre pas.
    if (mode === 'custom' && a.type_de_page === undefined) throw new Refus('La palette ne se voit que sur la page standard, et ce laveur a la page personnalisée. Demande-lui : passer à la page standard (type_de_page = standard, son fond et son message d’accueil ne s’afficheront plus), ou changer seulement « couleur » et « fond ».')
    champs.couleurs_site = { ...COULEURS_SITE_PAR_DEFAUT, ...lireCouleursSite(w.couleurs_site), ...demandes(palette) }
    champs.couleurs_site_actives = true
  } else if (a.couleur !== undefined && a.palette_du_site_active === undefined && couleursSiteAppliquees({ ...w, booking_page_mode: mode }, couleursSiteOuvertes(w as never))) {
    // Sinon la couleur demandée serait enregistrée sans jamais apparaître.
    champs.couleurs_site_actives = false
    aussi.push('« Reprendre les couleurs de mon site » a été éteint : il cachait la nouvelle couleur. La palette reste enregistrée ; palette_du_site_active = true la remet.')
  } else if (typeof a.couleur === 'string' && a.palette_du_site_active === undefined && w.couleurs_site_actives !== true
    && lireCouleursSite(w.couleurs_site)?.principale.toLowerCase() === a.couleur.toLowerCase()
    && couleursSiteAppliquees({ ...w, booking_page_mode: mode, couleurs_site_actives: true }, couleursSiteOuvertes(w as never))) {
    // Remettre la couleur exacte du site, c'est vouloir la page du site : la couleur seule laisserait le fond et le dégradé perdus (Alexandre, 2026-12-26).
    champs.couleurs_site_actives = true
    aussi.push('Cette couleur est celle du site du laveur : « Reprendre les couleurs de mon site » a été rallumé, avec toute sa palette. Pour la couleur seule, ajoute palette_du_site_active = false.')
  }
  if (typeof a.fond === 'string' && a.fond !== 'aucun' && mode !== 'custom' && a.type_de_page === undefined) throw new Refus('Ce fond ne se voit que sur la page personnalisée. Pour changer le fond de la page standard, utilise « palette » (fond, carte, principale, secondaire, texte), ou demande au laveur s’il veut type_de_page = personnalisee.')
  return { champs, aussi }
}

/** Ce qu'il faut renvoyer à modifier_ma_page pour retrouver EXACTEMENT la page d'avant, interrupteur compris. Pure. */
export function retourArriere(w: Record<string, unknown>, champs: Record<string, unknown>): { demande: Record<string, unknown>; impossible: string[] } {
  const demande: Record<string, unknown> = {}, impossible: string[] = []
  for (const [nom, colonne] of Object.entries(REGLAGES_PAGE)) {
    if (colonne in champs) demande[nom] = w[colonne] ?? (colonne === 'welcome_message' ? '' : false)
  }
  if ('booking_page_mode' in champs) demande.type_de_page = bookingPageMode(w.booking_page_mode) === 'custom' ? 'personnalisee' : 'standard'
  if ('brand_color' in champs) demande.couleur = w.brand_color ?? 'aucune'
  if ('couleurs_site' in champs && lireCouleursSite(w.couleurs_site)) demande.palette = lireCouleursSite(w.couleurs_site)
  // Toujours dit dès qu'une couleur bouge : sans lui, remettre l'ancienne couleur éteindrait l'interrupteur au lieu de le laisser comme avant.
  if (['brand_color', 'couleurs_site', 'couleurs_site_actives'].some(c => c in champs)) demande.palette_du_site_active = w.couleurs_site_actives === true
  if ('background_theme' in champs) {
    if (!w.background_theme) demande.fond = 'aucun'
    else if (BG_THEME_PRESETS.some(b => b.id === w.background_theme)) demande.fond = w.background_theme
    else impossible.push('La photo de fond du laveur a été retirée de la page : lui seul peut la remettre, depuis l’application. Dis-le-lui.')
  }
  return { demande, impossible }
}

// ─── Prestations ────────────────────────────────────────────────────────────

type TypeVehicule = { id: string; nom: string }
type Categorie = { id: string; name: string; types: { id: string; name: string }[] }
const typesDe = (c: Categorie | undefined): TypeVehicule[] => c ? c.types.map(t => ({ id: t.id, nom: t.name })) : Object.entries(VEHICLE_LABELS).filter(([id]) => id !== 'vehicule').map(([id, nom]) => ({ id, nom }))

const champsPrestation = {
  description: z.string().max(600).optional(),
  categorie_id: identifiant.optional().describe('Lu dans voir_prestations'),
  types_de_vehicule: z.array(z.object({ nom: z.string().max(80), prix_euros: euros.optional().describe('Prix propre à ce type ; absent = prix principal') })).min(1).max(40).optional()
    .describe('Liste COMPLÈTE des types acceptés (noms exacts de la catégorie) ; remplace l’ancienne'),
  options: z.array(z.object({ nom: z.string().min(1).max(80), prix_euros: euros, duree_minutes: z.number().int().min(0).max(600).optional(), description: z.string().max(140).optional(), rubrique: z.string().max(60).optional() })).max(60).optional()
    .describe('Liste COMPLÈTE des options payantes ; remplace l’ancienne, [] les retire toutes'),
  heures_de_debut: z.array(heure).max(48).optional().describe('Seules heures proposées pour cette prestation ; [] = toutes'),
  lieu: z.enum(['domicile', 'centre', 'les_deux']).optional(),
}

/** Champs communs à la création et à la modification. `avant` : la prestation existante. */
async function corpsPrestation(ctx: ContexteIA, a: Rdv, avant: Rdv | null): Promise<Record<string, unknown>> {
  const corps: Record<string, unknown> = {}
  const prix = a.prix_euros ?? Number(avant?.price ?? 0)
  if (a.prix_euros === 0 && ctx.washer.demandes_devis !== true) throw new Refus('Un prix à 0 veut dire « sur devis » : allume d’abord demandes_de_devis avec modifier_ma_page.')
  const categorieId = a.categorie_id ?? avant?.category_id ?? null
  if (a.types_de_vehicule || a.categorie_id || !avant) {
    const categories = await lireCategories(ctx) as Categorie[]
    const categorie = categories.find(c => c.id === categorieId)
    if (a.categorie_id && !categorie) throw new Refus('Catégorie introuvable. Relis voir_prestations.')
    if (!avant && !categorie && categories.length) throw new Refus(`Précise la catégorie : ${categories.map(c => `${c.name} (${c.id})`).join(', ')}.`)
    const possibles = typesDe(categorie)
    if (!possibles.length) throw new Refus('Cette catégorie n’a encore aucun type : ajoute-les avec enregistrer_categorie.')
    const voulus = (a.types_de_vehicule ?? possibles.map(t => ({ nom: t.nom }))) as { nom: string; prix_euros?: number }[]
    const surcharges: Record<string, number> = {}
    const types = voulus.map(v => {
      const t = possibles.find(p => sansAccents(p.nom) === sansAccents(v.nom.trim()))
      if (!t) throw new Refus(`Type inconnu : « ${v.nom} ». Types possibles : ${possibles.map(p => p.nom).join(', ')}.`)
      if (v.prix_euros !== undefined && v.prix_euros !== prix) surcharges[t.id] = v.prix_euros
      return t.id
    })
    Object.assign(corps, { category_id: categorie?.id ?? null, vehicle_types: [...new Set(types)], vehicle_price_overrides: surcharges })
  }
  if (a.options) {
    const anciennes = (avant?.addons ?? []) as { id: string; label: string; category?: string }[]
    corps.addons = (a.options as { nom: string; prix_euros: number; duree_minutes?: number; description?: string; rubrique?: string }[]).map(o => {
      const deja = anciennes.find(x => sansAccents(x.label) === sansAccents(o.nom))
      return { ...deja, id: deja?.id ?? crypto.randomUUID(), label: o.nom.trim(), price: o.prix_euros, category: o.rubrique ?? deja?.category ?? 'Options', ...demandes({ duration_minutes: o.duree_minutes, description: o.description }) }
    })
  }
  return { ...corps, ...demandes({
    name: a.nom, description: a.description, price: a.prix_euros, duration_minutes: a.duree_minutes,
    heures_debut: a.heures_de_debut === undefined ? undefined : a.heures_de_debut.length ? a.heures_de_debut : null,
    lieu_restreint: a.lieu === undefined ? undefined : a.lieu === 'les_deux' ? null : a.lieu,
  }) }
}

const prestationDe = async (ctx: ContexteIA, id: string) => {
  const p = (await lirePrestations(ctx)).find(x => x.id === id)
  if (!p) throw new Refus('Prestation introuvable.')
  return p
}

async function lignes(ctx: ContexteIA, table: string): Promise<Rdv[]> {
  const { data, error } = await ctx.admin.from(table).select('*').eq('washer_id', ctx.washer.id)
  if (error) throw new Error(`Lecture impossible : ${table}`)
  return (data ?? []) as Rdv[]
}

/** Les centres qui peuvent avoir leurs propres horaires : il leur faut un identifiant (absent sur ceux d'avant le 2026-11-12). */
export function centresReglables(ctx: ContexteIA): { id: string; nom: string; adresse: string }[] {
  const r = ReglagesCentreAutoSchema.safeParse(ctx.washer.centre_auto)
  return r.success ? centresDeReglages(r.data).flatMap(c => (c.id ? [{ id: c.id, nom: c.nom, adresse: c.adresse }] : [])) : []
}
function centreDemande(ctx: ContexteIA, nom: string) {
  const centres = centresReglables(ctx), c = centres.find(x => [x.nom, x.adresse].some(n => n && sansAccents(n) === sansAccents(nom.trim())))
  if (!c) throw new Refus(centres.length ? `Quel centre ? ${centres.map(x => x.nom || x.adresse).join(', ')}.` : 'Ce laveur n’a pas de centre auto dont les horaires se règlent.')
  return c
}

// ─── Horaires ───────────────────────────────────────────────────────────────

const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'] as const

const remise = { type_remise: z.enum(['pourcentage', 'montant']), valeur: z.number().positive().describe('% ou euros selon type_remise') }
const prestationIds = z.array(identifiant).max(100).optional().describe('Prestations concernées ; absent ou [] = toutes')
async function verifierPrestations(ctx: ContexteIA, ids: string[] | undefined) {
  if (!ids?.length) return
  const miennes = new Set((await lirePrestations(ctx)).map(p => p.id))
  if (ids.some(i => !miennes.has(i))) throw new Refus('Une des prestations est introuvable. Relis voir_prestations.')
}
/** Dernier jour compris → instant de fin (minuit suivant, heure du laveur). */
const finDeJournee = (ctx: ContexteIA, au: string) => instantSaisi(ajouterJours(au, 1), '00:00', ctx.fuseau).toISOString()
const jourDe = (ctx: ContexteIA, v: string) => saisieDe(new Date(v), ctx.fuseau).date
/** Le dernier jour compris d'une fin enregistrée à minuit pile. */
const dernierJour = (ctx: ContexteIA, v: string) => saisieDe(new Date(new Date(v).getTime() - 1), ctx.fuseau).date

const schemaModifierPrestation = z.object({
  id: identifiant, nom: z.string().min(2).max(80).optional(), prix_euros: euros.optional().describe('Prix principal (0 = sur devis), sans toucher aux prix propres à un type de véhicule'),
  duree_minutes: z.number().int().min(15).max(1440).optional(), en_ligne: z.boolean().optional().describe('false = la prestation n’est plus proposée aux clients'), ...champsPrestation,
})
/** « Mets 3 h pour les SUV » : seuls les types nommés changent. */
function dureesParType(p: Rdv, demandees: { type: string; duree_minutes: number | null }[]): Record<string, number> {
  const durees = { ...lireDureesParType(p.vehicle_duration_overrides) }
  for (const d of demandees) {
    const t = (p.types as TypeVehicule[]).find(x => sansAccents(x.nom) === sansAccents(d.type.trim()))
    if (!t) throw new Refus(`Type inconnu : « ${d.type} ». Types de cette prestation : ${(p.types as TypeVehicule[]).map(x => x.nom).join(', ')}.`)
    if (d.duree_minutes === null) delete durees[t.id]
    else durees[t.id] = d.duree_minutes
  }
  return durees
}

export const OUTILS_REGLAGES: Record<string, Outil> = {
  modifier_ma_page: {
    titre: 'Modifier ma page de réservation', lecture: false, destructif: true,
    schema: z.object({
      type_de_page: z.enum(['standard', 'personnalisee']).optional().describe('standard : la page moderne, dont toutes les couleurs se règlent par « palette ». personnalisee : ancienne page, avec fond photo et message d’accueil'),
      couleur: z.union([couleur, z.literal('aucune')]).optional().describe('Couleur de la marque : boutons et accents seulement, PAS le fond'),
      palette: z.object({ fond: couleur.optional(), carte: couleur.optional().describe('Fond des encadrés'), principale: couleur.optional().describe('Boutons et en-tête, début du dégradé'), secondaire: couleur.optional().describe('Fin du dégradé'), texte: couleur.optional(), degrade: z.boolean().optional().describe('Bouton et en-tête en dégradé de principale vers secondaire ; false = principale unie') }).optional()
        .describe('Toutes les couleurs de la page standard (offre Pro). À utiliser quand le laveur veut changer la couleur DE LA PAGE. Les couleurs absentes gardent leur valeur : donne-les toutes pour un ensemble harmonieux et lisible'),
      palette_du_site_active: z.boolean().optional().describe('Interrupteur « Reprendre les couleurs de mon site ». « Remets les couleurs de mon site » = true, seul : la palette enregistrée revient telle quelle. Ne choisis jamais une couleur ressemblante à la place'),
      fond: z.enum(['aucun', ...BG_THEME_PRESETS.map(b => b.id)]).optional().describe(`Page personnalisée : ${BG_THEME_PRESETS.map(b => `${b.id} = ${b.name} (${b.subtitle})`).join(', ')}`),
      message_accueil: z.string().max(500).optional(), reservation_jour_meme: z.boolean().optional(), silhouette_vehicule: z.boolean().optional(), silhouette_en_couleur: z.boolean().optional(),
      plusieurs_prestations: z.boolean().optional(), recherche_voiture: z.boolean().optional(), demander_type_vehicule: z.boolean().optional(), prise_electrique_necessaire: z.boolean().optional(), eau_necessaire: z.boolean().optional(), demandes_de_devis: z.boolean().optional(),
    }),
    description: 'Change l’apparence et les options de la page de réservation. Visible tout de suite par les clients. Lis d’abord voir_mon_compte. La réponse dit ce que le client voit VRAIMENT (page_maintenant) : si ce n’est pas ce que le laveur a demandé, corrige avant de dire que c’est fait. Pour annuler, renvoie pour_revenir_en_arriere tel quel, en remontant les changements du plus récent au plus ancien. Une photo de fond remplacée ne peut pas être remise par toi : préviens avant.',
    async faire(ctx, a) {
      const { champs, aussi } = champsDeLaPage(ctx.washer, a)
      if (!Object.keys(champs).length) throw new Refus('Aucun changement demandé.')
      if (a.demandes_de_devis === false && (await lirePrestations(ctx)).some(p => !p.en_veille && Number(p.price) === 0)) throw new Refus('Une prestation est « sur devis » : les demandes de devis doivent rester allumées.')
      await envoyer(ctx, 'PATCH', '/api/washer', champs)
      const avant = Object.fromEntries((Object.keys(REGLAGES_PAGE) as (keyof typeof REGLAGES_PAGE)[]).filter(n => a[n] !== undefined).map(n => [n, ctx.washer[REGLAGES_PAGE[n]] ?? null]))
      const retour = retourArriere(ctx.washer, champs)
      return {
        fait: true, pour_revenir_en_arriere: retour.demande, ...(retour.impossible.length ? { attention: retour.impossible } : {}), avant: { ...avant, apparence: apparenceVisible(ctx.washer) }, page_maintenant: apparenceVisible({ ...ctx.washer, ...champs }),
        ...(aussi.length ? { change_aussi: aussi } : {}), page: lienReservationPublic(ctx.washer.slug, SITE_URL_FALLBACK),
      }
    },
  },
  creer_prestation: {
    titre: 'Ajouter une prestation', lecture: false,
    schema: z.object({ nom: z.string().min(2).max(80), prix_euros: euros.describe('0 = sur devis'), duree_minutes: z.number().int().min(15).max(1440), ...champsPrestation }),
    description: 'Crée une prestation, visible tout de suite par les clients. Lis d’abord voir_prestations pour la catégorie et les types. Sans types_de_vehicule, tous ceux de la catégorie sont acceptés.',
    async faire(ctx, a) {
      const r = await envoyer(ctx, 'POST', '/api/services', await corpsPrestation(ctx, a, null)) as { data?: { id?: string } }
      return { fait: true, id: r.data?.id ?? null }
    },
  },
  modifier_prestation: {
    titre: 'Modifier une prestation', lecture: false, destructif: true,
    schema: schemaModifierPrestation,
    essai: { schema: schemaModifierPrestation.extend({
      durees_par_type: z.array(z.object({ type: z.string().max(80).describe('Nom exact du type'), duree_minutes: z.number().int().min(15).max(1440).nullable().describe('null = reprend la durée principale') })).min(1).max(40).optional()
        .describe('Durée propre à un type de véhicule (« 3 h pour les SUV » = 180). Seuls les types donnés changent. Les rendez-vous déjà pris gardent leur durée'),
    }) },
    description: 'Change le nom, la description, le prix (principal ou par type de véhicule), la durée, les options, la catégorie, les heures, le lieu ou la mise en ligne. Visible tout de suite par les clients. Montre l’ancienne et la nouvelle valeur et attends l’accord du laveur.',
    async faire(ctx, a) {
      const p = await prestationDe(ctx, a.id)
      const corps = { ...await corpsPrestation(ctx, a, p), ...(a.en_ligne !== undefined ? { en_veille: !a.en_ligne } : {}), ...(a.durees_par_type ? { vehicle_duration_overrides: dureesParType(p, a.durees_par_type) } : {}) }
      if (!Object.keys(corps).length) throw new Refus('Aucun changement demandé.')
      await envoyer(ctx, 'PATCH', `/api/services/${p.id}`, corps)
      const propres = Object.entries((p.vehicle_price_overrides ?? {}) as Record<string, number>).map(([id, prix]) => ({ type: (p.types as TypeVehicule[]).find(t => t.id === id)?.nom ?? id, prix_euros: Number(prix) }))
      return {
        fait: true, avant: { nom: p.name, description: p.description, prix_euros: Number(p.price), duree_minutes: p.duration_minutes, en_ligne: !p.en_veille,
          ...(a.durees_par_type ? { durees_par_type: Object.entries(lireDureesParType(p.vehicle_duration_overrides) ?? {}).map(([id, duree]) => ({ type: (p.types as TypeVehicule[]).find(t => t.id === id)?.nom ?? id, duree_minutes: duree })) } : {}) },
        ...(a.prix_euros !== undefined && !a.types_de_vehicule && propres.length ? { attention: 'Ces types gardent leur propre prix, inchangé : demande au laveur s’il faut les changer aussi.', prix_propres: propres } : {}),
      }
    },
  },
  supprimer_prestation: {
    titre: 'Supprimer une prestation', lecture: false, destructif: true, schema: z.object({ id: identifiant }),
    description: 'Supprime DÉFINITIVEMENT une prestation. Redis son nom et attends l’accord. Propose d’abord en_ligne = false, qui la cache sans rien perdre. Refusé si des rendez-vous l’utilisent.',
    async faire(ctx, a) {
      const p = await prestationDe(ctx, a.id)
      await envoyer(ctx, 'DELETE', `/api/services/${p.id}`)
      return { fait: true, supprimee: p.name }
    },
  },
  enregistrer_categorie: {
    titre: 'Ajouter ou modifier une catégorie', lecture: false, destructif: true,
    schema: z.object({ id: identifiant.optional().describe('Absent = nouvelle catégorie'), nom: z.string().min(1).max(60).optional(), types: z.array(z.string().min(1).max(60)).max(40).optional().describe('Liste COMPLÈTE des types (Citadine, SUV, Canapé 3 places…)') }),
    description: 'Crée ou modifie une catégorie de prestations et ses types de véhicule ou d’objet.',
    async faire(ctx, a) {
      const c = a.id ? await ligneDe(ctx, 'service_categories', a.id, 'Catégorie') as unknown as Categorie : null
      if (!c && !a.nom) throw new Refus('Donne un nom à la catégorie.')
      let types: { id?: string; name: string }[] | undefined
      if (a.types) {
        const noms = a.types as string[]
        types = noms.map(n => ({ ...c?.types.find(t => sansAccents(t.name) === sansAccents(n.trim())), name: n.trim() }))
        const retires = (c?.types ?? []).filter(t => !types!.some(x => x.id === t.id))
        const utilise = c && (await lirePrestations(ctx)).find(p => p.category_id === c.id && retires.some(t => (p.vehicle_types ?? []).includes(t.id)))
        if (utilise) throw new Refus(`La prestation « ${utilise.name} » utilise encore un type que tu retires. Change d’abord ses types.`)
      }
      const corps = demandes({ name: a.nom, types })
      if (!Object.keys(corps).length) throw new Refus('Aucun changement demandé.')
      const r = await envoyer(ctx, c ? 'PATCH' : 'POST', c ? `/api/categories/${c.id}` : '/api/categories', corps) as { data?: { id?: string } }
      return { fait: true, id: c?.id ?? r.data?.id ?? null }
    },
  },
  supprimer_categorie: {
    titre: 'Supprimer une catégorie', lecture: false, destructif: true, schema: z.object({ id: identifiant }),
    description: 'Supprime une catégorie vide. Refusé tant que des prestations y sont rangées.',
    async faire(ctx, a) {
      const c = await ligneDe(ctx, 'service_categories', a.id, 'Catégorie')
      if ((await lirePrestations(ctx)).some(p => p.category_id === c.id)) throw new Refus('Des prestations sont encore rangées dans cette catégorie : déplace-les ou supprime-les d’abord.')
      await envoyer(ctx, 'DELETE', `/api/categories/${c.id}`)
      return { fait: true, supprimee: c.name }
    },
  },
  definir_horaires: {
    titre: 'Changer mes horaires', lecture: false, destructif: true,
    schema: z.object({ jours: z.array(z.object({ jour: z.enum(JOURS), plages: z.array(z.object({ de: heure, a: heure })).max(6).describe('Plages d’ouverture ; [] = fermé') })).min(1).max(7) }),
    description: 'Remplace les horaires d’ouverture habituels des jours donnés ; les autres jours ne bougent pas. Heures rondes ou demi-heures. Les rendez-vous déjà pris restent en place. Pour une absence ponctuelle, utilise bloquer_un_moment.',
    essai: {
      description: 'Remplace les horaires d’ouverture habituels des jours donnés ; les autres jours ne bougent pas. Sans centre : les horaires généraux. Avec centre : ceux de ce centre auto seulement ; la première fois, il part d’une copie des horaires généraux. suivre_les_horaires_generaux efface les horaires propres au centre. Heures rondes ou demi-heures. Les rendez-vous déjà pris restent en place. Pour une absence ponctuelle, utilise bloquer_un_moment.',
      schema: z.object({
        jours: z.array(z.object({ jour: z.enum(JOURS), plages: z.array(z.object({ de: heure, a: heure })).max(6).describe('Plages d’ouverture ; [] = fermé') })).max(7).optional(),
        centre: z.string().max(300).optional().describe('Nom du centre auto, lu dans voir_mon_compte'), suivre_les_horaires_generaux: z.boolean().optional().describe('Avec centre, sans jours'),
      }),
    },
    async faire(ctx, a) {
      const centre = a.centre ? centreDemande(ctx, a.centre) : null
      if (a.suivre_les_horaires_generaux) return centreSuitLesGeneraux(ctx, centre, a.jours)
      if (!a.jours?.length) throw new Refus('Donne au moins un jour et ses horaires.')
      const jours = a.jours as { jour: typeof JOURS[number]; plages: { de: string; a: string }[] }[]
      if (new Set(jours.map(j => j.jour)).size !== jours.length) throw new Refus('Le même jour est donné deux fois.')
      for (const { jour: j, plages } of jours) {
        const triees = [...plages].sort((x, y) => x.de.localeCompare(y.de))
        for (const [i, p] of triees.entries()) {
          if (!horaireAligne(p.de) || !horaireAligne(p.a)) throw new Refus('Les horaires vont de demi-heure en demi-heure.')
          if (p.de >= p.a) throw new Refus(`${j} : l’heure de fin doit être après l’heure de début.`)
          if (i && triees[i - 1].a > p.de) throw new Refus(`${j} : deux plages se chevauchent.`)
        }
      }
      // Les horaires généraux, ou ceux d'un centre : jamais les deux.
      const enBase = await lignes(ctx, 'availabilities'), toutes = centre ? plagesPropres(enBase, centre.id) : plagesGenerales(enBase)
      if (centre) return horairesDuCentre(ctx, centre, jours, toutes, plagesGenerales(enBase))
      const avant = jours.map(({ jour: j }) => ({ jour: j, plages: toutes.filter(h => JOURS[h.day_of_week] === j).map(h => ({ de: heureCourte(h.start_time), a: heureCourte(h.end_time) })) }))
      await ctx.agir(async appeler => {
        // Ajouter d'abord, retirer ensuite : une panne au milieu ne laisse jamais le laveur fermé.
        for (const { jour: j, plages } of jours) {
          const anciennes = toutes.filter(h => JOURS[h.day_of_week] === j)
          const meme = (h: Rdv, p: { de: string; a: string }) => heureCourte(h.start_time) === p.de && heureCourte(h.end_time) === p.a
          for (const p of plages) if (!anciennes.some(h => meme(h, p))) verifierReponse(await appeler('POST', '/api/availabilities', { day_of_week: JOURS.indexOf(j), start_time: p.de, end_time: p.a }))
          for (const h of anciennes) if (!plages.some(p => meme(h, p))) verifierReponse(await appeler('DELETE', `/api/availabilities/${h.id}`))
        }
      })
      return { fait: true, avant }
    },
  },
  voir_mes_reglages: {
    titre: 'Voir tous mes réglages', lecture: true, schema: z.object({}),
    description: 'Tous les autres réglages : entreprise, rappels, avis Google, relances, créneaux intelligents, frais de déplacement, zone, acompte, carte de fidélité, centre auto. À lire avant modifier_mes_reglages, regler_acompte, regler_fidelite ou regler_centre_auto.',
    async faire(ctx) {
      const w = ctx.washer, acompte = objet(w.acompte), centre = objet(w.centre_auto)
      return {
        entreprise: { nom: w.name, site_web: w.website_url ?? null, adresse_de_depart: w.base_address ?? null },
        rappels_de_rendez_vous: { actif: w.rappel_rdv_actif ?? null, heures_avant: w.rappel_rdv_heures ?? null },
        avis_google: { actif: !!w.review_enabled, delai_heures: w.review_delay_hours ?? null, canal: w.review_channel ?? null },
        relances: { actif: !!w.followup_enabled, apres_jours: w.followup_delay_days ?? null, message: w.followup_message ?? null },
        creneaux_intelligents: { actif: !!w.smart_slot_enabled, rayon_minutes: w.smart_slot_radius_minutes ?? null, type_remise: w.smart_slot_discount_type === 'percent' ? 'pourcentage' : 'montant', valeur: w.smart_slot_discount_value ?? null },
        frais_de_deplacement: { depart: w.travel_fee_mode === 'previous' ? 'rendez_vous_precedent' : 'adresse_de_depart', paliers: w.travel_fee_tiers ?? [] },
        zone: w.zone_config ?? { enabled: false },
        // Où arrive l'argent ne sort pas : seulement les moyens en place.
        acompte: acompte ? { actif: acompte.actif, type: acompte.type, valeur: acompte.valeur, delai_heures: acompte.delai_heures, remboursable: acompte.remboursable, remboursement_heures: acompte.remboursement_heures, moyens_de_paiement: moyens(acompte) } : null,
        fidelite: fidelitePourIA(objet(w.fidelite)),
        centre_auto: centre ? { actif: centre.actif, lieux: centre.lieux, centres: ((centre.centres ?? []) as Rdv[]).map(c => ({ nom: c.nom, adresse: c.adresse })) } : null,
      }
    },
  },
  modifier_mes_reglages: {
    titre: 'Modifier mes réglages', lecture: false, destructif: true,
    schema: z.object({
      nom_entreprise: z.string().min(1).max(120).optional(), site_web: z.string().max(300).optional(), adresse_de_depart: z.string().max(300).optional(),
      rappels_de_rendez_vous: z.object({ actif: z.boolean().optional(), heures_avant: z.array(z.number().int().positive()).min(1).max(5).optional() }).optional(),
      avis_google: z.object({ actif: z.boolean().optional(), delai_heures: z.number().int().min(0).max(168).optional(), canal: z.enum(['email', 'sms', 'both']).optional() }).optional(),
      relances: z.object({ actif: z.boolean().optional(), apres_jours: z.number().int().min(1).max(730).optional(), message: z.string().max(500).optional() }).optional(),
      creneaux_intelligents: z.object({ actif: z.boolean().optional(), rayon_minutes: z.number().int().min(5).max(60).optional(), type_remise: z.enum(['pourcentage', 'montant']).optional(), valeur: euros.optional() }).optional(),
      frais_de_deplacement: z.object({
        depart: z.enum(['adresse_de_depart', 'rendez_vous_precedent']).optional(),
        unite: z.enum(['km', 'minutes']).optional().describe('Obligatoire avec des paliers'),
        paliers: z.array(z.object({ jusqua: z.number().positive(), euros })).max(20).optional().describe('Liste COMPLÈTE ; [] = plus de frais'),
      }).optional(),
      zone: z.object({ active: z.boolean(), type: z.enum(['route', 'vol_d_oiseau', 'departements']).optional(), adresse_centre: z.string().min(3).max(300).optional(), rayon_km: z.number().positive().max(500).optional(), departements: z.array(z.string().regex(/^\d[\dAB]\d?$/)).max(110).optional() }).optional(),
    }),
    description: 'Change les réglages de l’entreprise. Relances, avis et rappels envoient des messages aux vrais clients : dis-le au laveur avant de les allumer. Montre avant / après et attends son accord.',
    async faire(ctx, a) {
      const w = ctx.washer, f = a.frais_de_deplacement
      if (f?.paliers?.length && !f.unite) throw new Refus('Précise si les paliers sont en km ou en minutes.')
      let zone: Record<string, unknown> | undefined
      if (a.zone) {
        const z0 = objet(w.zone_config) ?? {}, dite = { route: 'road', vol_d_oiseau: 'crow', departements: 'departments' }[a.zone.type as string]
        const type = dite ?? z0.type ?? 'road'
        zone = !a.zone.active ? { enabled: false } : type === 'departments' ? { enabled: true, type, departments: a.zone.departements ?? z0.departments ?? [] }
          : { enabled: true, type, center_address: a.zone.adresse_centre ?? z0.center_address ?? w.base_address, radius_km: a.zone.rayon_km ?? z0.radius_km }
        if (zone.enabled && (type === 'departments' ? !(zone.departments as string[]).length : !zone.center_address || !zone.radius_km)) throw new Refus(type === 'departments' ? 'Donne au moins un département.' : 'Donne l’adresse du centre de la zone et le rayon en km.')
      }
      const s = a.creneaux_intelligents
      const champs = demandes({
        name: a.nom_entreprise, website_url: a.site_web, base_address: a.adresse_de_depart,
        rappel_rdv_actif: a.rappels_de_rendez_vous?.actif, rappel_rdv_heures: a.rappels_de_rendez_vous?.heures_avant,
        review_enabled: a.avis_google?.actif, review_delay_hours: a.avis_google?.delai_heures, review_channel: a.avis_google?.canal,
        followup_enabled: a.relances?.actif, followup_delay_days: a.relances?.apres_jours, followup_message: a.relances?.message,
        smart_slot_enabled: s?.actif, smart_slot_radius_minutes: s?.rayon_minutes, smart_slot_discount_type: s?.type_remise && (s.type_remise === 'pourcentage' ? 'percent' : 'fixed'), smart_slot_discount_value: s?.valeur,
        travel_fee_mode: f?.depart && (f.depart === 'adresse_de_depart' ? 'base' : 'previous'),
        travel_fee_tiers: f?.paliers?.map((p: { jusqua: number; euros: number }) => (f.unite === 'minutes' ? { max_minutes: p.jusqua, fee: p.euros } : { max_km: p.jusqua, fee: p.euros })),
        zone_config: zone,
      })
      if (!Object.keys(champs).length) throw new Refus('Aucun changement demandé.')
      const typeRemise = champs.smart_slot_discount_type ?? w.smart_slot_discount_type
      if (typeRemise === 'percent' && Number(champs.smart_slot_discount_value ?? 0) > 100) throw new Refus('Une remise ne peut pas dépasser 100 %.')
      await envoyer(ctx, 'PATCH', '/api/washer', champs)
      return { fait: true, avant: Object.fromEntries(Object.keys(champs).map(c => [c, w[c] ?? null])) }
    },
  },
  regler_acompte: {
    titre: 'Régler l’acompte', lecture: false, destructif: true,
    schema: z.object({ actif: z.boolean().optional(), type: z.enum(['pourcentage', 'montant']).optional(), valeur: z.number().positive().optional(), delai_heures: z.number().int().positive().max(168).nullable().optional().describe('Heures pour payer avant annulation automatique ; null = jamais'), remboursable: z.boolean().optional(), remboursement_heures: z.number().int().positive().max(720).optional() }),
    description: 'Allume, éteint ou change l’acompte demandé aux clients. Le compte qui reçoit l’argent (PayPal, IBAN, Wero…) se règle seulement dans l’application.',
    async faire(ctx, a) {
      const actuel = objet(ctx.washer.acompte)
      if (!Object.keys(demandes(a)).length) throw new Refus('Aucun changement demandé.')
      if (a.actif !== false && !(actuel && moyens(actuel).length)) throw new Refus('Aucun moyen de paiement n’est réglé pour l’acompte : le laveur doit d’abord en ajouter un dans WashBoard, Plus > Acompte.')
      await envoyer(ctx, 'PUT', '/api/washer/acompte', { ...(actuel ?? { actif: false, type: 'pourcentage', valeur: 30, liens: {}, delai_heures: 24, remboursable: false, remboursement_heures: null }), ...demandes(a) })
      return { fait: true, avant: actuel ? { actif: actuel.actif, type: actuel.type, valeur: actuel.valeur, delai_heures: actuel.delai_heures, remboursable: actuel.remboursable } : null }
    },
  },
  regler_fidelite: {
    titre: 'Régler la carte de fidélité', lecture: false, destructif: true,
    schema: z.object({
      actif: z.boolean().optional(), tampons: z.number().int().min(2).max(30).optional(), recompense: z.enum(['offerte', 'pourcentage', 'montant']).optional().describe('offerte = prestation offerte'), valeur: euros.optional().describe('Remise en % ou en euros'),
      offre_options: z.boolean().optional(), offre_deplacement: z.boolean().optional(), tampon_par_vehicule: z.boolean().optional(), couleur: couleur.optional(), finition: z.enum(['holo', 'brillante', 'mate']).optional(), embleme: z.enum(['logo', 'initiale']).optional(),
    }),
    description: 'Allume, éteint ou change la carte de fidélité et son apparence.',
    async faire(ctx, a) {
      if (!Object.keys(demandes(a)).length) throw new Refus('Aucun changement demandé.')
      const actuel = objet(ctx.washer.fidelite)
      await envoyer(ctx, 'PUT', '/api/washer/fidelite', { actif: false, tampons: 10, recompense: 'offerte', valeur: 0, ...actuel, ...demandes(a) })
      return { fait: true, avant: fidelitePourIA(actuel) }
    },
  },
  regler_centre_auto: {
    titre: 'Régler le centre auto', lecture: false, destructif: true,
    schema: z.object({ actif: z.boolean().optional(), lieux: z.enum(['domicile', 'centre', 'les_deux']).optional().describe('Ce que la page propose'), centres: z.array(z.object({ nom: z.string().max(80), adresse: z.string().min(5).max(300) })).max(10).optional().describe('Liste COMPLÈTE des centres') }),
    description: 'Indique si le laveur reçoit dans un ou plusieurs centres auto, et à quelles adresses.',
    async faire(ctx, a) {
      if (!Object.keys(demandes(a)).length) throw new Refus('Aucun changement demandé.')
      const actuel = objet(ctx.washer.centre_auto), anciens = (actuel?.centres ?? []) as { id?: string; nom: string; adresse: string }[]
      // L'identifiant suit le centre : les prestations et les horaires s'y rattachent.
      const centres = (a.centres as { nom: string; adresse: string }[] | undefined)?.map(c => {
        const deja = anciens.find(x => sansAccents(x.adresse) === sansAccents(c.adresse)) ?? anciens.find(x => x.nom && sansAccents(x.nom) === sansAccents(c.nom))
        return { ...c, ...(deja?.id ? { id: deja.id } : {}) }
      })
      await envoyer(ctx, 'PUT', '/api/washer/centre-auto', { actif: false, lieux: 'les_deux', adresse: '', centres: anciens, ...actuel, ...demandes({ actif: a.actif, lieux: a.lieux, centres }) })
      return { fait: true, avant: actuel ? { actif: actuel.actif, lieux: actuel.lieux, centres: anciens.map(c => ({ nom: c.nom, adresse: c.adresse })) } : null }
    },
  },
  voir_promotions: {
    titre: 'Voir mes promotions et codes promo', lecture: true, schema: z.object({}),
    description: 'Promotions (avec leur bandeau) et codes promo du laveur, avec leurs dates.',
    async faire(ctx) {
      const [p, c] = await Promise.all([lignes(ctx, 'promotions'), lignes(ctx, 'codes_promo')])
      return {
        promotions: p.map(x => ({ id: x.id, nom: x.nom, type_remise: x.type_remise, valeur: Number(x.valeur), du: jourDe(ctx, x.debut), au: dernierJour(ctx, x.fin), en_cours: Date.parse(x.debut) <= ctx.maintenant && Date.parse(x.fin) > ctx.maintenant, prestation_ids: x.service_ids ?? [], bandeau: { affiche: x.bandeau_actif, texte: x.bandeau_texte, couleur: x.bandeau_couleur, compte_a_rebours: x.bandeau_compteur } })),
        codes_promo: c.map(x => ({ id: x.id, code: x.code, type_remise: x.type_remise, valeur: Number(x.valeur), jusqu_au: dernierJour(ctx, x.fin), actif: x.actif })),
      }
    },
  },
  enregistrer_promotion: {
    titre: 'Ajouter ou modifier une promotion', lecture: false, destructif: true,
    schema: z.object({
      id: identifiant.optional().describe('Absent = nouvelle promotion'), nom: z.string().min(1).max(60).optional(), type_remise: remise.type_remise.optional(), valeur: remise.valeur.optional(), du: jour.optional(), au: jour.optional().describe('Dernier jour compris, AAAA-MM-JJ'), prestation_ids: prestationIds,
      bandeau_affiche: z.boolean().optional(), bandeau_texte: z.string().max(140).optional(), bandeau_couleur: couleur.optional(), compte_a_rebours: z.boolean().optional(),
    }),
    description: 'Remise appliquée à toutes les réservations prises entre deux dates, avec un bandeau sur la page. Une seule à la fois. N’envoie aucun message aux clients.',
    async faire(ctx, a) {
      const p = a.id ? await ligneDe(ctx, 'promotions', a.id, 'Promotion') : null
      if (!p && !(a.nom && a.type_remise && a.valeur && a.du && a.au)) throw new Refus('Il faut un nom, une remise, une date de début et une date de fin.')
      await verifierPrestations(ctx, a.prestation_ids)
      const base = p ? { nom: p.nom, type_remise: p.type_remise, valeur: Number(p.valeur), debut: new Date(p.debut).toISOString(), fin: new Date(p.fin).toISOString(), service_ids: p.service_ids, bandeau_actif: p.bandeau_actif, bandeau_texte: p.bandeau_texte, bandeau_couleur: p.bandeau_couleur, bandeau_compteur: p.bandeau_compteur } : {}
      const corps = { ...base, ...demandes({ nom: a.nom, type_remise: a.type_remise, valeur: a.valeur, debut: a.du && instantSaisi(a.du, '00:00', ctx.fuseau).toISOString(), fin: a.au && finDeJournee(ctx, a.au), service_ids: a.prestation_ids, bandeau_actif: a.bandeau_affiche, bandeau_texte: a.bandeau_texte, bandeau_couleur: a.bandeau_couleur, bandeau_compteur: a.compte_a_rebours }) }
      const r = await envoyer(ctx, p ? 'PATCH' : 'POST', p ? `/api/washer/promotions/${p.id}` : '/api/washer/promotions', corps) as { promotion?: { id?: string } }
      return { fait: true, id: p?.id ?? r.promotion?.id ?? null }
    },
  },
  supprimer_promotion: {
    titre: 'Supprimer une promotion', lecture: false, destructif: true, schema: z.object({ id: identifiant }),
    description: 'Supprime une promotion. La remise s’arrête aussitôt ; les réservations déjà prises gardent leur prix.',
    async faire(ctx, a) {
      const p = await ligneDe(ctx, 'promotions', a.id, 'Promotion')
      await envoyer(ctx, 'DELETE', `/api/washer/promotions/${p.id}`)
      return { fait: true, supprimee: p.nom }
    },
  },
  creer_code_promo: {
    titre: 'Créer un code promo', lecture: false,
    schema: z.object({ code: z.string().min(3).max(30), ...remise, jusqu_au: jour.describe('Dernier jour compris, AAAA-MM-JJ'), prestation_ids: prestationIds }),
    description: 'Crée un code que les clients saisissent sur la page de réservation. N’envoie aucun message aux clients.',
    async faire(ctx, a) {
      await verifierPrestations(ctx, a.prestation_ids)
      const r = await envoyer(ctx, 'POST', '/api/codes-promo', { code: a.code, type_remise: a.type_remise, valeur: a.valeur, fin: finDeJournee(ctx, a.jusqu_au), service_ids: a.prestation_ids ?? null }) as { code?: { id?: string; code?: string } }
      return { fait: true, id: r.code?.id ?? null, code: r.code?.code ?? a.code }
    },
  },
  activer_code_promo: {
    titre: 'Arrêter ou relancer un code promo', lecture: false, destructif: true, schema: z.object({ id: identifiant, actif: z.boolean() }),
    description: 'Arrête un code promo, ou le remet en route.',
    async faire(ctx, a) {
      const c = await ligneDe(ctx, 'codes_promo', a.id, 'Code promo')
      await envoyer(ctx, 'PATCH', `/api/codes-promo/${c.id}`, { actif: a.actif })
      return { fait: true, code: c.code, actif: a.actif }
    },
  },
  voir_depenses: {
    titre: 'Voir mes dépenses', lecture: true, schema: z.object({ du: jour, au: jour }),
    description: 'Dépenses enregistrées entre deux dates, avec le total.',
    async faire(ctx, a) {
      verifierCompta(ctx)
      // Comme l'écran : les dépenses mensuelles se posent à la lecture. Sans cela, le total les oublierait.
      if (terrainOuvert(ctx.washer.slug) && a.du <= a.au && a.au <= ajouterJours(a.du, 366)) await materializeRecurring(ctx.admin, ctx.washer.id, a.du, a.au)
      const { data, error } = await toutesLesLignes((x, y) => ctx.admin.from('washer_expenses').select('*').eq('washer_id', ctx.washer.id).gte('date', a.du).lte('date', a.au).order('date').order('id').range(x, y))
      if (error) throw new Error('Lecture des dépenses impossible')
      const d = (data ?? []) as Rdv[]
      return { total_euros: Math.round(d.reduce((n, x) => n + Number(x.amount), 0) * 100) / 100, nombre: d.length, depenses: d.slice(-200).map(x => ({ id: x.id, date: x.date, categorie: x.category, libelle: x.label, montant_euros: Number(x.amount) })) }
    },
  },
  ajouter_depense: {
    titre: 'Ajouter une dépense', lecture: false,
    schema: z.object({ date: jour, categorie: z.enum(CATEGORIES_DEPENSE.map(c => c.value)), libelle: z.string().min(1).max(120), montant_euros: z.number().positive().max(1_000_000) }),
    description: 'Enregistre une dépense dans la comptabilité du laveur.',
    async faire(ctx, a) {
      verifierCompta(ctx)
      const r = await envoyer(ctx, 'POST', '/api/expenses', { date: a.date, category: a.categorie, label: a.libelle, amount: a.montant_euros }) as { expense?: { id?: string } }
      return { fait: true, id: r.expense?.id ?? null }
    },
  },
  supprimer_depense: {
    titre: 'Supprimer une dépense', lecture: false, destructif: true, schema: z.object({ id: identifiant }),
    description: 'Supprime une dépense. Redis le libellé et le montant, et attends l’accord du laveur.',
    async faire(ctx, a) {
      verifierCompta(ctx)
      const d = await ligneDe(ctx, 'washer_expenses', a.id, 'Dépense')
      await envoyer(ctx, 'DELETE', `/api/expenses/${d.id}`)
      return { fait: true, supprimee: { libelle: d.label, montant_euros: Number(d.amount) } }
    },
  },
}

type JourHoraires = { jour: typeof JOURS[number]; plages: { de: string; a: string }[] }
const plagesDuJour = (l: Rdv[], j: typeof JOURS[number]) => l.filter(h => JOURS[h.day_of_week] === j).map(h => ({ de: heureCourte(h.start_time)!, a: heureCourte(h.end_time)! }))
const semaineDe = (l: Rdv[]): JourHoraires[] => JOURS.map(j => ({ jour: j, plages: plagesDuJour(l, j) }))

/** Dès sa première plage, un centre ne suit plus que les siennes : les jours non cités sont donc copiés des horaires généraux. */
async function horairesDuCentre(ctx: ContexteIA, centre: { id: string; nom: string; adresse: string }, demandes: JourHoraires[], propres: Rdv[], generales: Rdv[]) {
  const premiere = propres.length === 0
  const semaine = semaineDe(premiere ? generales : propres).map(j => demandes.find(d => d.jour === j.jour) ?? j)
  if (!semaine.some(j => j.plages.length)) throw new Refus('Un centre sans aucune plage suit les horaires généraux : il ne serait pas fermé. Pour ne plus y recevoir, utilise regler_centre_auto.')
  await ctx.agir(async appeler => {
    const crees: string[] = []
    try {
      for (const { jour: j, plages } of semaine) {
        const deja = propres.filter(h => JOURS[h.day_of_week] === j), meme = (h: Rdv, p: { de: string; a: string }) => heureCourte(h.start_time) === p.de && heureCourte(h.end_time) === p.a
        for (const p of plages) if (!deja.some(h => meme(h, p))) {
          const r = verifierReponse(await appeler('POST', '/api/availabilities', { day_of_week: JOURS.indexOf(j), start_time: p.de, end_time: p.a, centre_id: centre.id })) as { data?: { id?: string } }
          if (r.data?.id) crees.push(r.data.id)
        }
      }
    } catch (e) {
      // Une semaine à moitié copiée fermerait le centre les autres jours : on revient à l'état d'avant.
      for (const id of crees) await appeler('DELETE', `/api/availabilities/${id}`).catch(() => null)
      throw e
    }
    for (const h of propres) if (!semaine.find(j => j.jour === JOURS[h.day_of_week])!.plages.some(p => heureCourte(h.start_time) === p.de && heureCourte(h.end_time) === p.a)) verifierReponse(await appeler('DELETE', `/api/availabilities/${h.id}`))
  })
  return { fait: true, centre: centre.nom || centre.adresse, avant: premiere ? 'suivait les horaires généraux' : semaineDe(propres), horaires: semaine }
}

async function centreSuitLesGeneraux(ctx: ContexteIA, centre: { id: string; nom: string; adresse: string } | null, jours: unknown[] | undefined) {
  if (!centre) throw new Refus('Donne le nom du centre.')
  if (jours?.length) throw new Refus('Choisis : des horaires propres au centre, ou les horaires généraux.')
  const propres = plagesPropres(await lignes(ctx, 'availabilities'), centre.id)
  if (!propres.length) return { fait: false, raison: 'Ce centre suit déjà les horaires généraux.' }
  await ctx.agir(async appeler => { for (const h of propres) verifierReponse(await appeler('DELETE', `/api/availabilities/${h.id}`)) })
  return { fait: true, centre: centre.nom || centre.adresse, avant: semaineDe(propres) }
}

/** Une prestation offerte s'enregistre avec une valeur à 0 : donnée brute, l'assistant y voyait un réglage cassé (2026-12-26). */
function fidelitePourIA(f: Record<string, unknown> | null) {
  if (!f) return null
  const { valeur, recompense, ...reste } = f
  return { ...reste, recompense: recompense === 'offerte' ? 'prestation offerte' : `remise de ${valeur} ${recompense === 'pourcentage' ? '%' : '€'}` }
}

/** Les moyens de paiement en place, par leur nom : jamais le lien ni l'IBAN. */
function moyens(acompte: Record<string, unknown>): string[] {
  const liens = (acompte.liens ?? {}) as LiensPaiement
  return [...APPLIS_PAIEMENT.filter(x => liens[x.cle]?.trim()).map(x => x.libelle as string), ...(acompte.virement ? ['Virement'] : []), ...(acompte.wero ? ['Wero'] : []), ...(typeof acompte.lien === 'string' && acompte.lien.trim() ? ['Autre'] : [])]
}
