import { PLAN_LABELS, offreCatalogueIllimite } from '@/lib/plan'
/** Règles d'une prestation valide, partagées par le formulaire du tableau de
 *  bord, les routes `/api/services` et la page de réservation publique.
 *
 *  Le piège qu'elles ferment : une prestation sans aucun type (Citadine, SUV,
 *  Canapé 3 places…) s'enregistrait sans avertissement. Côté client, elle
 *  s'affichait, se sélectionnait… puis n'offrait rien à ajouter, et le bouton
 *  Continuer restait grisé sans explication : une impasse sur la page de
 *  réservation. Constaté chez un inscrit qui avait tout configuré sauf ça. */

/** Une prestation ne se réserve qu'avec au moins un type : c'est ce que le
 *  client choisit et compte (« 2 SUV »), et ce qui fixe le prix. */
export function estReservable(s: { vehicle_types?: unknown }): boolean {
  return Array.isArray(s.vehicle_types) && s.vehicle_types.length > 0
}

/** Une prestation mise en veille reste en base — avec son historique, ses
 *  réservations passées et leurs factures — mais disparaît de la page de
 *  réservation. C'est la sortie de secours quand l'offre du laveur ne permet
 *  plus d'en afficher autant : effacer casserait les rendez-vous qui la
 *  référencent, la veille ne casse rien. */
export function estEnVeille(s: { en_veille?: boolean | null }): boolean {
  return s.en_veille === true
}

/** Ce que le client voit réellement sur la page de réservation : une
 *  prestation active ET réservable. Les deux conditions n'ont rien à voir —
 *  l'une vient de l'offre du laveur, l'autre d'un champ oublié — mais leur
 *  effet est le même, alors elles se lisent au même endroit. */
export function estVisibleParLesClients(s: { vehicle_types?: unknown; en_veille?: boolean | null }): boolean {
  return estReservable(s) && !estEnVeille(s)
}

/** Combien de prestations le laveur doit mettre en veille pour rentrer dans
 *  son offre. 0 s'il est dans les clous, et toujours 0 si l'offre n'a pas de
 *  plafond. */
export function aMettreEnVeille(actives: number, plafond: number | null): number {
  if (plafond === null) return 0
  return Math.max(0, actives - plafond)
}

/** Ce que la page de réservation affiche vraiment, plafond compris.
 *
 *  Tant que le laveur n'a pas choisi lui-même quelles prestations mettre en
 *  veille, il faut bien que quelqu'un tranche : sinon le plafond ne serait
 *  qu'une phrase sur une page de vente, et un compte gratuit afficherait
 *  autant de prestations qu'il veut.
 *
 *  Le repli garde les PREMIÈRES dans l'ordre reçu (le tableau de bord trie
 *  par date de création) : c'est arbitraire, et c'est assumé comme tel — la
 *  fenêtre de choix existe justement pour que le laveur reprenne la main.
 *  Garder les dernières serait pire : ses prestations historiques, celles que
 *  ses clients connaissent, disparaîtraient les premières. */
export function prestationsAffichees<T extends { vehicle_types?: unknown; en_veille?: boolean | null }>(
  services: T[],
  plafond: number | null,
): T[] {
  const visibles = services.filter(estVisibleParLesClients)
  return plafond === null ? visibles : visibles.slice(0, plafond)
}

/** Refus serveur : réactiver au-delà de ce que l'offre autorise. */
export function erreurTropDActives(plafond: number): string {
  // Le nom de l'offre, pas « l'offre supérieure » : un laveur à qui on dit de
  // monter sans lui dire où ni pour combien ne monte pas, il referme.
  const offre = PLAN_LABELS[offreCatalogueIllimite()]
  return `Votre offre affiche ${plafond} prestation${plafond > 1 ? 's' : ''} au maximum. `
    + `Mettez-en une autre en veille, ou passez à l’offre ${offre} pour un catalogue illimité.`
}

export type ChampPrestation = 'nom' | 'prix' | 'duree' | 'type' | 'duree_max'

/** Au-delà, une prestation ne peut plus jamais aboutir à un créneau : sa
 *  durée dépasse toute plage d'ouverture plausible. Repéré après
 *  l'enregistrement d'une prestation à 5000 minutes (~83h) — le formulaire
 *  posait un `step="15"` mais aucun plafond, et le client serait tombé sur
 *  le message « ne rentre dans aucun horaire » (voir `slots.ts`) sans que le
 *  laveur comprenne jamais pourquoi. */
export const DUREE_MAX_MINUTES = 480

/** Ce qui manque pour enregistrer, dans l'ordre du formulaire. */
export function champsManquants(p: {
  name: string
  price: string
  duration_minutes: string
  vehicle_types: string[]
}): ChampPrestation[] {
  const manques: ChampPrestation[] = []
  if (!p.name.trim()) manques.push('nom')
  if (p.price === '') manques.push('prix')
  if (!p.duration_minutes || Number(p.duration_minutes) <= 0) manques.push('duree')
  else if (Number(p.duration_minutes) > DUREE_MAX_MINUTES) manques.push('duree_max')
  if (!estReservable(p)) manques.push('type')
  return manques
}

const LIBELLES: Record<'nom' | 'prix' | 'duree' | 'type', string> = {
  nom: 'le nom',
  prix: 'le prix',
  duree: 'la durée',
  type: 'au moins un type',
}

/** Phrase affichée sous le bouton Enregistrer quand il est grisé — sans elle,
 *  le laveur ne sait pas ce que le formulaire attend.
 *
 *  `duree_max` n'est volontairement pas de ce ressort : ce champ N'EST PAS
 *  manquant, il est renseigné mais trop grand. Le fondre dans « il manque
 *  une durée de 8h maximum » (essayé, puis retiré) se lisait comme l'inverse
 *  du sens voulu — une exigence de durée minimale. Il a son propre message,
 *  voir `ERREUR_DUREE_MAX`, affiché séparément par l'appelant. */
export function messageManques(manques: ChampPrestation[]): string | null {
  const reels = manques.filter((c): c is keyof typeof LIBELLES => c !== 'duree_max')
  if (reels.length === 0) return null
  const liste = reels.map(c => LIBELLES[c])
  const texte = liste.length === 1
    ? liste[0]
    : `${liste.slice(0, -1).join(', ')} et ${liste[liste.length - 1]}`
  return `Pour enregistrer, il manque ${texte}.`
}

/** Refus serveur : même message que l'écran, pour qui passerait à côté. */
export const ERREUR_SANS_TYPE =
  'Cochez au moins un type : sans type, vos clients ne peuvent pas réserver cette prestation.'

/** Refus serveur d'une durée déraisonnable — même plafond que le formulaire
 *  (`DUREE_MAX_MINUTES`), pour qui l'atteindrait par un appel direct. */
export const ERREUR_DUREE_MAX =
  `La durée doit être comprise entre 1 et ${DUREE_MAX_MINUTES} minutes (${DUREE_MAX_MINUTES / 60}h).`

/** Durée utilisable pour une prestation : positive et sous le plafond. */
export function dureeValide(minutes: number): boolean {
  return Number.isFinite(minutes) && minutes > 0 && minutes <= DUREE_MAX_MINUTES
}

/** Durées par type de véhicule reçues par l'API : objet { typeId: minutes },
 *  chaque durée entière et valide (`dureeValide`). Renvoie null si invalide. */
export function lireDureesParType(valeur: unknown): Record<string, number> | null {
  if (valeur === null || valeur === undefined) return {}
  if (typeof valeur !== 'object' || Array.isArray(valeur)) return null
  const sortie: Record<string, number> = {}
  for (const [type, brut] of Object.entries(valeur as Record<string, unknown>)) {
    const minutes = Number(brut)
    if (!type || !Number.isInteger(minutes) || !dureeValide(minutes)) return null
    sortie[type] = minutes
  }
  return sortie
}

/** Code Postgres « violation de clé étrangère ». `bookings.service_id` référence
 *  `services(id)` sans `ON DELETE` : supprimer une prestation déjà réservée
 *  échoue donc côté base (`supabase/schema.sql`). */
export const CODE_PG_CLE_ETRANGERE = '23503'

/** Vrai si l'erreur renvoyée par Supabase est un refus de clé étrangère. */
export function estRefusCleEtrangere(erreur: unknown): boolean {
  return typeof erreur === 'object' && erreur !== null
    && (erreur as { code?: unknown }).code === CODE_PG_CLE_ETRANGERE
}

/** Refus de supprimer une prestation qui a des réservations. Sans ce message,
 *  la route répondait « Une erreur interne est survenue » (500) : le laveur ne
 *  pouvait pas deviner que la prestation était simplement utilisée.
 *
 *  Le conseil de la fin est celui qui reste vrai : retirer tous les types pour
 *  la rendre invisible n'est PAS possible (une prestation sans type est
 *  refusée, voir `ERREUR_SANS_TYPE`), donc on ne le propose pas. */
export const ERREUR_PRESTATION_RESERVEE =
  'Impossible de supprimer cette prestation : des réservations l’utilisent. Mettez-la plutôt en veille : vos clients ne la verront plus, et ses rendez-vous et factures restent.'

// ── Sans type de véhicule ──────────────────────────────────────────────────
//
// Demande de My Clean (2026-11-06) : ses clients ne savent pas si leur voiture est une
// citadine ou un monospace, et abandonnent. Le laveur peut donc ne plus demander le type
// (`washers.demander_type_vehicule = false`). Ses prestations gardent leurs types et leurs prix
// par type en base — rallumer remet tout — mais sa page de réservation les voit avec un seul
// type, `TYPE_UNIQUE`, au prix principal de la prestation. Le serveur n'a rien à savoir de plus :
// `vehiclePrice` rend déjà le prix principal pour un type sans prix propre.

export const TYPE_UNIQUE = 'vehicule'

/** Allumé sauf `false` explicite : `null`/absent valent « on demande le type », comme avant. */
export function demandeLeTypeDeVehicule(w: { demander_type_vehicule?: boolean | null }): boolean {
  return w.demander_type_vehicule !== false
}

/** Les prestations telles que la page de réservation doit les proposer. */
export function prestationsSelonLeType<T extends { vehicle_types: string[]; vehicle_price_overrides?: Record<string, number> | null }>(
  services: T[], w: { demander_type_vehicule?: boolean | null },
): T[] {
  if (demandeLeTypeDeVehicule(w)) return services
  return services.map(s => ({ ...s, vehicle_types: [TYPE_UNIQUE], vehicle_price_overrides: {} }))
}

/** « 1 véhicule », « 2 véhicules » : le nombre, quand il n'y a pas de type à nommer. */
export function nombreDeVehicules(n: number): string {
  return `${n} véhicule${n > 1 ? 's' : ''}`
}

/** Vrai si le client n'a aucun type à choisir (seul le type unique est proposé). */
export function sansChoixDeType(types: string[]): boolean {
  return types.length === 1 && types[0] === TYPE_UNIQUE
}
