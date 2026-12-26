import { COMPTES_ESSAI } from '@/lib/comptesEssai'
import { FUSEAU, instantSaisi, saisieDe } from '@/lib/dateUtils'
import { SLUG_DEMO } from '@/lib/slugDemo'
import { arrondi, identifiantAffiche, normaliserSiret, siretValide } from '@/lib/facture'
import { formatPrice } from '@/lib/pricing'

// Contrats et abonnements (Alexandre, 2026-12-25) : le laveur compose son contrat, le particulier s'abonne après sa
// réservation, l'entreprise reçoit le sien. Une fois signé, les lavages se posent dans l'agenda. Règles pures, sans base
// (voir contratsServeur.ts).

/** Ouvert à tous les laveurs Pro le 2026-12-26 (signal d'Alexandre, sans attendre la relecture d'un juriste). `false` le referme
 *  aussitôt partout sauf sur les comptes d'essai. L'offre est vérifiée à part (`contrats` dans plan.ts). */
const CONTRATS_OUVERTS_A_TOUS = true
const CONTRATS_COMPTES_TEST = COMPTES_ESSAI

export function contratsOuverts(slug: string | null | undefined): boolean {
  return !!slug && slug !== SLUG_DEMO && (CONTRATS_OUVERTS_A_TOUS || CONTRATS_COMPTES_TEST.includes(slug))
}

export type GenreContrat = 'particulier' | 'entreprise'
export const GENRES: readonly GenreContrat[] = ['particulier', 'entreprise']
export const estGenre = (v: unknown): v is GenreContrat => GENRES.includes(v as GenreContrat)
export const TITRE_MODELE: Record<GenreContrat, string> = { particulier: 'Abonnement particulier', entreprise: 'Contrat entreprise' }

export type Rythme = 'semaine' | 'quinzaine' | 'mois' | 'trimestre'
export const RYTHMES: readonly Rythme[] = ['semaine', 'quinzaine', 'mois', 'trimestre']
export const LIBELLE_RYTHME: Record<Rythme, string> = {
  semaine: 'Chaque semaine', quinzaine: 'Toutes les 2 semaines', mois: 'Chaque mois', trimestre: 'Tous les 3 mois',
}
export const estRythme = (v: unknown): v is Rythme => RYTHMES.includes(v as Rythme)

/** Les lavages se posent 60 jours à l'avance : la page de réservation n'ouvre pas plus loin (BOOKING_HORIZON_DAYS), personne ne
 *  peut donc prendre un créneau avant l'abonné. */
export const HORIZON_JOURS = 60

// ── Dates ─────────────────────────────────────────────────────────────────

const jourUTC = (date: string) => new Date(`${date}T12:00:00Z`)
const enTexte = (d: Date) => d.toISOString().slice(0, 10)

/** Le même jour de semaine, au même rang du mois (4e samedi) ; un 5e devient « le dernier ». */
function memeRangDuMois(depart: string, moisEnPlus: number): string {
  const d = jourUTC(depart)
  const rang = Math.ceil(d.getUTCDate() / 7)
  const premier = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + moisEnPlus, 1, 12))
  const jour = 1 + ((d.getUTCDay() - premier.getUTCDay() + 7) % 7) + (rang - 1) * 7
  const dernier = new Date(Date.UTC(premier.getUTCFullYear(), premier.getUTCMonth() + 1, 0, 12)).getUTCDate()
  premier.setUTCDate(jour > dernier ? jour - 7 : jour)
  return enTexte(premier)
}

/** Date du n-ième passage (0 = le premier), en jour civil du laveur. */
export function dateDuPassage(premier: string, rythme: Rythme, n: number): string {
  if (n === 0) return premier
  if (rythme === 'mois' || rythme === 'trimestre') return memeRangDuMois(premier, n * (rythme === 'mois' ? 1 : 3))
  const d = jourUTC(premier)
  d.setUTCDate(d.getUTCDate() + n * (rythme === 'semaine' ? 7 : 14))
  return enTexte(d)
}

export type Passage = { date: string; debut: string }

/** Passages dont la date est dans ]apres, jusqua] ; même heure locale que le premier, été comme hiver. */
export function passages(premierLe: string, rythme: Rythme, { apres, jusqua, max = 200, fuseau = FUSEAU }: {
  apres?: string | null; jusqua?: string | null; max?: number; fuseau?: string
}): Passage[] {
  const { date: premier, heure } = saisieDe(new Date(premierLe), fuseau)
  const liste: Passage[] = []
  for (let n = 0; n < 2000 && liste.length < max; n++) {
    const date = dateDuPassage(premier, rythme, n)
    if (jusqua && date > jusqua) break
    if (!apres || date > apres) liste.push({ date, debut: instantSaisi(date, heure, fuseau).toISOString() })
  }
  return liste
}

/** Rang du mois de forfait d'une date, compté depuis le premier passage : 0 pour le premier mois. */
export function moisDeForfait(premier: string, date: string): number {
  const a = jourUTC(premier), b = jourUTC(date)
  const mois = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + b.getUTCMonth() - a.getUTCMonth()
  return b.getUTCDate() < a.getUTCDate() ? mois - 1 : mois
}

/** Prix porté par un passage. Au forfait, le premier passage de chaque mois porte tout le forfait, les autres 0 € : le chiffre
 *  d'affaires du mois est juste et le laveur sait quand encaisser. */
export function prixDuPassage(c: { prix: number; forfait: boolean }, premier: string, date: string, moisDejaPortes: ReadonlySet<number>): number {
  if (!c.forfait) return c.prix
  return moisDejaPortes.has(moisDeForfait(premier, date)) ? 0 : c.prix
}

// ── Modèle du laveur ──────────────────────────────────────────────────────

export type Article = { id: string; titre: string; texte: string; actif: boolean }
/** Écrits par WashBoard au moment de signer, avec les vraies valeurs : toujours présents. */
const ARTICLES_AUTO: readonly string[] = ['prestation', 'rythme', 'prix']
export const estArticleAuto = (id: string) => ARTICLES_AUTO.includes(id)

export type OffreRythme = { actif: boolean; remise: number }
export type ModeleContrat = {
  articles: Article[]
  /** Particulier : rythmes proposés et réduction, en % du prix de la prestation réservée. */
  rythmes: Record<Rythme, OffreRythme>
  /** Signature du laveur (tracé), posée d'avance sur ses contrats. */
  signature: string | null
}
export const TEXTE_ARTICLE_MAX = 1200
export const TITRE_ARTICLE_MAX = 60
export const REMISE_MAX = 50

const communs = (arret: string): Article[] => [
  { id: 'prestation', titre: 'Prestation', texte: '', actif: true },
  { id: 'rythme', titre: 'Rythme', texte: '', actif: true },
  { id: 'prix', titre: 'Prix', texte: '', actif: true },
  { id: 'report', titre: 'Report et annulation', texte: 'Le client peut déplacer ou annuler un lavage jusqu’à 24 heures avant, sans frais.', actif: true },
  { id: 'acces', titre: 'Eau et électricité', texte: 'Le prestataire apporte son eau et son matériel.', actif: true },
  { id: 'arret', titre: 'Arrêt du contrat', texte: arret, actif: true },
  { id: 'retard', titre: 'Retard de paiement', texte: 'En cas de retard de paiement, le prestataire peut suspendre les lavages suivants jusqu’au règlement.', actif: false },
  { id: 'libre', titre: 'Autres conditions', texte: '', actif: false },
]

export function modeleParDefaut(genre: GenreContrat): ModeleContrat {
  return {
    articles: communs(genre === 'particulier'
      ? 'Sans engagement. Chacun peut arrêter à tout moment ; le client le fait en ligne, depuis le lien reçu par e-mail.'
      : 'Le contrat s’arrête de lui-même à la fin de la durée prévue. Il n’est jamais renouvelé automatiquement.'),
    rythmes: {
      semaine: { actif: false, remise: 15 }, quinzaine: { actif: true, remise: 10 },
      mois: { actif: true, remise: 5 }, trimestre: { actif: false, remise: 0 },
    },
    signature: null,
  }
}

/** 11 ou 13 chiffres nus passent pour un matricule luxembourgeois : c'est presque toujours un SIRET auquel il manque un chiffre. */
const numeroEntrepriseValide = (s: string) => siretValide(s) && !/^(\d{11}|\d{13})$/.test(s)

const texteCourt = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

/** Relit un modèle venu du navigateur ou de la base : ordre gardé, articles connus seulement, rien ne manque. */
export function lireModele(genre: GenreContrat, brut: unknown): ModeleContrat {
  const base = modeleParDefaut(genre)
  if (!brut || typeof brut !== 'object') return base
  const b = brut as { articles?: unknown; rythmes?: Record<string, unknown>; signature?: unknown }
  const vus = new Set<string>()
  const articles: Article[] = []
  for (const a of Array.isArray(b.articles) ? b.articles as Record<string, unknown>[] : []) {
    const defaut = base.articles.find(x => x.id === a?.id)
    if (!defaut || vus.has(defaut.id)) continue
    vus.add(defaut.id)
    const auto = estArticleAuto(defaut.id)
    articles.push({
      id: defaut.id,
      titre: auto ? defaut.titre : texteCourt(a.titre, TITRE_ARTICLE_MAX) || defaut.titre,
      texte: auto ? '' : texteCourt(a.texte, TEXTE_ARTICLE_MAX),
      actif: auto || a.actif === true,
    })
  }
  articles.push(...base.articles.filter(a => !vus.has(a.id)))
  const rythmes = { ...base.rythmes }
  for (const r of RYTHMES) {
    const o = b.rythmes?.[r] as { actif?: unknown; remise?: unknown } | undefined
    if (!o || typeof o !== 'object') continue
    const remise = Number(o.remise)
    rythmes[r] = { actif: o.actif === true, remise: Number.isFinite(remise) ? Math.min(REMISE_MAX, Math.max(0, Math.round(remise))) : 0 }
  }
  return { articles, rythmes, signature: signatureValide(b.signature) }
}

/** Peut-on proposer ou envoyer ce modèle ? Phrase à montrer, ou `null` s'il est prêt. */
export function manqueAuModele(genre: GenreContrat, m: ModeleContrat): string | null {
  if (!m.signature) return 'Ajoutez votre signature avant d’utiliser ce contrat.'
  if (genre === 'particulier' && !RYTHMES.some(r => m.rythmes[r].actif)) return 'Choisissez au moins un rythme à proposer.'
  if (m.articles.some(a => a.actif && !estArticleAuto(a.id) && !a.texte)) return 'Une partie allumée est vide : écrivez son texte ou éteignez-la.'
  return null
}

// ── Signature ─────────────────────────────────────────────────────────────

export const SIGNATURE_LARGEUR = 320
export const SIGNATURE_HAUTEUR = 120
const SIGNATURE_MAX = 12_000

/** Tracé fait de « M x y » et « L x y » seulement : il finit dans une page et dans un PDF, rien d'autre ne doit y entrer.
 *  Un simple point n'est pas une signature. */
export function signatureValide(v: unknown): string | null {
  if (typeof v !== 'string' || v.length > SIGNATURE_MAX) return null
  if (!/^M\d{1,3} \d{1,3}(?:[ML]\d{1,3} \d{1,3})*$/.test(v)) return null
  return (v.match(/L/g)?.length ?? 0) >= 5 ? v : null
}

export function traceSignature(traits: { x: number; y: number }[][]): string {
  const borne = (n: number, max: number) => Math.min(max, Math.max(0, Math.round(n)))
  return traits.filter(t => t.length > 1).map(t => t.map((p, i) =>
    `${i === 0 ? 'M' : 'L'}${borne(p.x, SIGNATURE_LARGEUR)} ${borne(p.y, SIGNATURE_HAUTEUR)}`).join('')).join('')
}

// ── La feuille ────────────────────────────────────────────────────────────

export type Papier = {
  version: 1
  titre: string
  /** Client professionnel : parties détaillées, conditions entre professionnels. Absent des feuilles signées avant. */
  pro?: boolean
  vendeur: {
    nom: string; adresse: string | null; siret: string | null; telephone: string | null; logoUrl: string | null; couleur: string | null
    /** Seulement montrés à un professionnel : nom légal, forme et immatriculation, phrase sur la TVA, phrase sur le retard. */
    nomLegal?: string | null; societe?: string | null; tva?: string | null; retard?: string | null
  }
  client: { nom: string; entreprise: string | null; adresse: string; siret?: string | null; facturation?: string | null; fonction?: string | null }
  articles: { titre: string; texte: string }[]
  signatureLaveur: string | null
  /** Contrat déjà signé ailleurs, saisi par le laveur : seul l'agenda s'en sert, rien n'a été lu ni signé ici. */
  importe?: true
}

export const euros = (n: number) => formatPrice(n).replace('.', ',').replace(/\s?€$/, ' €')

/** Taille du nom du laveur en tête de feuille : un mot n'est jamais coupé et le tout tient sur deux lignes. Largeur d'une lettre
 *  en gras estimée large (capitale 0,74, autre 0,6 de la taille). */
export function tailleNom(nom: string, largeur: number, max: number, min = 9): number {
  const mesure = (m: string) => [...m].reduce((n, c) => n + (c !== c.toLowerCase() ? 0.74 : 0.6), 0)
  const motLePlusLong = Math.max(...nom.split(/\s+/).map(mesure), 1)
  return Math.max(min, Math.min(max, Math.floor(largeur / motLePlusLong), Math.floor(1.8 * largeur / Math.max(mesure(nom), 1))))
}

export type DetailsContrat = {
  genre: GenreContrat
  prestation: string
  /** Où ont lieu les lavages. */
  adresse: string
  rythme: Rythme
  prix: number
  prixPlein?: number | null
  forfait: boolean
  /** Premier lavage du contrat, déjà en toutes lettres. */
  premier: string
  /** Dernier jour du contrat, en toutes lettres ; `null` : sans durée. */
  fin: string | null
}

/** Droit du consommateur qui signe à distance : écrit d'office, le laveur ne peut pas l'éteindre. */
export const TEXTE_RETRACTATION = 'Le client peut changer d’avis sans donner de raison dans les 14 jours qui suivent sa signature, en arrêtant le contrat en ligne ou en écrivant au prestataire. Un lavage déjà réalisé à sa demande reste dû.'

function texteAuto(id: string, d: DetailsContrat): string {
  if (id === 'prestation') return `${d.prestation}. Lieu : ${d.adresse}.`
  if (id === 'rythme') return `${LIBELLE_RYTHME[d.rythme]}, à partir du ${d.premier}${d.fin ? `, jusqu’au ${d.fin}` : ''}. ${d.fin && d.genre === 'particulier' ? 'L’abonnement s’arrête de lui-même à cette date. ' : ''}Chaque date peut être déplacée d’un commun accord.`
  if (d.forfait) return `Forfait de ${euros(d.prix)} par mois, à régler au premier lavage de chaque mois.`
  return `${euros(d.prix)} par passage${d.prixPlein && d.prixPlein > d.prix ? ` au lieu de ${euros(d.prixPlein)}` : ''}, à régler une fois le lavage terminé.`
}

const TITRE_PRO = 'Contrat d’entretien de véhicules'

/** Un client avec une entreprise reçoit la feuille entre professionnels : facturation, retard, litiges, et pas de rétractation. */
export function composerPapier(modele: ModeleContrat, d: DetailsContrat, vendeur: Papier['vendeur'], client: Papier['client']): Papier {
  const pro = !!client.entreprise
  const joindre = (...t: (string | null | undefined)[]) => t.filter(Boolean).join(' ')
  const articles = modele.articles.filter(a => a.actif).map(a => {
    const texte = estArticleAuto(a.id) ? texteAuto(a.id, d) : a.texte
    if (pro && a.id === 'prix') return { titre: 'Prix et facturation', texte: joindre(texte, vendeur.tva, `Le prestataire établit une facture au nom de l’entreprise pour chaque ${d.forfait ? 'mois' : 'passage'}.`) }
    if (pro && a.id === 'retard') return { titre: a.titre, texte: joindre(texte, vendeur.retard) }
    return { titre: a.titre, texte }
  })
  if (pro) {
    if (vendeur.retard && !modele.articles.some(a => a.id === 'retard' && a.actif)) articles.push({ titre: 'Retard de paiement', texte: vendeur.retard })
    articles.push(
      { titre: 'Litiges', texte: 'En cas de désaccord, les parties cherchent d’abord une solution amiable. À défaut, le litige est porté devant le tribunal compétent.' },
      { titre: 'Signature', texte: 'La personne qui signe pour le client déclare avoir le pouvoir d’engager l’entreprise. Le contrat est signé en ligne ; chaque partie peut en télécharger un exemplaire.' },
    )
  } else if (d.genre === 'particulier') articles.push({ titre: 'Droit de rétractation', texte: TEXTE_RETRACTATION })
  return {
    version: 1, titre: d.genre === 'particulier' && !pro ? 'Contrat d’abonnement' : TITRE_PRO, ...(pro ? { pro } : {}),
    vendeur, client, articles: articles.filter(a => a.texte), signatureLaveur: modele.signature,
  }
}

// ── Client professionnel ──────────────────────────────────────────────────

/** Ce que le client saisit après « Je suis un professionnel ». */
export type InfosPro = { entreprise: string; siret: string; facturation: string; fonction: string }

export function lirePro(brut: unknown): { ok: true; pro: InfosPro } | { ok: false; erreur: string } {
  const b = (brut ?? {}) as Record<string, unknown>
  const entreprise = texteCourt(b.entreprise, 120), siret = normaliserSiret(texteCourt(b.siret, 40))
  if (entreprise.length < 2) return { ok: false, erreur: 'Indiquez le nom de votre entreprise.' }
  if (!numeroEntrepriseValide(siret)) return { ok: false, erreur: 'Ce numéro d’entreprise n’est pas valide.' }
  return { ok: true, pro: { entreprise, siret, facturation: texteCourt(b.facturation, 300), fonction: texteCourt(b.fonction, 80) } }
}

/** La feuille du particulier passée au nom de l'entreprise ; même calcul à l'écran et au moment d'enregistrer. */
export const papierPourPro = (papier: Papier, articles: Papier['articles'], p: InfosPro, signataire?: string): Papier => ({
  ...papier, titre: TITRE_PRO, pro: true, articles,
  client: { ...papier.client, nom: signataire || papier.client.nom, entreprise: p.entreprise, siret: p.siret, facturation: p.facturation || null, fonction: p.fonction || null },
})

export type Partie = { role: string; nom: string; lignes: string[] }
/** Les deux parties d'un contrat entre professionnels, pour l'écran et pour le PDF. */
export function partiesDuContrat({ vendeur: v, client: c }: Papier): [Partie, Partie] {
  const garder = (l: (string | null | undefined | false)[]) => l.filter((x): x is string => !!x)
  const numero = (n: string) => {
    const m = /^(\d{3})(\d{3})(\d{3})(\d{5})$/.exec(normaliserSiret(n))
    return m ? `SIRET ${m.slice(1).join(' ')}` : `N° d’entreprise ${identifiantAffiche(n)}`
  }
  const legal = v.nomLegal && v.nomLegal.toLowerCase() !== v.nom.toLowerCase() ? v.nomLegal : null
  return [
    { role: 'Le prestataire', nom: legal ?? v.nom, lignes: garder([legal && `Nom commercial : ${v.nom}`, v.societe, v.adresse, v.siret && numero(v.siret), v.telephone]) },
    {
      role: 'Le client', nom: c.entreprise || c.nom,
      lignes: garder([c.facturation || c.adresse, c.siret && numero(c.siret), c.entreprise !== c.nom && `Représenté par ${c.nom}${c.fonction ? `, ${c.fonction}` : ''}`]),
    },
  ]
}

// ── Offre au particulier ──────────────────────────────────────────────────

export type PrixOrigine = {
  booked_price: number | null
  travel_fee: number | null
  promo_remise?: number | null
  code_promo_remise?: number | null
  fidelite_remise?: number | null
  remise_laveur?: number | null
}

/** Prix habituel, avant promotions (elles ne valaient que pour ce rendez-vous) ; la réduction ne porte pas sur le déplacement. */
export function prixAbonnement(b: PrixOrigine, remisePourcent: number): { plein: number; prix: number; remise: number } {
  const n = (v: number | null | undefined) => Math.max(0, Number(v ?? 0))
  const plein = arrondi(n(b.booked_price) + n(b.promo_remise) + n(b.code_promo_remise) + n(b.fidelite_remise) + n(b.remise_laveur))
  const remise = arrondi(Math.max(0, plein - n(b.travel_fee)) * remisePourcent / 100)
  return { plein, prix: arrondi(plein - remise), remise }
}

/** Ce que la page d'abonnement montre pour un rythme. */
export type OffreAbonnement = { rythme: Rythme; prix: number; dates: string[]; papier: Papier; durees: DureeAbonnement[] }
/** Une durée au choix du client : `mois` à `null`, sans date de fin. Seuls les articles changent d'une durée à l'autre. */
export type DureeAbonnement = { mois: number | null; fin: string | null; articles: Papier['articles']; articlesPro: Papier['articles'] }
/** Tous les 3 mois pendant 3 mois ne ferait qu'un lavage : durée non proposée. */
export const dureesProposees = (r: Rythme): (number | null)[] => [...DUREES_MOIS.filter(m => r !== 'trimestre' || m > 3), null]

// ── Contrat d'entreprise écrit par le laveur ──────────────────────────────

export type LigneContrat = { designation: string; quantite: number; prix: number }
export const LIGNES_MAX = 12
export const DUREES_MOIS: readonly number[] = [3, 6, 12]

export type SaisieContrat = {
  nom: string; entreprise: string; siret: string; email: string; telephone: string; adresse: string
  lignes: LigneContrat[]
  rythme: Rythme
  forfait: number | null
  dureeMinutes: number
  premierLe: string
  mois: number | null
  /** Contrat déjà signé : dernier jour, tel qu'écrit dessus. */
  finLe?: string | null
}

export const totalLignes = (lignes: LigneContrat[]) => arrondi(lignes.reduce((s, l) => s + l.quantite * l.prix, 0))

const nomLigne = (l: LigneContrat) => (l.quantite > 1 ? `${l.quantite} × ${l.designation}` : l.designation)
/** « 4 × Lavage extérieur, Lavage complet » : agenda, e-mails, liste. */
export const resumeLignes = (lignes: LigneContrat[]) => lignes.map(nomLigne).join(', ')
/** La même chose dans le contrat, avec le prix de chaque ligne quand le client paie au passage. */
export const detailLignes = (lignes: LigneContrat[], forfait: boolean) =>
  lignes.map(l => (forfait ? nomLigne(l) : `${nomLigne(l)} à ${euros(l.prix)}${l.quantite > 1 ? ' l’unité' : ''}`)).join(', ')

/** `existant` : contrat déjà signé ailleurs. Rien ne part au client, ses coordonnées sont donc facultatives, et la fin est une date libre. */
export function lireSaisie(brut: unknown, maintenant: Date = new Date(), existant = false): { ok: true; saisie: SaisieContrat } | { ok: false; erreur: string } {
  const b = (brut ?? {}) as Record<string, unknown>
  const non = (erreur: string) => ({ ok: false as const, erreur })
  const entreprise = texteCourt(b.entreprise, 120), nom = texteCourt(b.nom, 120)
  const email = texteCourt(b.email, 200).toLowerCase(), telephone = texteCourt(b.telephone, 30), adresse = texteCourt(b.adresse, 300)
  if (!entreprise && !nom) return non('Indiquez le nom du client.')
  const siret = entreprise ? normaliserSiret(texteCourt(b.siret, 40)) : ''
  if (siret && !numeroEntrepriseValide(siret)) return non('Ce numéro d’entreprise n’est pas valide.')
  if (email && !/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(email)) return non('Cette adresse e-mail n’est pas valide.')
  if (!existant && !email && !telephone) return non('Indiquez un e-mail ou un téléphone.')
  if (!adresse) return non('Indiquez l’adresse des lavages.')
  const lignes: LigneContrat[] = []
  for (const l of Array.isArray(b.lignes) ? b.lignes as Record<string, unknown>[] : []) {
    const designation = texteCourt(l?.designation, 120), quantite = Number(l?.quantite), prix = Number(l?.prix)
    if (!designation) return non('Une ligne n’a pas de nom.')
    if (!Number.isInteger(quantite) || quantite < 1 || quantite > 200) return non('Une quantité n’est pas valide.')
    if (!Number.isFinite(prix) || prix < 0 || prix > 100_000) return non('Un prix n’est pas valide.')
    lignes.push({ designation, quantite, prix: arrondi(prix) })
  }
  if (lignes.length === 0) return non('Ajoutez au moins une ligne.')
  if (lignes.length > LIGNES_MAX) return non('Trop de lignes dans ce contrat.')
  if (!estRythme(b.rythme)) return non('Choisissez un rythme.')
  const forfait = b.forfait === null || b.forfait === undefined ? null : Number(b.forfait)
  if (forfait !== null && (!Number.isFinite(forfait) || forfait <= 0 || forfait > 100_000)) return non('Le forfait n’est pas valide.')
  if (forfait !== null && b.rythme === 'trimestre') return non('Un forfait par mois ne va pas avec un passage tous les 3 mois.')
  if (forfait === null && totalLignes(lignes) <= 0) return non('Le total doit être supérieur à 0 €.')
  const dureeMinutes = Number(b.dureeMinutes)
  if (!Number.isInteger(dureeMinutes) || dureeMinutes < 30 || dureeMinutes > 600) return non('La durée du passage n’est pas valide.')
  const premier = new Date(String(b.premierLe ?? ''))
  if (Number.isNaN(premier.getTime()) || premier.getTime() <= maintenant.getTime()) return non(existant ? 'Choisissez une date à venir pour le prochain passage.' : 'Choisissez une date à venir pour le premier passage.')
  if (premier.getTime() > maintenant.getTime() + 366 * 86_400_000) return non('Le premier passage est trop loin.')
  const finLe = existant && b.finLe ? String(b.finLe) : null
  if (finLe !== null && (!/^\d{4}-\d{2}-\d{2}$/.test(finLe) || Number.isNaN(jourUTC(finLe).getTime()))) return non('La date de fin n’est pas valide.')
  if (finLe !== null && finLe < premier.toISOString().slice(0, 10)) return non('La date de fin est avant le prochain passage.')
  const mois = existant || b.mois === null || b.mois === undefined ? null : Number(b.mois)
  if (mois !== null && !DUREES_MOIS.includes(mois)) return non('La durée du contrat n’est pas valide.')
  return {
    ok: true,
    saisie: {
      nom: nom || entreprise, entreprise, siret, email, telephone, adresse, lignes, rythme: b.rythme,
      forfait: forfait === null ? null : arrondi(forfait), dureeMinutes, premierLe: premier.toISOString(), mois, ...(existant ? { finLe } : {}),
    },
  }
}

/** Dernier jour d'un contrat de `mois` mois : la veille du jour anniversaire. */
export function finDuContrat(premier: string, mois: number): string {
  const d = jourUTC(premier)
  const cible = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + mois, 1, 12))
  const dernier = new Date(Date.UTC(cible.getUTCFullYear(), cible.getUTCMonth() + 1, 0, 12)).getUTCDate()
  cible.setUTCDate(Math.min(d.getUTCDate(), dernier))
  cible.setUTCDate(cible.getUTCDate() - 1)
  return enTexte(cible)
}

// ── Ce que voit le laveur, ce que peut faire le client ────────────────────

export type StatutContrat = 'envoye' | 'actif' | 'arrete' | 'refuse'

export type ContratListe = {
  id: string; genre: GenreContrat; statut: StatutContrat; nom: string; entreprise: string | null; email: string; telephone: string
  prestation: string; rythme: Rythme; prix: number; forfait: boolean
  premier_le: string; fin_le: string | null; signe_le: string | null; arrete_le: string | null; created_at: string
  /** Dates qui n'ont pas pu être posées (absence, créneau déjà pris) : au laveur de choisir. */
  a_placer: string[]
  prochain: string | null
  lien: string | null
  /** Déjà signé ailleurs, saisi par le laveur. */
  importe?: boolean
}

/** Terminé tout seul : sa durée est passée. */
export const contratFini = (c: { statut: StatutContrat; fin_le: string | null }, aujourdhui: string) =>
  c.statut === 'actif' && !!c.fin_le && c.fin_le < aujourdhui

/** Un contrat à durée fixée engage les deux côtés : le client ne l'arrête pas en ligne, il appelle le laveur. */
export const arretEnLigne = (c: { genre: GenreContrat; fin_le: string | null }) => c.genre === 'particulier' || !c.fin_le
