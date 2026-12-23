import type { SupabaseClient } from '@supabase/supabase-js'
import { computeSetupProgress, type SetupProgress } from '@/lib/setupProgress'

// Où en est la configuration du compte de celui qui parle à Wash-E. Sans elle, à « qu'est-ce qu'il me reste à régler ? », il récitait la liste du guide
// comme si rien n'était fait, y compris à un laveur dont tout est en place (constaté par Alexandre le 2026-12-23).
//
// Même calcul que la carte « Configuration de votre compte » (lib/setupProgress.ts) : les deux ne peuvent pas se contredire.
// Ne sortent que des « fait / pas fait » : jamais l'adresse, le téléphone ni un jeton. C'est pourquoi ce bloc accompagne chaque question,
// sans filtre de mots : une question comme « pourquoi personne ne peut réserver ? » en a besoin aussi.

export function resumeEtatCompte(progress: SetupProgress): string {
  const faits = progress.items.filter(i => i.done).map(i => i.label)
  const lien = (i: SetupProgress['items'][number]) => `- [${i.label}](${i.hrefV2})`
  const essentiels = progress.missing.filter(i => i.essential)
  const facultatifs = progress.missing.filter(i => !i.essential)
  return [
    `Configuration à ${progress.percent} %.`,
    `Déjà fait : ${faits.length ? faits.join(' ; ') : 'rien'}.`,
    essentiels.length ? `Essentiel qui manque :\n${essentiels.map(lien).join('\n')}` : 'Essentiel : tout est fait, la page de réservation fonctionne.',
    facultatifs.length ? `Facultatif, pas activé :\n${facultatifs.map(lien).join('\n')}` : 'Facultatif : tout est activé.',
  ].join('\n')
}

type Laveur = { id: string } & Record<string, unknown>
const texte = (v: unknown) => (typeof v === 'string' ? v : null)

/** `washer.id` vient de la session : le client admin ignore la RLS, ce filtre est la seule barrière entre deux laveurs. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function chargerEtatCompte(admin: SupabaseClient<any, any, any>, washer: Laveur): Promise<string> {
  const [services, horaires] = await Promise.all([
    admin.from('services').select('id').eq('washer_id', washer.id).limit(1),
    admin.from('availabilities').select('id').eq('washer_id', washer.id).limit(1),
  ])
  // Une lecture en échec ne doit pas devenir « tu n'as pas de prestations ».
  if (services.error || horaires.error) throw new Error('Lecture de la configuration impossible')
  return resumeEtatCompte(computeSetupProgress({
    servicesCount: services.data?.length ?? 0,
    availabilitiesCount: horaires.data?.length ?? 0,
    baseAddress: texte(washer.base_address),
    phone: texte(washer.phone),
    logoUrl: texte(washer.logo_url),
    googleCalendarConnected: !!washer.google_refresh_token,
    reviewsEnabled: !!washer.review_enabled,
    followupEnabled: !!washer.followup_enabled,
    zoneEnabled: !!(washer.zone_config as { enabled?: boolean } | null | undefined)?.enabled,
    smartSlotEnabled: !!washer.smart_slot_enabled,
    welcomeMessage: texte(washer.welcome_message),
  }))
}

/** Les écrans que ce bloc peut citer : à ajouter aux liens autorisés dans la réponse. */
export const LIENS_ETAT_COMPTE: string[] = computeSetupProgress({
  servicesCount: 0, availabilitiesCount: 0, baseAddress: null, phone: null, logoUrl: null, googleCalendarConnected: false,
  reviewsEnabled: false, followupEnabled: false, zoneEnabled: false, smartSlotEnabled: false, welcomeMessage: null,
}).items.map(i => i.hrefV2)
