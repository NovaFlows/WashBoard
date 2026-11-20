import type { SupabaseClient } from '@supabase/supabase-js'
import { createCalendarEvent, patchCalendarEvent, deleteCalendarEvent } from './google-calendar'
import { debutDuRdv, finDuRdv, type RdvPlage } from './occupationLaveur'
import { logger } from './logger'

// Google Agenda de chaque employé (offre Business). L'employé relie SON compte Google depuis son agenda
// (/employe) ; le jeton est rangé sur sa ligne `washer_members` (table fermée au public, serveur seulement).
// Quand le manager lui attribue un rendez-vous CONFIRMÉ, l'événement est créé dans SON agenda Google ; il est
// déplacé si le rendez-vous change d'horaire, supprimé s'il est annulé ou réattribué.
//
// Rien ici ne doit jamais bloquer l'attribution ou le changement de statut : toute panne Google est tracée et
// avalée. Colonnes `washer_members.google_refresh_token` et `bookings.member_google_event_id` : absentes tant que
// le SQL n'est pas passé, tout reste alors inerte (codes 42703 / 42P01 ignorés).

const ABSENT = new Set(['42703', '42P01', 'PGRST205'])

type Admin = SupabaseClient

export type RdvAgenda = Omit<RdvPlage, 'services'> & {
  id: string
  status?: string | null
  client_name?: string | null
  client_phone?: string | null
  address?: string | null
  assigned_member_id?: string | null
  member_google_event_id?: string | null
  services?: { name?: string; duration_minutes: number } | { name?: string; duration_minutes: number }[] | null
}

function nomPrestation(s: RdvAgenda['services']): string {
  const unique = Array.isArray(s) ? s[0] : s
  return unique?.name ?? 'Lavage'
}

/** L'événement posé dans l'agenda de l'employé : ce qu'il lui faut pour y aller, ni prix ni e-mail du client. */
export function evenementPourMembre(b: RdvAgenda) {
  return {
    summary: `🚗 ${nomPrestation(b.services)} — ${b.client_name ?? ''}`.trim(),
    description: [b.client_name ? `Client : ${b.client_name}` : null, b.client_phone ? `Tél : ${b.client_phone}` : null]
      .filter(Boolean).join('\n') || undefined,
    location: b.address ?? undefined,
    startIso: new Date(debutDuRdv(b)).toISOString(),
    endIso: new Date(finDuRdv(b)).toISOString(),
  }
}

/** Jeton Google de l'employé, `null` s'il n'a pas relié son agenda (ou si la colonne n'existe pas encore). */
export async function jetonDuMembre(admin: Admin, membreId: string): Promise<string | null> {
  const { data, error } = await admin.from('washer_members').select('google_refresh_token').eq('id', membreId).maybeSingle()
  if (error) {
    if (!ABSENT.has(error.code ?? '')) logger.error('agenda_employe.jeton.lecture', { membreId }, error)
    return null
  }
  return (data as { google_refresh_token?: string | null } | null)?.google_refresh_token ?? null
}

/** Efface le jeton d'un employé dont Google a révoqué l'accès : l'écran repasse sur « Connecter ». */
async function oublierJeton(admin: Admin, membreId: string): Promise<void> {
  const { error } = await admin.from('washer_members').update({ google_refresh_token: null }).eq('id', membreId)
  if (error) logger.error('agenda_employe.jeton.effacement', { membreId }, error)
  else logger.warn('agenda_employe.jeton.efface', { membreId })
}

async function ecrireIdEvenement(admin: Admin, rdvId: string, washerId: string, eventId: string | null): Promise<void> {
  const { error } = await admin.from('bookings').update({ member_google_event_id: eventId }).eq('id', rdvId).eq('washer_id', washerId)
  if (error && !ABSENT.has(error.code ?? '')) logger.error('agenda_employe.evenement.ecriture', { rdvId }, error)
}

/** Lit l'identifiant d'événement et l'état d'un rendez-vous (filtré sur l'entreprise). `null` si illisible. */
async function lireRdv(admin: Admin, washerId: string, rdvId: string): Promise<RdvAgenda | null> {
  const { data, error } = await admin
    .from('bookings')
    .select('id, status, client_name, client_phone, address, scheduled_at, ends_at, vehicle_count, selected_addons, assigned_member_id, member_google_event_id, services(name, duration_minutes)')
    .eq('id', rdvId).eq('washer_id', washerId).maybeSingle()
  if (error) {
    if (!ABSENT.has(error.code ?? '')) logger.error('agenda_employe.rdv.lecture', { rdvId }, error)
    return null
  }
  return (data as unknown as RdvAgenda | null) ?? null
}

/** Supprime l'événement de l'agenda de l'employé `membreId` (s'il y en a un) et oublie son identifiant. */
async function supprimerEvenement(admin: Admin, washerId: string, rdv: RdvAgenda, membreId: string): Promise<void> {
  if (!rdv.member_google_event_id) return
  const jeton = await jetonDuMembre(admin, membreId)
  if (jeton) await deleteCalendarEvent(jeton, rdv.member_google_event_id)
  await ecrireIdEvenement(admin, rdv.id, washerId, null)
}

/**
 * Après une attribution : retire l'événement de l'ancien laveur, crée celui du nouveau (rendez-vous confirmé
 * seulement). Ne lève jamais.
 */
export async function synchroniserAttribution(
  admin: Admin, washerId: string, rdvId: string, ancienMembreId: string | null, nouveauMembreId: string | null,
): Promise<void> {
  try {
    if (ancienMembreId === nouveauMembreId) return
    const rdv = await lireRdv(admin, washerId, rdvId)
    if (!rdv) return
    if (ancienMembreId) await supprimerEvenement(admin, washerId, rdv, ancienMembreId)
    if (!nouveauMembreId || rdv.status !== 'confirmed') return
    const jeton = await jetonDuMembre(admin, nouveauMembreId)
    if (!jeton) return
    const eventId = await createCalendarEvent(jeton, evenementPourMembre(rdv), undefined, () => oublierJeton(admin, nouveauMembreId))
    if (eventId) await ecrireIdEvenement(admin, rdvId, washerId, eventId)
  } catch (e) {
    logger.error('agenda_employe.attribution', { rdvId }, e)
  }
}

/** Le rendez-vous vient d'être confirmé : si un laveur lui est attribué, son événement est créé. Ne lève jamais. */
export async function evenementApresConfirmation(admin: Admin, washerId: string, rdvId: string): Promise<void> {
  try {
    const rdv = await lireRdv(admin, washerId, rdvId)
    if (!rdv?.assigned_member_id || rdv.member_google_event_id) return
    const jeton = await jetonDuMembre(admin, rdv.assigned_member_id)
    if (!jeton) return
    const membreId = rdv.assigned_member_id
    const eventId = await createCalendarEvent(jeton, evenementPourMembre(rdv), undefined, () => oublierJeton(admin, membreId))
    if (eventId) await ecrireIdEvenement(admin, rdvId, washerId, eventId)
  } catch (e) {
    logger.error('agenda_employe.confirmation', { rdvId }, e)
  }
}

/** Le rendez-vous est annulé : l'événement disparaît de l'agenda de l'employé. Ne lève jamais. */
export async function evenementApresAnnulation(admin: Admin, washerId: string, rdvId: string): Promise<void> {
  try {
    const rdv = await lireRdv(admin, washerId, rdvId)
    if (!rdv?.assigned_member_id) return
    await supprimerEvenement(admin, washerId, rdv, rdv.assigned_member_id)
  } catch (e) {
    logger.error('agenda_employe.annulation', { rdvId }, e)
  }
}

/** Le rendez-vous change d'horaire : l'événement de l'employé suit. Ne lève jamais. */
export async function evenementApresDeplacement(admin: Admin, washerId: string, rdvId: string, debutIso: string, finIso: string): Promise<void> {
  try {
    const rdv = await lireRdv(admin, washerId, rdvId)
    if (!rdv?.assigned_member_id || !rdv.member_google_event_id) return
    const jeton = await jetonDuMembre(admin, rdv.assigned_member_id)
    if (jeton) await patchCalendarEvent(jeton, rdv.member_google_event_id, { startIso: debutIso, endIso: finIso })
  } catch (e) {
    logger.error('agenda_employe.deplacement', { rdvId }, e)
  }
}
