import { createAdminClient } from '@/lib/supabase/admin'
import { rateLimit, cleanupRateLimit, clientIp } from '@/lib/rateLimit'
import { logger } from '@/lib/logger'
import { resoudreLieu } from '@/lib/demandesAbandonneesLieu'
import { demandesAbandonneesActives, contactRetenu } from '@/lib/demandesAbandonnees'
import { BrouillonSchema } from '@/lib/demandesAbandonneesSchema'

// Réception du « brouillon » d'une réservation : le visiteur de la page publique a tapé ses coordonnées. On le garde
// pour que le laveur (offre Pro) puisse le rappeler s'il ne finit pas. Anonyme et sans compte : ouvert à tous, donc
// limité par session et par adresse, et sans jamais gêner la réservation (réponse 204 quoi qu'il arrive).
//
// Garde-fous de minimisation : rien n'est stocké si le laveur n'a pas l'offre, si le visiteur n'a donné ni numéro ni
// e-mail valide, ou s'il a déjà été marqué « ne plus relancer » par ce laveur.

const SESSION_LIMIT = 40
const SESSION_WINDOW_MS = 30 * 60 * 1000
const IP_LIMIT = 600
const IP_WINDOW_MS = 10 * 60 * 1000

/** Une réservation de moins de 7 jours (non annulée) dispense le contact de la liste des prospects. */
const JOURS_DEJA_RESERVE = 7

const nul = () => new Response(null, { status: 204 })

export async function POST(req: Request) {
  cleanupRateLimit()
  if (!rateLimit(`brouillon-ip:${clientIp(req)}`, IP_LIMIT, IP_WINDOW_MS).ok) return nul()

  let parsed
  try { parsed = BrouillonSchema.safeParse(await req.json()) } catch { return nul() }
  if (!parsed.success) return nul()
  const b = parsed.data
  if (!rateLimit(`brouillon-sid:${b.session_id}`, SESSION_LIMIT, SESSION_WINDOW_MS).ok) return nul()

  const admin = createAdminClient()
  const { data: washer } = await admin.from('washers').select('*').eq('id', b.washer_id).maybeSingle()
  if (!washer || !demandesAbandonneesActives(washer)) return nul()

  const contact = contactRetenu(b)
  if (!contact) return nul()

  // Déjà marqué « ne plus relancer » par ce laveur : on ne le recrée pas.
  const filtres = [
    contact.telephone ? `client_phone.eq.${contact.telephone}` : null,
    contact.email ? `client_email.eq.${contact.email}` : null,
  ].filter(Boolean).join(',')
  const { data: ignore, error: errIgnore } = await admin
    .from('demandes_abandonnees').select('id').eq('washer_id', b.washer_id).eq('statut', 'ignoree').or(filtres).limit(1)
  if (errIgnore) {
    // Table pas encore créée (SQL à passer) : on n'insiste pas, ce n'est que du suivi.
    logger.warn('demandes.brouillon.lecture_impossible', { washerId: b.washer_id }, errIgnore)
    return nul()
  }
  if (ignore && ignore.length > 0) return nul()

  // A déjà réservé (même téléphone ou même e-mail, réservation non annulée des 7 derniers jours) : ce n'est pas un
  // contact perdu, on ne l'ajoute pas à la liste à rappeler. En cas d'erreur de lecture, on garde la demande.
  const depuis = new Date(Date.now() - JOURS_DEJA_RESERVE * 24 * 60 * 60_000).toISOString()
  const { data: reservations, error: errResa } = await admin
    .from('bookings').select('id').eq('washer_id', b.washer_id).neq('status', 'cancelled').gte('created_at', depuis).or(filtres).limit(1)
  if (!errResa && reservations && reservations.length > 0) return nul()

  // La prestation doit appartenir à ce laveur : l'identifiant vient du navigateur.
  let serviceId: string | null = null
  if (b.service_id) {
    const { data: s } = await admin.from('services').select('id').eq('id', b.service_id).eq('washer_id', b.washer_id).maybeSingle()
    serviceId = s?.id ?? null
  }
  const date = b.scheduled_at ? new Date(b.scheduled_at) : null

  const ligne = {
    washer_id: b.washer_id,
    session_id: b.session_id,
    client_name: contact.nom,
    client_email: contact.email,
    client_phone: contact.telephone,
    service_id: serviceId,
    scheduled_at: date && !Number.isNaN(date.getTime()) ? date.toISOString() : null,
    updated_at: new Date().toISOString(),
  }
  const options = { onConflict: 'washer_id,session_id' }
  // Ville et département : lus dans l'adresse saisie (jamais gardée) ; les anciennes pages envoyaient déjà la ville seule.
  const lieu = await resoudreLieu(b.adresse, { ville: b.ville?.trim() || null, departement: b.departement?.trim() || null })
  let { error } = await admin.from('demandes_abandonnees').upsert({ ...ligne, ville: lieu.ville, departement: lieu.departement }, options)
  // Colonnes `ville` / `departement` pas encore créées (SQL à passer) : on garde la demande sans le lieu plutôt que de la perdre.
  if (error && (error.code === '42703' || error.code === 'PGRST204')) {
    ({ error } = await admin.from('demandes_abandonnees').upsert(ligne, options))
  }
  if (error) logger.warn('demandes.brouillon.enregistrement_impossible', { washerId: b.washer_id }, error)
  return nul()
}
