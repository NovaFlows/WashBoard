// Demandes non terminées : un visiteur de la page de réservation d'un laveur a tapé ses coordonnées mais n'a pas
// réservé. Le laveur (offre Pro) retrouve son nom et son numéro dans « Clients › Demandes non terminées » et peut le
// rappeler. Ici, la logique sans écran ni base : ce qui est retenu, quand une demande est « abandonnée », et le message
// de relance. Les écritures sont dans `api/demandes-abandonnees`.

import { z } from 'zod'
import { hasFeature, type AbonnementInfo } from './plan'
import { normalizePhone, paysDuTelephone, type PaysTelephone } from './phone'

/** Une demande reste « en cours » (le visiteur est peut-être encore en train de remplir) pendant ce délai. */
export const DELAI_ABANDON_MIN = 30
/** Conservation : au-delà, la demande est supprimée (cron). Ce n'est pas un client, c'est un contact qu'on n'a pas obtenu. */
export const CONSERVATION_JOURS = 30

export type StatutDemande = 'en_cours' | 'contactee' | 'ignoree'

export const BrouillonSchema = z.object({
  washer_id:    z.string().uuid(),
  session_id:   z.string().uuid(),
  client_name:  z.string().trim().max(120).optional(),
  client_email: z.string().trim().max(200).optional(),
  client_phone: z.string().trim().max(40).optional(),
  service_id:   z.string().uuid().nullish(),
  scheduled_at: z.string().max(40).nullish(),
})
export type Brouillon = z.infer<typeof BrouillonSchema>

// Sans virgule, parenthèse ni guillemet : l'adresse sert ensuite de valeur dans un filtre `or(...)` de PostgREST.
const EMAIL = /^[^\s@,()"'<>]+@[^\s@,()"'<>]+\.[^\s@,()"'<>]{2,}$/

/** Ce qu'on garde d'un brouillon : un téléphone valide (forme canonique) et/ou un e-mail valide. `null` s'il n'y a rien
 *  à rappeler : une demande sans moyen de contact n'a aucun intérêt pour le laveur, et on ne stocke rien pour rien. */
export function contactRetenu(
  b: Pick<Brouillon, 'client_name' | 'client_email' | 'client_phone'>,
  pays: PaysTelephone = 'FR',
): { nom: string | null; email: string | null; telephone: string | null } | null {
  const telephone = b.client_phone ? normalizePhone(b.client_phone, pays) : null
  const email = b.client_email && EMAIL.test(b.client_email) ? b.client_email.toLowerCase() : null
  if (!telephone && !email) return null
  const nom = b.client_name?.trim() ? b.client_name.trim() : null
  return { nom, email, telephone }
}

/** Le pays dans lequel lire un numéro tapé sans indicatif : celui du laveur (`washers.phone`). */
/** Vrai si l'adresse peut servir telle quelle dans un filtre `or(...)`. */
export const emailSurPourFiltre = (e: string) => EMAIL.test(e)

export const paysDuLaveur = (phoneLaveur: string | null | undefined): PaysTelephone => paysDuTelephone(phoneLaveur)

/** Abandonnée = plus aucune activité depuis `DELAI_ABANDON_MIN` minutes. */
export function estAbandonnee(majIso: string, maintenant: number = Date.now()): boolean {
  const t = new Date(majIso).getTime()
  return Number.isFinite(t) && maintenant - t >= DELAI_ABANDON_MIN * 60_000
}

/** Date limite de conservation, en ISO : tout ce qui est plus ancien est supprimé. */
export function limiteConservation(maintenant: number = Date.now()): string {
  return new Date(maintenant - CONSERVATION_JOURS * 24 * 60 * 60_000).toISOString()
}

/** Le prénom, pour s'adresser au visiteur : premier mot du nom saisi. */
export function prenomDe(nom: string | null | undefined): string {
  return (nom ?? '').trim().split(/\s+/)[0] ?? ''
}

/** Message de relance par défaut. Le laveur peut écrire le sien (`washers.prospect_message`) ; ces mots y sont
 *  remplacés : {prenom}, {laveur}, {prestation}, {lien}. */
export const MODELE_RELANCE_DEFAUT = "Bonjour {prenom}, c'est {laveur}. Vous avez commencé à réserver {prestation} sur ma page mais ce n'est pas finalisé. Je reste disponible : voulez-vous que je vous propose un créneau ? Vous pouvez aussi finir ici : {lien}"

/** Ajoutée à la fin de CHAQUE message (prospection par SMS ou e-mail : moyen simple de refuser). Elle ne fait pas
 *  partie du texte enregistré par le laveur, il ne peut donc pas la retirer. */
export const MENTION_STOP = 'Pour ne plus être contacté : répondez STOP.'

/** Longueur maximale du texte que le laveur peut écrire. */
export const MODELE_RELANCE_MAX = 500

/** Message de relance prérempli (français ; le laveur le relit avant d'envoyer) : son modèle, ou celui par défaut,
 *  avec les mots remplacés, puis toujours la mention STOP. */
export function messageRelance(
  laveur: string, nom: string | null, prestation: string | null, modele?: string | null, lien = '',
): string {
  const prenom = prenomDe(nom)
  const texte = (modele?.trim() || MODELE_RELANCE_DEFAUT)
    // Sans prénom : « Bonjour {prenom}, » devient « Bonjour, ».
    .split(prenom ? '{prenom}' : ' {prenom}').join(prenom)
    .split('{prenom}').join(prenom)
    .split('{laveur}').join(laveur)
    .split('{prestation}').join(prestation ? `« ${prestation} »` : 'un lavage')
    .split('{lien}').join(lien)
    .trim()
  return `${texte}
${MENTION_STOP}`
}

/** Lien e-mail (`mailto:`) avec objet et texte préremplis. */
export function lienEmail(email: string, objet: string, message: string): string {
  return `mailto:${email}?subject=${encodeURIComponent(objet)}&body=${encodeURIComponent(message)}`
}

/** Lien SMS (`sms:`) avec le texte prérempli ; `&` fonctionne sur iPhone et Android récents. */
export function lienSms(telephone: string, message: string): string {
  return `sms:${telephone.replace(/[^\d+]/g, '')}?&body=${encodeURIComponent(message)}`
}

export function lienAppel(telephone: string): string {
  return `tel:${telephone.replace(/[^\d+]/g, '')}`
}

/** Laveurs chez qui la fonction est ouverte pendant un essai. Liste vide = ouverte à tout le Pro : Alexandre l'a
 *  ouverte à tous le 2026-12-09 (elle était réservée à « autonettoyage » depuis le 2026-12-08). Pour refaire un
 *  essai, remettre des slugs ici. */
export const SLUGS_ESSAI_DEMANDES: readonly string[] = []

/** La fonction est-elle active pour ce laveur ? Offre suffisante ET, pendant l'essai, présent dans la liste. */
export function demandesAbandonneesActives(washer: (AbonnementInfo & { slug?: string | null }) | null | undefined): boolean {
  if (!washer || !hasFeature(washer, 'demandes_abandonnees')) return false
  return SLUGS_ESSAI_DEMANDES.length === 0 || SLUGS_ESSAI_DEMANDES.includes(washer.slug ?? '')
}

/** Prospects affichés par page : une liste de quinze lignes se lit d'un coup, et ne charge que ce qu'on voit. */
export const PROSPECTS_PAR_PAGE = 15

export type VueProspects = 'a_rappeler' | 'contactees'

/** Quelle liste ouvrir, d'après `?vue=` : « à rappeler » par défaut, et pour toute valeur inconnue. */
export function vueProspects(brut: string | undefined): VueProspects {
  return brut === 'contactees' ? 'contactees' : 'a_rappeler'
}

/** La page demandée (`?page=`), ramenée dans les bornes : un numéro absurde, négatif ou au-delà de la dernière page
 *  (des lignes ont pu disparaître depuis) ne donne jamais une page vide. Rend aussi la tranche à lire (`debut`, `fin`
 *  inclus, comme `.range()`). */
export function pageProspects(brut: string | undefined, total: number, parPage = PROSPECTS_PAR_PAGE): { page: number; pages: number; debut: number; fin: number } {
  const pages = Math.max(1, Math.ceil(total / parPage))
  const demandee = Number.parseInt(brut ?? '', 10)
  const page = Number.isFinite(demandee) ? Math.min(Math.max(demandee, 1), pages) : 1
  return { page, pages, debut: (page - 1) * parPage, fin: page * parPage - 1 }
}
