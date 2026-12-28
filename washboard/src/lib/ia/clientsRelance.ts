import { clientsARelancer } from '@/lib/clientsARelancer'
import { cleClient } from '@/lib/clientProfile'
import { DELAI_RELANCE_DEFAUT_JOURS, type RdvMessage } from '@/lib/messagesAutomatiques'
import { quotaReservations } from '@/lib/plan'
import { masquerVerrouillees, seuilsVerrouillage } from '@/lib/reservationsVerrouillees'
import { toutesLesLignes } from '@/lib/supabase/toutesLesLignes'
import { nomPrestation, prenomDe } from '@/lib/washE/donneesLaveur'
import type { ContexteIA, Rdv } from './socle'

// La liste « Clients › À relancer » pour l'assistant : même calcul que l'écran (lib/clientsARelancer.ts), le PRÉNOM seulement.
const MAX = 30
const COLONNES = 'id, client_name, client_email, client_phone, scheduled_at, created_at, saisie_par_laveur, facture_numero, status, followup_sent_at, vehicles_detail, selected_addons, services(name)'

export async function lireClientsARelancer(ctx: ContexteIA) {
  const [{ data, error }, clients, seuils] = await Promise.all([
    toutesLesLignes((a, b) => ctx.admin.from('bookings').select(COLONNES).eq('washer_id', ctx.washer.id).order('scheduled_at', { ascending: false }).order('id').range(a, b)),
    ctx.admin.from('clients').select('cle, ne_plus_contacter, masque_le').eq('washer_id', ctx.washer.id),
    seuilsVerrouillage(ctx.admin, ctx.washer, quotaReservations(ctx.washer as never)),
  ])
  // Sans la liste des « ne plus contacter », on ne propose personne.
  if (error || clients.error) throw new Error('Lecture des clients impossible')
  const rdvs = (masquerVerrouillees((data ?? []) as unknown as (Rdv & { created_at?: string | null })[], seuils) as Rdv[]).filter(b => !b.verrouillee)
  const fiches = (clients.data ?? []) as { cle: string; ne_plus_contacter: boolean | null; masque_le: string | null }[]
  const ecartes = new Set(fiches.filter(c => c.ne_plus_contacter || c.masque_le).map(c => c.cle))
  const w = ctx.washer as Record<string, unknown>
  const lignes = clientsARelancer(rdvs as unknown as RdvMessage[], {
    followup_enabled: !!w.followup_enabled, followup_delay_days: Number(w.followup_delay_days) || DELAI_RELANCE_DEFAUT_JOURS, followup_message: (w.followup_message as string | null) ?? null,
  } as never, [], ctx.maintenant).filter(l => !ecartes.has(l.cle))
  return {
    total: lignes.length,
    clients: lignes.slice(0, MAX).map(l => {
      const dernier = rdvs.find(b => cleClient(b.client_email, b.client_phone) === l.cle && new Date(b.scheduled_at).getTime() <= ctx.maintenant && b.status !== 'cancelled')
      return { client: prenomDe(dernier?.client_name) || 'client', derniere_prestation: dernier ? nomPrestation(dernier as never) : null, jours_depuis: l.jours, relance: l.statut }
    }),
  }
}
