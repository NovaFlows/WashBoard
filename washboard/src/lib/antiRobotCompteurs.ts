import { createHmac } from 'crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import { logger } from '@/lib/logger'
import { cleFidelite, numeroStable } from '@/lib/fidelite'

// Compteurs anti-robots de la réservation publique, partagés entre serveurs (en base).
// Actifs seulement avec ANTIROBOT_COMPTEURS=actif (mis en Production uniquement) : la CI,
// les aperçus et le poste de dev partagent la même base et ne doivent pas être comptés.
// Une panne de comptage laisse passer la réservation.

export const MAX_EN_ATTENTE = 10
export const MAX_EN_ATTENTE_PRO = 30
export const MAX_CLIENTS_PAR_IP = 6
export const FENETRE_IP_MS = 60 * 60_000
export const TABLE_PASSAGES = 'antirobot_passages'

type Env = Record<string, string | undefined>

export function compteursActifs(env: Env = process.env): boolean {
  return env.ANTIROBOT_COMPTEURS === 'actif'
}

// Ni adresse IP ni coordonnées en clair dans la table : une empreinte non réversible.
function empreinte(valeur: string, env: Env): string | null {
  const secret = env.SUPABASE_SERVICE_ROLE_KEY
  return secret ? createHmac('sha256', secret).update(`compteur:${valeur}`).digest('hex').slice(0, 32) : null
}

type LigneReservation = { id: string; client_email: string | null; client_phone: string | null }

/** Réservations en attente de ce client chez ce laveur (même email OU même téléphone). null = lecture impossible. */
export async function demandesEnAttente(admin: SupabaseClient, washerId: string, email: string, telephone: string): Promise<number | null> {
  const mail = email.trim().toLowerCase()
  const tel = numeroStable(telephone)
  const base = () => admin.from('bookings').select('id, client_email, client_phone').eq('washer_id', washerId).eq('status', 'pending')
  const requetes = []
  if (mail) requetes.push(base().ilike('client_email', mail).limit(500))
  // Même recherche que la carte de fidélité : les 6 derniers chiffres, quoi qu'il y ait entre eux.
  if (tel) requetes.push(base().ilike('client_phone', `%${tel.slice(-6).split('').join('%')}`).limit(500))
  if (requetes.length === 0) return 0

  const ids = new Set<string>()
  for (const { data, error } of await Promise.all(requetes)) {
    if (error) {
      logger.error('antirobot.compteur_client.read_failed', { washerId }, error)
      return null
    }
    for (const r of (data ?? []) as LigneReservation[]) {
      if ((mail && r.client_email?.trim().toLowerCase() === mail) || (tel && numeroStable(r.client_phone) === tel)) ids.add(r.id)
    }
  }
  return ids.size
}

/** Note le passage et dit si cette connexion a déjà envoyé des demandes pour trop de clients différents. */
export async function tropDeClientsDepuisIp(
  admin: SupabaseClient, washerId: string, ipEmpreinte: string, clientEmpreinte: string, maintenant: number,
): Promise<boolean> {
  const { data, error } = await admin.from(TABLE_PASSAGES)
    .select('client_empreinte')
    .eq('washer_id', washerId)
    .eq('ip_empreinte', ipEmpreinte)
    .gte('cree_le', new Date(maintenant - FENETRE_IP_MS).toISOString())
    .limit(500)
  if (error) {
    logger.error('antirobot.compteur_ip.read_failed', { washerId }, error)
    return false
  }
  const clients = new Set(((data ?? []) as { client_empreinte: string }[]).map(l => l.client_empreinte))
  // Le même client qui réessaie n'est jamais bloqué par cette règle.
  if (!clients.has(clientEmpreinte) && clients.size >= MAX_CLIENTS_PAR_IP) return true

  const { error: errEcriture } = await admin.from(TABLE_PASSAGES)
    .insert({ washer_id: washerId, ip_empreinte: ipEmpreinte, client_empreinte: clientEmpreinte })
  if (errEcriture) logger.error('antirobot.compteur_ip.write_failed', { washerId }, errEcriture)
  return false
}

export type DemandeReservation = {
  washerId: string
  email: string
  telephone: string
  professionnel: boolean
  ip: string
}

export type RefusCompteur = { regle: 'client'; enAttente: number } | { regle: 'ip' }

export async function refusCompteurs(
  admin: SupabaseClient, demande: DemandeReservation, env: Env = process.env, maintenant: number = Date.now(),
): Promise<RefusCompteur | null> {
  if (!compteursActifs(env)) return null
  const { washerId } = demande
  try {
    const enAttente = await demandesEnAttente(admin, washerId, demande.email, demande.telephone)
    const max = demande.professionnel ? MAX_EN_ATTENTE_PRO : MAX_EN_ATTENTE
    if (enAttente !== null && enAttente >= max) {
      logger.warn('antirobot.compteur_client', { washerId, enAttente, max })
      return { regle: 'client', enAttente }
    }

    if (demande.ip && demande.ip !== 'unknown') {
      const ipEmpreinte = empreinte(`ip:${demande.ip}`, env)
      const clientEmpreinte = empreinte(`client:${cleFidelite(demande.email, demande.telephone)}`, env)
      if (ipEmpreinte && clientEmpreinte && await tropDeClientsDepuisIp(admin, washerId, ipEmpreinte, clientEmpreinte, maintenant)) {
        logger.warn('antirobot.compteur_ip', { washerId, max: MAX_CLIENTS_PAR_IP })
        return { regle: 'ip' }
      }
    }
  } catch (e) {
    logger.error('antirobot.compteurs.failed', { washerId }, e)
  }
  return null
}

export const MESSAGES_COMPTEURS = {
  clientAvecTel: 'Vous avez déjà {n} demandes en attente chez ce prestataire. Attendez sa réponse ou contactez-le au {telephone}.',
  clientSansTel: 'Vous avez déjà {n} demandes en attente chez ce prestataire. Attendez sa réponse avant d’en envoyer une autre.',
  ipAvecTel: 'Trop de demandes de réservation depuis cette connexion. Réessayez dans une heure ou contactez le prestataire au {telephone}.',
  ipSansTel: 'Trop de demandes de réservation depuis cette connexion. Réessayez dans une heure.',
} as const

export function messageCompteur(refus: RefusCompteur, telephoneLaveur: string | null | undefined): { phrase: string; variables: Record<string, string | number> } {
  const telephone = telephoneLaveur?.trim() ?? ''
  if (refus.regle === 'client') {
    return { phrase: telephone ? MESSAGES_COMPTEURS.clientAvecTel : MESSAGES_COMPTEURS.clientSansTel, variables: { n: refus.enAttente, telephone } }
  }
  return { phrase: telephone ? MESSAGES_COMPTEURS.ipAvecTel : MESSAGES_COMPTEURS.ipSansTel, variables: { telephone } }
}
