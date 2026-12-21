import type { DonneesAgenda } from '@/lib/agendaDonnees'

// Mémoire de l'agenda, côté navigateur (essai du 2026-12-21, voir AgendaClient). Un fichier à part, sans composant : le
// cadre du tableau de bord l'importe pour lire l'agenda en avance, et ne doit pas embarquer l'agenda entier.
//
// Ce que l'écran a lu reste en mémoire de l'onglet — jamais écrit sur le téléphone : un appareil partagé ne garde rien
// après fermeture.

let memoire: { washerId: string; donnees: DonneesAgenda } | null = null
let enCours: Promise<DonneesAgenda | null> | null = null
let preChargeEssaye = false

export function agendaEnMemoire(washerId: string): DonneesAgenda | null {
  return memoire?.washerId === washerId ? memoire.donnees : null
}

export function retenirAgenda(donnees: DonneesAgenda) {
  memoire = { washerId: donnees.washerId, donnees }
}

/** Lit l'agenda sur le serveur. Deux demandes en même temps (lecture en avance + écran) ne font qu'une lecture. */
export function lireAgenda(): Promise<DonneesAgenda | null> {
  if (enCours) return enCours
  enCours = (async () => {
    try {
      const r = await fetch('/api/agenda', { cache: 'no-store', credentials: 'same-origin' })
      return r.ok ? ((await r.json()) as DonneesAgenda) : null
    } catch {
      return null
    } finally {
      enCours = null
    }
  })()
  return enCours
}

/** Lit l'agenda en avance (au lancement de l'application), pour qu'il soit déjà là au premier toucher. Une seule
 *  tentative par ouverture : un compte sans agenda (équipe de support) ne relance pas la lecture à chaque écran. */
export function prechargerAgenda() {
  if (memoire || preChargeEssaye) return
  preChargeEssaye = true
  void lireAgenda().then(d => { if (d) retenirAgenda(d) })
}
