import { createHmac, timingSafeEqual } from 'crypto'
import { logger } from '@/lib/logger'

// Clé d'accès au PDF d'une réservation, distincte de son id.
//
// L'id seul ne suffit plus : le laveur le voit dans son tableau de bord, y
// compris pour une réservation verrouillée (au-delà du quota), et
// `/api/bookings/[id]/pdf` lui rendait alors nom, téléphone, adresse, heure et
// prix — tout ce que le masquage retient ailleurs. Ce jeton ne part que vers le
// client : l'écran de fin de réservation et les emails qui lui sont adressés.
//
// Rien n'est stocké en base : il se recalcule depuis l'id. Changer la clé
// invalide donc d'un coup tous les liens déjà envoyés — à réserver à une fuite.

function cle(): string | null {
  const secret = process.env.BOOKING_LINK_SECRET
  if (!secret) {
    // Sans clé, aucun jeton n'est émis ni accepté : le masquage tient, mais le
    // client d'une réservation verrouillée ne peut plus ouvrir son PDF. Ce repli
    // ne doit jamais passer inaperçu.
    logger.error('bookings.jeton.secret_missing')
    return null
  }
  return secret
}

export function genererJetonReservation(bookingId: string): string | null {
  const secret = cle()
  if (!secret) return null
  return createHmac('sha256', secret).update(bookingId).digest('base64url')
}

export function jetonValide(bookingId: string, jeton: string | null | undefined): boolean {
  if (!jeton) return false
  const attendu = genererJetonReservation(bookingId)
  if (!attendu) return false
  const recu = Buffer.from(jeton)
  const ref = Buffer.from(attendu)
  // `timingSafeEqual` lève une exception sur deux longueurs différentes ; celle
  // d'un jeton valide n'a rien de secret, la comparer d'abord ne livre rien.
  return recu.length === ref.length && timingSafeEqual(recu, ref)
}

// Clé du lien « Annuler ma réservation » des emails au client (2026-12-21).
//
// Distincte du jeton du PDF : ce dernier ouvre un document, celui-ci SUPPRIME un rendez-vous. Le mélanger
// donnerait le droit d'annuler à qui n'a reçu qu'un lien de téléchargement transmis à un tiers (comptable,
// proche). Le texte signé commence par « annuler: » : même id, signature autre.

export function genererJetonAnnulation(bookingId: string): string | null {
  const secret = cle()
  if (!secret) return null
  return createHmac('sha256', secret).update(`annuler:${bookingId}`).digest('base64url')
}

export function jetonAnnulationValide(bookingId: string, jeton: string | null | undefined): boolean {
  if (!jeton) return false
  const attendu = genererJetonAnnulation(bookingId)
  if (!attendu) return false
  const recu = Buffer.from(jeton)
  const ref = Buffer.from(attendu)
  return recu.length === ref.length && timingSafeEqual(recu, ref)
}

/** Adresse du lien d'annulation d'une réservation, ou `null` si la clé de signature manque (aucun lien n'est alors
 *  mis dans l'email plutôt qu'un lien qui ne marchera pas). */
export function lienAnnulation(bookingId: string, origine: string): string | null {
  const jeton = genererJetonAnnulation(bookingId)
  return jeton ? `${origine.replace(/\/$/, '')}/annuler/${bookingId}?j=${jeton}` : null
}

// Clé de la page « Votre devis » (/devis/<demande>, 2026-12-24) : elle montre le devis et permet de l'accepter en prenant un créneau.
// Texte signé « devis: » : ni le jeton du PDF ni celui d'annulation ne l'ouvrent.

export function genererJetonDevis(demandeId: string): string | null {
  const secret = cle()
  return secret ? createHmac('sha256', secret).update(`devis:${demandeId}`).digest('base64url') : null
}

export function jetonDevisValide(demandeId: string, jeton: string | null | undefined): boolean {
  if (!jeton) return false
  const attendu = genererJetonDevis(demandeId)
  if (!attendu) return false
  const recu = Buffer.from(jeton)
  const ref = Buffer.from(attendu)
  return recu.length === ref.length && timingSafeEqual(recu, ref)
}

export function lienDevis(demandeId: string, origine: string): string | null {
  const jeton = genererJetonDevis(demandeId)
  return jeton ? `${origine.replace(/\/$/, '')}/devis/${demandeId}?j=${jeton}` : null
}

// Clés des contrats (lib/contrats.ts, 2026-12-25). « contrat: » ouvre un contrat, pour le signer puis le gérer. « abonnement: »
// ouvre la proposition d'abonnement d'une réservation : distincte du jeton du PDF, qui se transmet à un tiers.

type UsageContrat = 'contrat' | 'abonnement' | 'depot' | 'alerte'

function signer(usage: UsageContrat, id: string): string | null {
  const secret = cle()
  return secret ? createHmac('sha256', secret).update(`${usage}:${id}`).digest('base64url') : null
}

function verifier(usage: UsageContrat, id: string, jeton: string | null | undefined): boolean {
  if (!jeton) return false
  const attendu = signer(usage, id)
  if (!attendu) return false
  const recu = Buffer.from(jeton)
  const ref = Buffer.from(attendu)
  return recu.length === ref.length && timingSafeEqual(recu, ref)
}

function lienSigne(usage: UsageContrat, id: string, origine: string): string | null {
  const jeton = signer(usage, id)
  return jeton ? `${origine.replace(/\/$/, '')}/${usage}/${id}?j=${jeton}` : null
}

export const jetonContratValide = (id: string, jeton: string | null | undefined) => verifier('contrat', id, jeton)
export const jetonAbonnementValide = (id: string, jeton: string | null | undefined) => verifier('abonnement', id, jeton)
export const lienContrat = (id: string, origine: string) => lienSigne('contrat', id, origine)
export const lienAbonnement = (bookingId: string, origine: string) => lienSigne('abonnement', bookingId, origine)

// Clés des outils reliés par le laveur (lib/liaison.ts, 2026-12-28). « depot: » n'autorise qu'à déposer une demande de devis ;
// « alerte: » signe ce que WashBoard envoie. Calculées, jamais enregistrées : changer le numéro de version périme les anciennes.

const texteLiaison = (washerId: string, version: number) => `${washerId}:${version}`

export function cleDepot(washerId: string, version: number): string | null {
  const jeton = signer('depot', texteLiaison(washerId, version))
  return jeton ? `${washerId}.${jeton}` : null
}

export const jetonDepotValide = (washerId: string, version: number, jeton: string | null | undefined) => verifier('depot', texteLiaison(washerId, version), jeton)
export const secretAlerte = (washerId: string, version: number) => signer('alerte', texteLiaison(washerId, version))
