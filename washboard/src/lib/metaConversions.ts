import { createHash } from 'crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
import { logger } from './logger'
import { migrationEnAttente } from './migrationEnAttente'
import { chiffresInternationaux, normalizePhone } from './phone'

// API Conversions de Meta : le serveur signale lui-même la réservation, un bloqueur de publicité ne peut pas l'arrêter.
//
// Rien ne part sans l'accord du visiteur : le navigateur n'envoie `meta_accord` que s'il a accepté le bandeau qui cite
// l'email et le téléphone (lib/consentement.ts). La clé d'accès du laveur vit dans une table à part, lisible par le
// serveur seulement : jamais dans `washers`, que plusieurs écrans relisent en entier.

const GRAPH = 'https://graph.facebook.com/v25.0'
const DELAI_MS = 8_000
export const TABLE_CLES = 'meta_conversions'

/** Accord envoyé avec la réservation. Une valeur mal formée est ignorée : elle ne doit jamais empêcher de réserver. */
export const AccordMetaSchema = z.object({
  /** Tiré au hasard dans le navigateur, le même que celui du pixel : Meta ne compte qu'une fois. */
  evenement: z.string().uuid(),
  fbp: z.string().max(100).regex(/^fb\.\d\.\d+\.\d+$/).optional().catch(undefined),
  fbc: z.string().max(600).regex(/^fb\.\d\.\d+\.[\w-]+$/).optional().catch(undefined),
}).optional().catch(undefined)
export type AccordMeta = NonNullable<z.infer<typeof AccordMetaSchema>>

export type EtatConversions = 'ok' | 'a_refaire'

export function cleConversionsValide(v: unknown): v is string {
  return typeof v === 'string' && /^[A-Za-z0-9_-]{40,600}$/.test(v)
}

const empreinte = (v: string) => createHash('sha256').update(v).digest('hex')
/** Règles de Meta : email sans espaces et en minuscules ; téléphone en chiffres, indicatif du pays compris. */
export const emailBrouille = (email: string | null | undefined) => {
  const v = email?.trim().toLowerCase()
  return v ? empreinte(v) : null
}
export const telephoneBrouille = (telephone: string | null | undefined) => {
  // Un numéro français est gardé en 06… : l'indicatif du pays (ou de l'outre-mer) est remis ici.
  const canonique = normalizePhone(telephone)
  return canonique ? empreinte(chiffresInternationaux(canonique)) : null
}

export type ReservationMeta = {
  accord: AccordMeta
  email: string | null | undefined
  telephone: string | null | undefined
  montant: number
  page: string
  ip: string | null
  navigateur: string | null
  quand?: Date
}

/** Les deux événements du pixel à cet instant (`Schedule`, `Purchase`), sous le même numéro. L'identifiant de la
 *  réservation, le nom et l'adresse du client ne partent jamais. */
export function evenementsReservation(r: ReservationMeta) {
  const em = emailBrouille(r.email), ph = telephoneBrouille(r.telephone)
  const commun = {
    event_time: Math.floor((r.quand ?? new Date()).getTime() / 1000),
    event_id: r.accord.evenement,
    action_source: 'website',
    event_source_url: r.page,
    user_data: {
      ...(em ? { em: [em] } : {}),
      ...(ph ? { ph: [ph] } : {}),
      ...(r.ip && r.ip !== 'unknown' ? { client_ip_address: r.ip } : {}),
      ...(r.navigateur ? { client_user_agent: r.navigateur.slice(0, 500) } : {}),
      ...(r.accord.fbp ? { fbp: r.accord.fbp } : {}),
      ...(r.accord.fbc ? { fbc: r.accord.fbc } : {}),
    },
  }
  return [
    { ...commun, event_name: 'Schedule' },
    { ...commun, event_name: 'Purchase', custom_data: { currency: 'EUR', value: r.montant > 0 ? r.montant : 0 } },
  ]
}

type Reponse = { ok: true } | { ok: false; code: number | null; sousCode: number | null; statut: number | null }

/** La clé part dans le corps, jamais dans l'adresse : une adresse se retrouve dans les journaux. */
async function appeler(pixelId: string, cle: string, data: unknown[]): Promise<Reponse> {
  try {
    const r = await fetch(`${GRAPH}/${pixelId}/events`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ access_token: cle, data }),
      signal: AbortSignal.timeout(DELAI_MS),
    })
    if (r.ok) return { ok: true }
    const e = ((await r.json().catch(() => null)) as { error?: { code?: number; error_subcode?: number } } | null)?.error
    return { ok: false, code: e?.code ?? null, sousCode: e?.error_subcode ?? null, statut: r.status }
  } catch {
    return { ok: false, code: null, sousCode: null, statut: null }
  }
}

/** Clé refusée, expirée, ou sans droit sur ce pixel. */
function cleRefusee(r: Reponse): boolean {
  if (r.ok) return false
  return r.code === 190 || r.code === 10 || r.code === 200 || (r.code === 100 && r.sousCode === 33)
}

/** Essaie la clé sans rien envoyer : une liste vide est refusée par Meta, mais seulement APRÈS le contrôle de la clé. */
export async function verifierCle(pixelId: string, cle: string): Promise<'ok' | 'refusee' | 'indisponible'> {
  const r = await appeler(pixelId, cle, [])
  if (r.ok) return 'ok'
  if (cleRefusee(r)) return 'refusee'
  return r.code === 100 ? 'ok' : 'indisponible'
}

/** Clé enregistrée ? `null` : aucune (ou table pas encore créée). Ne rend jamais la clé elle-même. */
export async function etatConversions(admin: SupabaseClient, washerId: string): Promise<EtatConversions | null> {
  const { data, error } = await admin.from(TABLE_CLES).select('etat').eq('washer_id', washerId).maybeSingle()
  if (error) {
    if (!migrationEnAttente(error)) logger.error('meta.conversions.etat.read_failed', { washerId }, error)
    return null
  }
  return (data?.etat as EtatConversions | undefined) ?? null
}

/** Signale une réservation à Meta. Ne lève jamais : la réservation est déjà enregistrée. */
export async function signalerReservation(admin: SupabaseClient, washerId: string, r: ReservationMeta): Promise<void> {
  const [{ data: cle, error }, { data: fiche }] = await Promise.all([
    admin.from(TABLE_CLES).select('jeton, etat').eq('washer_id', washerId).maybeSingle(),
    admin.from('washers').select('meta_pixel_id').eq('id', washerId).maybeSingle(),
  ])
  if (error) {
    if (!migrationEnAttente(error)) logger.error('meta.conversions.cle.read_failed', { washerId }, error)
    return
  }
  if (!cle?.jeton || cle.etat !== 'ok' || !fiche?.meta_pixel_id) return

  const retour = await appeler(fiche.meta_pixel_id, cle.jeton, evenementsReservation(r))
  if (retour.ok) return
  logger.warn('meta.conversions.envoi_refuse', { washerId, code: retour.code, sousCode: retour.sousCode, statut: retour.statut })
  if (cleRefusee(retour)) {
    // Le filtre sur la clé évite de marquer « à refaire » une clé remplacée entre-temps.
    const { error: errEtat } = await admin.from(TABLE_CLES).update({ etat: 'a_refaire' }).eq('washer_id', washerId).eq('jeton', cle.jeton)
    if (errEtat) logger.error('meta.conversions.etat.write_failed', { washerId }, errEtat)
  }
}
