import type { SupabaseClient } from '@supabase/supabase-js'
import { evaluerCode, normaliserCode, type CodePromo } from '@/lib/codesPromo'
import { migrationEnAttente } from '@/lib/migrationEnAttente'
import { logger } from '@/lib/logger'

// Lecture et contrôle d'un code promo côté serveur (api/bookings et api/codes-promo/verifier) : UNE seule façon de décider
// si un code vaut, pour que l'aperçu montré au client et le prix enregistré ne divergent jamais.
// La table `codes_promo` n'est lisible que par le service_role : le filtre `washer_id` est la seule barrière entre laveurs.

export type CodeVerifie = { ok: true; remise: number; code: CodePromo } | { ok: false; raison: string }

const INDISPONIBLE = 'Impossible de vérifier ce code pour le moment. Réessayez dans un instant.'

export async function verifierCode(
  admin: SupabaseClient,
  options: { washerId: string; code: string; telephone: string; serviceId: string | null | undefined; prix: number; maintenant?: Date },
): Promise<CodeVerifie> {
  const saisi = normaliserCode(options.code)
  if (!saisi) return { ok: false, raison: 'Ce code n’existe pas.' }

  const { data, error } = await admin
    .from('codes_promo').select('id, code, type_remise, valeur, fin, service_ids, actif')
    .eq('washer_id', options.washerId).eq('code', saisi).maybeSingle()
  if (error) {
    // Table pas encore créée : comme un code inconnu (la réservation sans code doit continuer de marcher ailleurs).
    if (migrationEnAttente(error)) return { ok: false, raison: 'Ce code n’existe pas.' }
    logger.error('codes_promo.lecture_impossible', { washerId: options.washerId }, error)
    return { ok: false, raison: INDISPONIBLE }
  }
  const code = data ? ({ ...data, valeur: Number(data.valeur) } as CodePromo) : null

  // Déjà utilisé avec CE numéro de téléphone (forme canonique) : une réservation annulée libère le code.
  let dejaUtilise = false
  if (code) {
    const { count, error: errUsage } = await admin
      .from('bookings').select('id', { count: 'exact', head: true })
      .eq('washer_id', options.washerId).eq('code_promo_id', code.id).eq('client_phone', options.telephone).neq('status', 'cancelled')
    if (errUsage) {
      if (!migrationEnAttente(errUsage)) logger.error('codes_promo.usage_illisible', { washerId: options.washerId }, errUsage)
      return { ok: false, raison: INDISPONIBLE }
    }
    dejaUtilise = (count ?? 0) > 0
  }

  const verdict = evaluerCode(code, { maintenant: options.maintenant ?? new Date(), serviceId: options.serviceId, prix: options.prix, dejaUtilise })
  return verdict.ok && code ? { ok: true, remise: verdict.remise, code } : { ok: false, raison: verdict.ok ? 'Ce code n’existe pas.' : verdict.raison }
}
