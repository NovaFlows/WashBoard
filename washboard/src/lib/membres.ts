// Multi-laveurs (offre Business) : le compte de l'entreprise (la fiche `washers`) est le MANAGER ;
// chaque employé a son propre compte de connexion, rattaché à l'entreprise par la table
// `washer_members` (une ligne = un employé). Le manager les crée et leur donne leur mot de passe.
//
// Identifiant technique : Supabase Auth veut une adresse e-mail pour se connecter. L'employé n'a pas
// forcément la sienne, et le manager ne doit pas avoir à en inventer une : WashBoard en génère une
// (« prenom.k7m2@employes.washboard.fr ») que le manager lui communique avec le mot de passe. Le
// domaine ne reçoit aucun courrier ; aucun e-mail automatique ne doit donc lui être adressé.
//
// Ce qui distingue un employé d'un manager côté code : il n'a AUCUNE fiche `washers` à son user_id
// (donc toutes les routes `requireWasher` lui répondent « Profil introuvable » — fermé par défaut),
// et une ligne `washer_members`. `app_metadata.role = 'employee'` (posé à la création, non modifiable
// par l'utilisateur) sert de marqueur lisible sans requête.

import type { SupabaseClient } from '@supabase/supabase-js'
import { logger } from './logger'
import { createAdminClient } from './supabase/admin'
import { MOT_DE_PASSE_MIN, NOM_MAX, MEMBRES_MAX } from './membresRegles'

export const DOMAINE_EMPLOYES = 'employes.washboard.fr'
export { MOT_DE_PASSE_MIN, NOM_MAX, MEMBRES_MAX }

// Sans 0/o/1/l/i : l'identifiant se dicte au téléphone et se tape sur un clavier de téléphone.
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'

export type Membre = { id: string; washer_id: string; user_id: string; name: string; login: string; active: boolean; created_at?: string }

/** « Léa Dupont » → « lea.dupont » (lettres et chiffres seulement, 20 caractères au plus). */
export function racineIdentifiant(nom: string): string {
  const base = nom
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.+|\.+$/g, '')
    .slice(0, 20)
    .replace(/\.+$/g, '')
  return base || 'laveur'
}

/** `alea` : source d'aléa injectable pour les tests (renvoie un nombre dans [0, 1[). */
export function genererIdentifiant(nom: string, alea: () => number = Math.random): string {
  let suffixe = ''
  for (let i = 0; i < 4; i++) suffixe += ALPHABET[Math.floor(alea() * ALPHABET.length)]
  return `${racineIdentifiant(nom)}.${suffixe}@${DOMAINE_EMPLOYES}`
}

export type ErreurMembre = 'nom' | 'mot_de_passe'

/** Vérifie ce que saisit le manager. `null` = valide. */
export function verifierNouveauMembre(nom: unknown, motDePasse: unknown): ErreurMembre | null {
  if (typeof nom !== 'string' || nom.trim().length < 2 || nom.trim().length > NOM_MAX) return 'nom'
  if (typeof motDePasse !== 'string' || motDePasse.length < MOT_DE_PASSE_MIN || motDePasse.length > 72) return 'mot_de_passe'
  return null
}

export function estIdentifiantEmploye(email: string | null | undefined): boolean {
  return !!email && email.toLowerCase().endsWith(`@${DOMAINE_EMPLOYES}`)
}

/**
 * La ligne `washer_members` de ce compte, ou `null` (le compte n'est pas un employé, OU la table n'existe pas
 * encore : le SQL de la tranche 1 n'a pas été passé — dans les deux cas, rien ne change pour les managers).
 */
export async function membreDuUtilisateur(admin: SupabaseClient, userId: string): Promise<Membre | null> {
  const { data, error } = await admin
    .from('washer_members')
    .select('id, washer_id, user_id, name, login, active, created_at')
    .eq('user_id', userId)
    .maybeSingle()
  if (error) {
    // 42P01 / PGRST205 : table absente. Silencieux, c'est l'état normal avant le SQL.
    if (error.code !== '42P01' && error.code !== 'PGRST205') logger.error('membres.lecture_echouee', { userId }, error)
    return null
  }
  return (data as Membre | null) ?? null
}

/**
 * Ce compte est-il un employé (membre actif ou non d'une entreprise) ? Sert aux écrans du manager : une session
 * sans fiche `washers` y était déconnectée comme « orpheline » ; un employé doit aller à son agenda à la place.
 * Jamais d'exception : sans réponse sûre, on dit non et le comportement d'avant s'applique.
 */
export async function estEmploye(userId: string): Promise<boolean> {
  try {
    return (await membreDuUtilisateur(createAdminClient(), userId)) !== null
  } catch {
    return false
  }
}
