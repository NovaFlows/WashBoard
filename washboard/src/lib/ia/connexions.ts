import type { SupabaseClient } from '@supabase/supabase-js'
import { logger } from '@/lib/logger'
import { migrationEnAttente } from '@/lib/migrationEnAttente'
import {
  DUREE_ACCES_S, DUREE_CODE_MS, INACTIVITE_MAX_MS, TOLERANCE_RENOUVELLEMENT_MS, defiRespecte, empreinte, nouveauJeton, type DemandeAutorisation,
} from './regles'
import type { ConnexionIA, ServiceIA } from './services'

// Table `connexions_ia` : une ligne par assistant relié. Lue et écrite par le serveur seulement (aucun droit pour `anon` ni `authenticated`).

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Admin = SupabaseClient<any, any, any>
const T = 'connexions_ia'

export type JetonsEmis = { access_token: string; refresh_token: string; token_type: 'Bearer'; expires_in: number; scope: string }
export const PORTEE = 'washboard'

function jetonsNeufs(maintenant: number) {
  const acces = nouveauJeton('wba'), renouvellement = nouveauJeton('wbr')
  return {
    reponse: { access_token: acces, refresh_token: renouvellement, token_type: 'Bearer', expires_in: DUREE_ACCES_S, scope: PORTEE } as JetonsEmis,
    colonnes: { acces_hash: empreinte(acces), acces_expire_le: new Date(maintenant + DUREE_ACCES_S * 1000).toISOString(), renouvellement_hash: empreinte(renouvellement) },
  }
}

export async function creerCode(admin: Admin, a: { washerId: string; userId: string; demande: DemandeAutorisation; peutModifier: boolean }, maintenant = Date.now()): Promise<string> {
  const code = nouveauJeton('wbc')
  const { error } = await admin.from(T).insert({
    washer_id: a.washerId, user_id: a.userId, service: a.demande.service, peut_modifier: a.peutModifier,
    client_hash: empreinte(a.demande.clientId), adresse_retour: a.demande.adresseRetour,
    code_hash: empreinte(code), code_defi: a.demande.defi, code_expire_le: new Date(maintenant + DUREE_CODE_MS).toISOString(),
  })
  if (error) throw error
  return code
}

/** `null` : code inconnu, déjà servi, expiré, ou présenté par un autre que celui qui l'a demandé. */
export async function echangerCode(admin: Admin, a: { code: string; clientId: string; adresseRetour: string; verificateur: unknown }, maintenant = Date.now()): Promise<JetonsEmis | null> {
  const { data: c, error } = await admin.from(T).select('id, washer_id, service, client_hash, adresse_retour, code_defi, code_expire_le, code_servi_le, revoquee_le').eq('code_hash', empreinte(a.code)).maybeSingle()
  if (error) throw error
  if (!c || c.revoquee_le) return null
  if (c.code_servi_le) {
    // Un code présenté deux fois a pu être volé : la connexion qu'il a ouverte est coupée.
    logger.warn('ia.code_rejoue', { washerId: c.washer_id })
    const { error: e } = await admin.from(T).update({ revoquee_le: new Date(maintenant).toISOString() }).eq('id', c.id)
    if (e) throw e
    return null
  }
  if (new Date(c.code_expire_le).getTime() < maintenant || c.client_hash !== empreinte(a.clientId) || c.adresse_retour !== a.adresseRetour || !defiRespecte(a.verificateur, c.code_defi)) return null
  const { reponse, colonnes } = jetonsNeufs(maintenant)
  const { data: pris, error: e2 } = await admin.from(T).update({ ...colonnes, code_servi_le: new Date(maintenant).toISOString() }).eq('id', c.id).is('code_servi_le', null).is('revoquee_le', null).select('id')
  if (e2) throw e2
  if (!pris?.length) return null
  // Une seule connexion par service : relier de nouveau remplace l'ancienne.
  const { error: e3 } = await admin.from(T).update({ revoquee_le: new Date(maintenant).toISOString() }).eq('washer_id', c.washer_id).eq('service', c.service).neq('id', c.id).is('revoquee_le', null)
  if (e3) logger.error('ia.anciennes_connexions', { washerId: c.washer_id }, e3)
  return reponse
}

export async function renouveler(admin: Admin, a: { jeton: string; clientId: string }, maintenant = Date.now()): Promise<JetonsEmis | null> {
  const h = empreinte(a.jeton)
  const champs = 'id, client_hash, cree_le, utilisee_le, renouvele_le, renouvellement_hash'
  const lire = (colonne: string) => admin.from(T).select(champs).eq(colonne, h).is('revoquee_le', null).maybeSingle()
  let { data: c, error } = await lire('renouvellement_hash')
  if (error) throw error
  if (!c) {
    ;({ data: c, error } = await lire('renouvellement_precedent'))
    if (error) throw error
    if (!c || maintenant - new Date(c.renouvele_le ?? 0).getTime() > TOLERANCE_RENOUVELLEMENT_MS) return null
  }
  if (c.client_hash !== empreinte(a.clientId)) return null
  if (maintenant - new Date(c.utilisee_le ?? c.cree_le).getTime() > INACTIVITE_MAX_MS) return null
  const { reponse, colonnes } = jetonsNeufs(maintenant)
  const { data: pris, error: e2 } = await admin.from(T)
    .update({ ...colonnes, renouvellement_precedent: h, renouvele_le: new Date(maintenant).toISOString() })
    .eq('id', c.id).eq('renouvellement_hash', c.renouvellement_hash).is('revoquee_le', null).select('id')
  if (e2) throw e2
  return pris?.length ? reponse : null
}

/** `cree_le` : la date de l'accord, qui décide des gestes « terrain » (`terrainPourConnexion`). */
export type Porteur = { id: string; washer_id: string; user_id: string; service: ServiceIA; peut_modifier: boolean; cree_le: string }

export async function porteurDuJeton(admin: Admin, entete: string | null, maintenant = Date.now()): Promise<Porteur | null> {
  const jeton = /^Bearer (wba_[\w-]{43})$/i.exec(entete ?? '')?.[1]
  if (!jeton) return null
  const { data: c, error } = await admin.from(T).select('id, washer_id, user_id, service, peut_modifier, cree_le, acces_expire_le, utilisee_le').eq('acces_hash', empreinte(jeton)).is('revoquee_le', null).maybeSingle()
  if (error) throw error
  if (!c || new Date(c.acces_expire_le).getTime() < maintenant) return null
  if (!c.utilisee_le || maintenant - new Date(c.utilisee_le).getTime() > 60_000) {
    const { error: e } = await admin.from(T).update({ utilisee_le: new Date(maintenant).toISOString() }).eq('id', c.id)
    if (e) logger.warn('ia.usage_non_note', { washerId: c.washer_id }, e)
  }
  return c as Porteur
}

export async function listerConnexions(admin: Admin, washerId: string): Promise<ConnexionIA[]> {
  const { data, error } = await admin.from(T).select('id, service, peut_modifier, cree_le, utilisee_le').eq('washer_id', washerId).not('code_servi_le', 'is', null).is('revoquee_le', null).order('cree_le')
  if (error) {
    if (migrationEnAttente(error)) return []
    throw error
  }
  return (data ?? []).map(c => ({ id: c.id, service: c.service, peutModifier: c.peut_modifier, creeLe: c.cree_le, utiliseeLe: c.utilisee_le }))
}

export async function couperConnexion(admin: Admin, washerId: string, id: string): Promise<void> {
  const { error } = await admin.from(T).update({ revoquee_le: new Date().toISOString() }).eq('id', id).eq('washer_id', washerId)
  if (error) throw error
}
