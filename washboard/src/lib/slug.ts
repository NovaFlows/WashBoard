// Le lien public de réservation (`washers.slug`) : sa fabrication à partir d'un
// nom, son format accepté et son unicité. Une seule définition, partagée par
// l'inscription, la modification du profil (`PATCH /api/washer`), l'écran
// « Mes liens » et l'onboarding — sans quoi les règles finiraient par diverger.

import type { SupabaseClient } from '@supabase/supabase-js'

/** Nom d'entreprise → base de lien (« Kooki Clean » → « kooki-clean »). */
export function generateSlug(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40)
}

/** 3 à 40 caractères, minuscules, chiffres et tirets, jamais de tiret au début ni à la fin. */
const FORMAT_SLUG = /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])?$/

export const PHRASE_SLUG_INVALIDE =
  '3 à 40 caractères : minuscules, chiffres et tirets (pas au début ni à la fin).'

export function slugValide(slug: string): boolean {
  return FORMAT_SLUG.test(slug)
}

/** Les noms de dossiers de premier niveau du site : `washboard.fr/<nom>` est déjà une vraie page (ou une API), donc un laveur ne peut pas
 *  prendre ce nom comme lien. Le lien de réservation vit à la racine (`washboard.fr/<slug>`, sans `/book`) ; un test (slug.test.ts) parcourt
 *  le dossier des pages et échoue si une nouvelle page de premier niveau n'est pas ajoutée ici. */
export const SEGMENTS_RESERVES: readonly string[] = [
  'abonnement', 'annuler', 'api', 'auth', 'blog', 'book', 'booking', 'changer-email', 'cgv', 'confidentialite', 'confirmation', 'connecter-ia',
  'contrat', 'dashboard', 'demo', 'desinscription', 'dev', 'devis', 'employe', 'facturation-laveur-auto', 'fidelite', 'forgot-password',
  'hors-ligne', 'login', 'logiciel-detailing', 'logiciel-lavage-auto', 'logiciel-lavage-auto-outre-mer', 'logiciel-nettoyage-canape', 'logiciel-services-a-domicile', 'meilleur-logiciel-lavage-auto',
  'mentions-legales', 'onboarding', 'optimisation-tournee-lavage-auto', 'reset-password', 'signup', 'verifier-email', 'vitrine', 'washboard',
]

export function slugReserve(slug: string): boolean {
  return SEGMENTS_RESERVES.includes(slug.trim().toLowerCase())
}

/** Le lien de réservation d'un laveur, tel qu'on le montre, le copie et l'envoie : `<origine>/<slug>`, sans `/book`
 *  (le serveur le redirige vers la vraie page et reconnaît le réseau d'origine). Seul un nom qui est déjà une page du site
 *  garde `/book/` : c'est le cas d'un compte créé avant que ces noms soient réservés. */
export function lienReservationPublic(slug: string, origine: string): string {
  const base = origine.replace(/\/+$/, '')
  return slugReserve(slug) ? `${base}/book/${slug}` : `${base}/${slug}`
}

export type DisponibiliteSlug = { ok: true; libre: boolean } | { ok: false; erreur: unknown }

/** Le lien est-il libre pour ce compte ? Un lien qui lui appartient déjà l'est.
 *
 *  `db` doit voir toutes les fiches (client admin) : sous la session du laveur,
 *  la RLS ne montre que la sienne et tout lien paraîtrait libre.
 *
 *  Le propriétaire est comparé ici plutôt qu'avec un `.neq()` : une fiche sans
 *  `user_id` (les toutes premières, créées à la main, et les aperçus prospects)
 *  ne serait jamais renvoyée par un `<>` SQL, NULL ne se comparant à rien. */
export async function slugLibre(db: SupabaseClient, slug: string, userId: string): Promise<DisponibiliteSlug> {
  const { data, error } = await db.from('washers').select('id, user_id').eq('slug', slug).maybeSingle()
  if (error) return { ok: false, erreur: error }
  // Un nom de page du site n'est jamais libre, même si aucun laveur ne le porte encore.
  if (slugReserve(slug) && !(data && data.user_id === userId)) return { ok: true, libre: false }
  return { ok: true, libre: !data || data.user_id === userId }
}
