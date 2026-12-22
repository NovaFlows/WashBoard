import { slugValide } from '@/lib/slug'

// Wash-E, l'assistant d'aide de l'appli (nom choisi par Alexandre, 2026-12-22).
//
// Pas encore ouvert : AutoNett seulement, pour l'essayer, comme les autres nouveautés. `WASH_E_OUVERT_A_TOUS_A` reste à `null` tant qu'Alexandre n'a pas
// donné le signal ; ce jour-là on y met la date (voir `lienCourt.ts` pour le même schéma).
export const WASH_E_OUVERT_A_TOUS_A: number | null = null
const WASH_E_COMPTES_TEST = ['autonettoyage']

export function washEOuvert(slug: string | null | undefined, maintenant: number = Date.now()): boolean {
  if (!slug || !slugValide(slug)) return false
  if (WASH_E_OUVERT_A_TOUS_A !== null && maintenant >= WASH_E_OUVERT_A_TOUS_A) return true
  return WASH_E_COMPTES_TEST.includes(slug)
}
