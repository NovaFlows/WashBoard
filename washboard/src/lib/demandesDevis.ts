// « Demander un devis » (Alexandre, 2026-12-24) : le client envoie ses photos et son besoin, le laveur répond par un
// devis, le client l'accepte en choisissant son créneau. Règles pures, sans accès à la base (voir demandesDevisServeur.ts).

import { SLUG_DEMO } from '@/lib/slugDemo'

/** Ouvert à tous le 2026-12-25 (signal d'Alexandre). `false` le referme aussitôt partout sauf sur AutoNett. Chaque laveur garde son réglage, éteint au départ. */
const DEVIS_OUVERT_A_TOUS = true
const DEVIS_COMPTES_TEST = ['autonettoyage']

export function devisEnLigneOuvert(slug: string | null | undefined): boolean {
  return !!slug && slug !== SLUG_DEMO && (DEVIS_OUVERT_A_TOUS || DEVIS_COMPTES_TEST.includes(slug))
}

/** Le réglage « Demandes de devis », amené sous les yeux : la notification et la fiche d'arrivée y mènent. */
export const URL_REGLAGE_DEVIS = '/dashboard/parametres/prestations?vue=prestations&voir=devis'
/** Annonce vue ou fermée, retenue sur l'appareil : la fiche d'arrivée et le badge « Nouveauté » ne reviennent pas. */
export const CLE_ANNONCE_DEVIS = 'wb_annonce_devis_fermee'

export const BUCKET_DEMANDES_DEVIS = 'demandes-devis'
export const MAX_PHOTOS = 6
/** Par photo. Six photos à ce poids passent sous la limite de 4,5 Mo d'une requête Vercel. */
export const POIDS_MAX_PHOTO = 700 * 1024
export const BESOIN_MAX = 1500
/** Une demande et ses photos sont effacées six mois après la dernière action. */
export const CONSERVATION_MOIS = 6

export function limiteConservationDevis(maintenant: Date = new Date()): string {
  const d = new Date(maintenant)
  d.setMonth(d.getMonth() - CONSERVATION_MOIS)
  return d.toISOString()
}

/** `source` des demandes créées par le robot (lib/robot). Une demande d'essai s'efface d'un appui ; une vraie se refuse en prévenant le client. */
export const SOURCE_WHATSAPP = 'WhatsApp'
export const SOURCE_ESSAI = 'Essai du robot'

export type StatutDemande = 'nouvelle' | 'devis_envoye' | 'acceptee' | 'refusee_client' | 'refusee_laveur'

export type DemandeDevis = {
  id: string
  statut: StatutDemande
  nom: string
  email: string
  telephone: string
  adresse: string
  objet: string
  besoin: string
  /** Client professionnel ; vides pour un particulier. */
  entreprise?: string | null
  siret?: string | null
  /** Demande arrivée d'un formulaire de publicité (lib/liaison.ts) ou du robot (lib/robot) : son nom. Adresse, e-mail ou téléphone peuvent alors être vides. */
  source?: string | null
  /** Liens temporaires vers les photos. */
  photos: string[]
  document_id: string | null
  booking_id: string | null
  created_at: string
  /** Page où le client accepte le devis et choisit son créneau ; `null` tant qu'il n'y a pas de devis. */
  lien: string | null
}

/** Le laveur doit-il encore répondre ? Un devis supprimé remet la demande à traiter. */
export function aTraiter(d: Pick<DemandeDevis, 'statut' | 'document_id'>): boolean {
  return d.statut === 'nouvelle' || (d.statut === 'devis_envoye' && !d.document_id)
}

/** Refusée sans devis à montrer. Un devis refusé par le client reste, lui, dans la liste des devis avec son état « Refusé ». */
export function demandeRefusee(d: Pick<DemandeDevis, 'statut' | 'document_id'>): boolean {
  return d.statut === 'refusee_laveur' || (d.statut === 'refusee_client' && !d.document_id)
}

/** Ce que le client lit quand le laveur ne donne pas suite : même texte par e-mail et par WhatsApp. */
export const TEXTE_REFUS = [
  'Merci pour votre demande de devis. Malheureusement, nous ne pouvons pas y donner suite cette fois-ci.',
  'N’hésitez pas à nous recontacter pour un autre besoin.',
]

export function messageRefus(nomClient: string, nomLaveur: string): string {
  return [`Bonjour ${nomClient},`, '', ...TEXTE_REFUS, '', 'Bonne journée,', nomLaveur].join('\n')
}

/** Le vrai type du fichier, lu dans ses premiers octets : le type annoncé par le navigateur ne prouve rien. */
export function typePhoto(octets: Uint8Array): { type: string; extension: string } | null {
  if (octets.length < 12) return null
  if (octets[0] === 0xff && octets[1] === 0xd8 && octets[2] === 0xff) return { type: 'image/jpeg', extension: 'jpg' }
  if (octets[0] === 0x89 && octets[1] === 0x50 && octets[2] === 0x4e && octets[3] === 0x47) return { type: 'image/png', extension: 'png' }
  const texte = (debut: number) => String.fromCharCode(...octets.slice(debut, debut + 4))
  if (texte(0) === 'RIFF' && texte(8) === 'WEBP') return { type: 'image/webp', extension: 'webp' }
  return null
}

export type EtatDevisClient = 'ouvert' | 'accepte' | 'refuse' | 'expire' | 'indisponible'

/** Ce que le client peut faire de son devis, au jour donné (`AAAA-MM-JJ`). */
export function etatDevisClient(
  demande: { statut: StatutDemande; booking_id: string | null },
  document: { statut: string; valable_jusquau: string | null } | null,
  aujourdhui: string,
): EtatDevisClient {
  if (demande.statut === 'acceptee' || demande.booking_id) return 'accepte'
  if (demande.statut === 'refusee_client') return 'refuse'
  if (demande.statut !== 'devis_envoye' || !document || !['emis', 'envoye', 'accepte'].includes(document.statut)) return 'indisponible'
  if (document.valable_jusquau && document.valable_jusquau < aujourdhui) return 'expire'
  return 'ouvert'
}

export const DUREE_MIN = 30
export const DUREE_MAX = 600
/** Durées proposées au laveur : de 30 min à 10 h, par demi-heure. */
export const DUREES_DEVIS = Array.from({ length: DUREE_MAX / 30 }, (_, i) => (i + 1) * 30)

export function dureeDevisValide(v: unknown): number | null {
  return typeof v === 'number' && Number.isInteger(v) && v >= DUREE_MIN && v <= DUREE_MAX ? v : null
}

const LIBELLE_MAX = 120

export function libelleDevis(lignes: { designation: string; quantite: number }[]): string {
  const texte = lignes.map(l => (l.quantite > 1 ? `${l.quantite} × ${l.designation}` : l.designation)).join(' + ').trim()
  return !texte ? 'Prestation sur devis' : texte.length > LIBELLE_MAX ? `${texte.slice(0, LIBELLE_MAX - 1)}…` : texte
}

/** Le rendez-vous d'un devis n'a pas de prestation du catalogue (`service_id` vide) : ce qui est prévu voyage comme une prestation
 *  ajoutée, que l'agenda, les emails et la facture savent déjà nommer. Une réservation sans prestation compte partout pour 60 min :
 *  la ligne porte donc la différence avec la vraie durée. */
export function ligneRendezVous(documentId: string, libelle: string, prix: number, dureeMinutes: number) {
  return { id: `prestation:${documentId}`, label: libelle, price: prix, category: 'prestation', duration_minutes: dureeMinutes - 60 }
}
