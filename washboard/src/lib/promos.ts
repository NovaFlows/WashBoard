import { createHmac, timingSafeEqual } from 'crypto'
import { cleClient } from '@/lib/clientProfile'
import { PROMO_MESSAGE_MAX, PROMO_SUJET_MAX, type AudiencePromo } from '@/lib/promosLimites'

export { MOIS_INACTIFS_CHOIX, PROMO_MESSAGE_MAX, PROMO_SUJET_MAX, type AudiencePromo } from '@/lib/promosLimites'

// Promos par e-mail : le laveur écrit une offre, WashBoard l'envoie à ses clients (Pro, 2026-12-09).
//
// Cadre juridique (raisonnement de l'agent juridique, PAS un avis d'avocat) : des clients qui ont déjà acheté peuvent
// recevoir une offre pour un service analogue sans consentement préalable (L34-5 CPCE), à condition que le laveur
// soit l'annonceur, que le message soit identifiable comme publicité, et qu'un lien de désinscription figure dans
// CHAQUE message. D'où ici :
//  - une liste de désinscription GLOBALE (un client qui refuse un laveur n'est contacté par aucun autre pour des promos) ;
//  - le réglage « ne plus contacter » de la fiche client, respecté aussi ;
//  - un client sans réservation depuis plus de 3 ans n'est plus contactable (durée de conservation CNIL).
// Décision d'Alexandre : les anciens clients sont inclus, sans avocat pour l'instant.

/** Combien de destinataires au plus pour UN envoi (une requête HTTP doit rester courte). */
export const PROMO_PAR_ENVOI_MAX = 300
/** Combien d'e-mails promo au plus par laveur et par mois civil. */
export const PROMO_PAR_MOIS_MAX = 500
/** Au-delà, le client n'est plus considéré comme contactable (3 ans sans commande). */
export const PROMO_CONSERVATION_MOIS = 36

export type ReservationPromo = {
  client_name: string
  client_email: string | null
  client_phone: string | null
  scheduled_at: string
  status: string
}

export type DestinatairePromo = { email: string; nom: string }

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function moisAvant(date: Date, mois: number): Date {
  const d = new Date(date)
  d.setMonth(d.getMonth() - mois)
  return d
}

/** Les destinataires d'une promo : un par adresse e-mail, clients réels seulement (réservation confirmée ou
 *  terminée, déjà passée), sans ceux qui ont refusé, sans les clients trop anciens. Fonction pure.
 *  @param reservations toutes les réservations du laveur, dans n'importe quel ordre.
 *  @param clesRefusees clés `cleClient` marquées « ne plus contacter » par le laveur.
 *  @param desinscrits adresses (minuscules) de la liste de désinscription globale. */
export function choisirDestinataires(
  reservations: ReservationPromo[],
  options: {
    audience: AudiencePromo
    moisInactifs?: number
    maintenant: Date
    clesRefusees: Set<string>
    desinscrits: Set<string>
  },
): DestinatairePromo[] {
  const { audience, maintenant, clesRefusees, desinscrits } = options
  const limiteConservation = moisAvant(maintenant, PROMO_CONSERVATION_MOIS).getTime()
  const limiteInactif = audience === 'inactifs' ? moisAvant(maintenant, options.moisInactifs ?? 6).getTime() : null

  // Par adresse : la dernière réservation réelle et le nom qui l'accompagne.
  const parAdresse = new Map<string, { dernier: number; nom: string; cle: string }>()
  for (const r of reservations) {
    if (r.status !== 'confirmed' && r.status !== 'done') continue
    const quand = Date.parse(r.scheduled_at)
    if (!Number.isFinite(quand) || quand > maintenant.getTime()) continue
    const email = (r.client_email ?? '').trim().toLowerCase()
    if (!email || email.length > 254 || !EMAIL.test(email)) continue
    const existant = parAdresse.get(email)
    if (!existant || quand > existant.dernier) {
      parAdresse.set(email, { dernier: quand, nom: r.client_name, cle: cleClient(r.client_email, r.client_phone) })
    }
  }

  const retenus: DestinatairePromo[] = []
  for (const [email, v] of parAdresse) {
    if (desinscrits.has(email)) continue
    if (clesRefusees.has(v.cle)) continue
    if (v.dernier < limiteConservation) continue
    if (limiteInactif !== null && v.dernier >= limiteInactif) continue
    retenus.push({ email, nom: v.nom })
  }
  // Ordre stable (tests, aperçu) : par adresse.
  return retenus.sort((a, b) => a.email.localeCompare(b.email))
}

// ── Désinscription : lien signé, rien à stocker pour le vérifier ────────────────────────────────

function secret(): string | null {
  return process.env.BOOKING_LINK_SECRET ?? null
}

/** Signature de l'adresse (préfixe propre : un jeton de PDF de réservation ne peut pas servir ici). */
export function jetonDesinscription(email: string): string | null {
  const cle = secret()
  if (!cle) return null
  return createHmac('sha256', cle).update(`desinscription:${email.trim().toLowerCase()}`).digest('base64url')
}

export function desinscriptionValide(email: string, jeton: string | null | undefined): boolean {
  if (!jeton) return false
  const attendu = jetonDesinscription(email)
  if (!attendu) return false
  const recu = Buffer.from(jeton)
  const ref = Buffer.from(attendu)
  return recu.length === ref.length && timingSafeEqual(recu, ref)
}

/** Lien de désinscription d'une adresse ; null si la clé de signature manque (alors on n'envoie rien). */
export function lienDesinscription(base: string, email: string): string | null {
  const jeton = jetonDesinscription(email)
  if (!jeton) return null
  const adresse = email.trim().toLowerCase()
  return `${base.replace(/\/$/, '')}/desinscription?e=${encodeURIComponent(adresse)}&t=${jeton}`
}

/** Début du mois civil courant, pour le plafond mensuel. */
export function debutDuMois(maintenant: Date): string {
  return new Date(Date.UTC(maintenant.getUTCFullYear(), maintenant.getUTCMonth(), 1)).toISOString()
}

export type ControleEnvoi = { ok: true; sujet: string; message: string } | { ok: false; erreur: string }

/** Sujet et message nettoyés (espaces, retours à la ligne) et bornés. */
export function controlerTexte(sujet: unknown, message: unknown): ControleEnvoi {
  const s = typeof sujet === 'string' ? sujet.replace(/\s+/g, ' ').trim() : ''
  const m = typeof message === 'string' ? message.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim() : ''
  if (!s) return { ok: false, erreur: 'Donnez un objet à votre message.' }
  if (s.length > PROMO_SUJET_MAX) return { ok: false, erreur: `L’objet est trop long (${PROMO_SUJET_MAX} caractères au plus).` }
  if (!m) return { ok: false, erreur: 'Écrivez votre message.' }
  if (m.length > PROMO_MESSAGE_MAX) return { ok: false, erreur: `Le message est trop long (${PROMO_MESSAGE_MAX} caractères au plus).` }
  return { ok: true, sujet: s, message: m }
}
