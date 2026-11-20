import { debutDuRdv, finDuRdv, type RdvPlage } from './occupationLaveur'

// Rendez-vous « en surcapacité » : à un instant donné, il y en a plus de simultanés que de laveurs disponibles.
// Cas typique : deux rendez-vous se chevauchent parce qu'il y avait deux laveurs, puis un laveur est désactivé.
// Rien n'est supprimé ni déplacé automatiquement ; l'agenda signale ces rendez-vous pour que le manager les règle.

export type RdvSurcapacite = RdvPlage & { id: string; status?: string | null }

const jourParis = (ms: number) => new Date(ms).toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' })

/**
 * Identifiants des rendez-vous (hors annulés) concernés par un instant où le nombre de rendez-vous simultanés
 * dépasse la capacité. `capacite(jour)` : nombre de laveurs ce jour-là (au moins 1 est toujours retenu, pour qu'un
 * jour de congé ne signale pas tous ses rendez-vous). Deux rendez-vous bout à bout ne se chevauchent pas.
 */
export function rdvEnSurcapacite(rdvs: RdvSurcapacite[], capacite: (jour: string) => number): Set<string> {
  const evenements: Array<{ t: number; delta: 1 | -1; id: string }> = []
  for (const r of rdvs) {
    if (r.status === 'cancelled') continue
    const debut = debutDuRdv(r)
    const fin = finDuRdv(r)
    if (Number.isNaN(debut) || fin <= debut) continue
    evenements.push({ t: debut, delta: 1, id: r.id }, { t: fin, delta: -1, id: r.id })
  }
  // À égalité d'instant, les fins passent avant les débuts (bout à bout = pas de chevauchement).
  evenements.sort((a, b) => a.t - b.t || a.delta - b.delta)

  const actifs = new Set<string>()
  const trouves = new Set<string>()
  for (const e of evenements) {
    if (e.delta === -1) { actifs.delete(e.id); continue }
    actifs.add(e.id)
    if (actifs.size > Math.max(1, capacite(jourParis(e.t)))) for (const id of actifs) trouves.add(id)
  }
  return trouves
}
