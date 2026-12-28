import { createHmac, randomUUID } from 'crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import { cleDepot, secretAlerte } from '@/lib/bookingToken'
import { urlPubliqueResolue } from '@/lib/googleReviews'
import { logger } from '@/lib/logger'
import { migrationEnAttente } from '@/lib/migrationEnAttente'
import { chiffresInternationaux } from '@/lib/phone'
import { SITE_URL_FALLBACK } from '@/lib/plan'
import type { EtatLiaison, EvenementAlerte } from '@/lib/liaison'

// Table `liaisons_externes` : une ligne par laveur qui relie ses outils. Lue et écrite par le serveur seulement.

export const TABLE_LIAISONS = 'liaisons_externes'

export type Liaison = {
  washer_id: string
  version: number
  reception: boolean
  derniere_demande: string | null
  adresse_alerte: string | null
  derniere_alerte: string | null
  derniere_alerte_ok: boolean | null
}

/** `null` : rien de relié, ou table pas encore créée. Une vraie panne remonte. */
export async function lireLiaison(admin: SupabaseClient, washerId: string): Promise<Liaison | null> {
  const { data, error } = await admin.from(TABLE_LIAISONS).select('*').eq('washer_id', washerId).maybeSingle()
  if (error && !migrationEnAttente(error)) throw error
  return error ? null : (data as Liaison | null)
}

export function etatPourEcran(l: Liaison | null): EtatLiaison {
  const cle = l?.reception ? cleDepot(l.washer_id, l.version) : null
  return {
    reception: !!cle,
    adresseDepot: cle ? `${SITE_URL_FALLBACK}/api/demandes-recues/${cle}` : null,
    derniereDemande: l?.derniere_demande ?? null,
    adresseAlerte: l?.adresse_alerte ?? null,
    secretAlerte: l?.adresse_alerte ? secretAlerte(l.washer_id, l.version) : null,
    derniereAlerte: l?.derniere_alerte ?? null,
    derniereAlerteOk: l?.derniere_alerte_ok ?? null,
  }
}

/** `https` seulement, et jamais une adresse interne : le serveur ne doit pas devenir un moyen d'atteindre ce qui est privé. */
export async function adresseAlerteValide(brut: unknown): Promise<string | null> {
  if (typeof brut !== 'string' || brut.length > 500) return null
  const url = brut.trim()
  return url.startsWith('https://') && await urlPubliqueResolue(url) ? url : null
}

const DELAI_MS = 6_000
const PAUSE_MS = 1_500

async function poster(url: string, corps: string, secret: string): Promise<boolean> {
  // Vérifiée à chaque envoi : un nom de domaine peut changer de destination après l'enregistrement.
  if (!await urlPubliqueResolue(url)) return false
  const horodatage = Math.floor(Date.now() / 1000).toString()
  try {
    const res = await fetch(url, {
      method: 'POST', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(DELAI_MS), body: corps,
      headers: {
        'Content-Type': 'application/json', 'User-Agent': 'WashBoard',
        'X-WashBoard-Horodatage': horodatage,
        'X-WashBoard-Signature': `sha256=${createHmac('sha256', secret).update(`${horodatage}.${corps}`).digest('hex')}`,
      },
    })
    await res.body?.cancel().catch(() => {})
    return res.ok
  } catch { return false }
}

/** Envoie, réessaie une fois, et retient le résultat pour l'écran du laveur. */
async function envoyer(admin: SupabaseClient, l: Liaison, evenement: EvenementAlerte, contenu: Record<string, unknown>): Promise<boolean> {
  const secret = secretAlerte(l.washer_id, l.version)
  if (!l.adresse_alerte || !secret) return false
  const corps = JSON.stringify({ id: randomUUID(), evenement, envoye_le: new Date().toISOString(), ...contenu })
  let ok = await poster(l.adresse_alerte, corps, secret)
  if (!ok) {
    await new Promise(r => setTimeout(r, PAUSE_MS))
    ok = await poster(l.adresse_alerte, corps, secret)
  }
  const { error } = await admin.from(TABLE_LIAISONS).update({ derniere_alerte: new Date().toISOString(), derniere_alerte_ok: ok }).eq('washer_id', l.washer_id)
  if (error) logger.error('liaison.alerte.trace_failed', { washerId: l.washer_id }, error)
  if (!ok) logger.warn('liaison.alerte.non_recue', { washerId: l.washer_id, evenement })
  return ok
}

const EXEMPLE = {
  reservation: { id: '00000000-0000-4000-8000-000000000000', debut: '2027-01-15T13:00:00.000Z', prestation: 'Lavage complet', prix: 80, adresse: '1 rue des Lilas, 95000 Cergy' },
  client: { nom: 'Camille Durand', telephone: '+33600000000', email: 'camille@exemple.fr' },
  reference_demande: 'exemple-123',
}
export const envoyerEssai = (admin: SupabaseClient, l: Liaison) => envoyer(admin, l, 'essai', EXEMPLE)

export type ReservationAlerte = {
  id: string; debut: string; prestation: string; prix: number | null; adresse: string | null
  nom: string; telephone: string | null; email: string | null
}

/** Prévient l'outil du laveur, s'il en a relié un. N'échoue jamais : une réservation ne dépend pas d'un outil extérieur. */
export async function prevenirOutil(admin: SupabaseClient, washerId: string, evenement: 'reservation.creee' | 'reservation.annulee', r: ReservationAlerte): Promise<void> {
  try {
    const l = await lireLiaison(admin, washerId)
    if (!l?.adresse_alerte) return
    await envoyer(admin, l, evenement, {
      reservation: { id: r.id, debut: r.debut, prestation: r.prestation, prix: r.prix, adresse: r.adresse },
      client: { nom: r.nom, telephone: r.telephone ? `+${chiffresInternationaux(r.telephone)}` : null, email: r.email || null },
      reference_demande: await referenceDuClient(admin, washerId, r),
    })
  } catch (e) {
    logger.error('liaison.alerte.failed', { washerId, evenement, bookingId: r.id }, e)
  }
}

/** La référence donnée par l'outil du laveur quand il a déposé la demande de ce client : il le retrouve sans comparer des numéros. */
async function referenceDuClient(admin: SupabaseClient, washerId: string, r: ReservationAlerte): Promise<string | null> {
  for (const [colonne, valeur] of [['telephone', r.telephone], ['email', r.email?.toLowerCase()]] as const) {
    if (!valeur) continue
    const { data, error } = await admin.from('demandes_devis').select('reference_externe').eq('washer_id', washerId).eq(colonne, valeur)
      .not('reference_externe', 'is', null).order('created_at', { ascending: false }).limit(1).maybeSingle()
    if (error) { logger.error('liaison.reference.read_failed', { washerId }, error); return null }
    if (data) return (data as { reference_externe: string }).reference_externe
  }
  return null
}
