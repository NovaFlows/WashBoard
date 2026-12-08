// Avancement d'un rendez-vous sur le terrain (offre Business) : le laveur indique qu'il est ARRIVÉ, puis que le
// lavage est TERMINÉ. Le manager est prévenu à chaque étape, et la durée réelle du lavage est gardée en base
// (`bookings.arrivee_at`, `lavage_termine_at`, `duree_lavage_min`) pour les statistiques des laveurs.

export type EtapeAvancement = 'arrive' | 'termine'

export type Avancement = {
  arrivee_at?: string | null
  lavage_termine_at?: string | null
  duree_lavage_min?: number | null
}

export type EtatAvancement = 'attendu' | 'arrive' | 'termine'

export function etapeValide(valeur: unknown): valeur is EtapeAvancement {
  return valeur === 'arrive' || valeur === 'termine'
}

export function etatAvancement(b: Avancement | null | undefined): EtatAvancement {
  if (b?.lavage_termine_at) return 'termine'
  if (b?.arrivee_at) return 'arrive'
  return 'attendu'
}

/** Durée du lavage en minutes entières, jamais moins d'une minute ; `null` si une des deux heures est illisible. */
export function dureeLavageMin(arriveeIso: string, termineIso: string): number | null {
  const debut = new Date(arriveeIso).getTime()
  const fin = new Date(termineIso).getTime()
  if (Number.isNaN(debut) || Number.isNaN(fin) || fin < debut) return null
  return Math.max(1, Math.round((fin - debut) / 60_000))
}

/** « 45 min », « 1 h », « 1 h 12 ». */
export function formaterDuree(minutes: number): string {
  const m = Math.max(0, Math.round(minutes))
  if (m < 60) return `${m} min`
  const h = Math.floor(m / 60)
  const reste = m % 60
  return reste === 0 ? `${h} h` : `${h} h ${String(reste).padStart(2, '0')}`
}

/** Un événement d'avancement tel que le manager le reçoit (bandeau sur ordinateur). */
export type EvenementAvancement = {
  /** `${rdvId}:${etape}:${horodatage}` : change si l'étape est refaite, sert à ne montrer un bandeau qu'une fois. */
  cle: string
  rdvId: string
  etape: EtapeAvancement
  at: string
  laveur: string
  client: string
  duree: number | null
}

/** Âge maximal d'un événement encore affiché en bandeau : au-delà, ce n'est plus une nouvelle (la notification du
 *  téléphone, elle, est partie sur le coup). */
export const FRAICHEUR_BANDEAU_MS = 30 * 60 * 1000

/** Le texte d'une notification (téléphone) pour une étape : français, comme les autres notifications du laveur. */
export function texteNotification(
  etape: EtapeAvancement,
  laveur: string,
  client: string,
  heureRdv: string,
  duree: number | null,
): { title: string; body: string } {
  if (etape === 'arrive') {
    return { title: `📍 ${laveur} est arrivé`, body: `Rendez-vous de ${heureRdv} · ${client}` }
  }
  const prestation = duree !== null ? ` · ${formaterDuree(duree)} de prestation` : ''
  return { title: `✅ ${laveur} a terminé le lavage`, body: `${client} · rendez-vous de ${heureRdv}${prestation}` }
}
