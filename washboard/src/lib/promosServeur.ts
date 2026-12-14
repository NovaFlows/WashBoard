import type { SupabaseClient } from '@supabase/supabase-js'
import { toutesLesLignes } from '@/lib/supabase/toutesLesLignes'
import {
  choisirDestinataires, debutDuMois, PROMO_PAR_ENVOI_MAX, PROMO_PAR_MOIS_MAX,
  type AudiencePromo, type DestinatairePromo, type ReservationPromo,
} from '@/lib/promos'

// Lectures de l'envoi de promos (route `api/promos` et page `clients/promos`) : une seule façon de compter les
// destinataires, pour que l'aperçu affiché et l'envoi réel donnent le même chiffre. Client service_role : les tables
// `promos_envoyees` et `promos_desinscriptions` sont fermées à `authenticated`.

/** Adresses de cette liste qui figurent sur la liste de désinscription globale. Par paquets : le filtre part dans
 *  l'adresse de la requête, des milliers d'adresses la rendraient trop longue. */
async function adressesDesinscrites(admin: SupabaseClient, emails: string[]): Promise<Set<string>> {
  const refus = new Set<string>()
  for (let i = 0; i < emails.length; i += 100) {
    const { data, error } = await admin.from('promos_desinscriptions').select('email').in('email', emails.slice(i, i + 100))
    // Dans le doute, on n'envoie pas : une lecture impossible de la liste ne doit pas devenir « personne n'a refusé ».
    if (error) throw error
    for (const r of data ?? []) refus.add(String(r.email).toLowerCase())
  }
  return refus
}

export type PreparationPromo = {
  destinataires: DestinatairePromo[]
  /** E-mails promo déjà envoyés ce mois-ci par ce laveur. */
  envoyesCeMois: number
  /** Combien on peut en envoyer maintenant : plafond d'un envoi, borné par ce qui reste dans le mois. */
  possibles: number
}

export async function preparerPromo(
  admin: SupabaseClient,
  washerId: string,
  audience: AudiencePromo,
  moisInactifs: number | undefined,
  maintenant: Date = new Date(),
): Promise<PreparationPromo> {
  const reservations = await toutesLesLignes<ReservationPromo>(async (debut, fin) =>
    await admin.from('bookings')
      .select('client_name, client_email, client_phone, scheduled_at, status, id')
      .eq('washer_id', washerId)
      .order('id')
      .range(debut, fin))
  if (reservations.error) throw reservations.error
  // Une lecture tronquée donnerait une liste incomplète, donc un envoi partiel présenté comme complet.
  if (reservations.tronque) throw new Error('Lecture des réservations incomplète')

  const { data: refus, error: errRefus } = await admin
    .from('clients').select('cle').eq('washer_id', washerId).eq('ne_plus_contacter', true)
  if (errRefus) throw errRefus

  // Une première sélection (sans la liste globale) donne les adresses à vérifier, puis on la refait avec elle.
  const sansListe = choisirDestinataires(reservations.data, {
    audience, moisInactifs, maintenant,
    clesRefusees: new Set((refus ?? []).map(r => r.cle as string)), desinscrits: new Set(),
  })
  const desinscrits = await adressesDesinscrites(admin, sansListe.map(d => d.email))
  const destinataires = sansListe.filter(d => !desinscrits.has(d.email))

  const { data: envois, error: errEnvois } = await admin
    .from('promos_envoyees').select('nb_envoyes').eq('washer_id', washerId).gte('cree_le', debutDuMois(maintenant))
  if (errEnvois) throw errEnvois
  const envoyesCeMois = (envois ?? []).reduce((n, r) => n + Number(r.nb_envoyes ?? 0), 0)
  const possibles = Math.max(0, Math.min(PROMO_PAR_ENVOI_MAX, PROMO_PAR_MOIS_MAX - envoyesCeMois))
  return { destinataires, envoyesCeMois, possibles }
}
