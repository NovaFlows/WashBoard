import { COMPTES_ESSAI } from '@/lib/comptesEssai'

// Essai de l'agenda « rapide » (cadre tout de suite, données lues ensuite et gardées en mémoire — voir AgendaClient),
// limité à AutoNett le temps de comparer avec l'agenda d'avant (Alexandre, 2026-12-21). Même principe que
// `lectureGoogleOuverte` et `promosOuvertes` : une liste de slugs, retirée pour tout le monde une fois l'essai validé.
const SLUGS_ESSAI_AGENDA_RAPIDE = COMPTES_ESSAI

export function agendaRapideOuvert(slug: string | null | undefined): boolean {
  return !!slug && SLUGS_ESSAI_AGENDA_RAPIDE.includes(slug)
}
