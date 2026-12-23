// Appels de l'écran « Horaires » de la PWA aux routes `/api/availabilities` — les
// mêmes que celles du site (`DisponibilitesManager`), avec le même corps. Le
// contrat d'appel et la traduction des échecs sont ceux de `prestationsApi`
// (`appeler`) : une phrase claire du serveur pour un refus, une simple référence
// pour une panne.
//
// Il n'existe pas de route de modification : changer une plage, c'est la retirer
// puis en créer une autre (comme sur le site).
//
// Ajouter la même plage à plusieurs jours = un POST par jour. Ces appels ne sont
// PAS atomiques : la route est partagée avec le site et ne connaît qu'une plage à
// la fois. `ajouterPlages` rend donc un résultat par jour, jamais un seul
// verdict — l'écran dit ce qui a été créé et ce qui a échoué.

import type { Availability } from '@/types'
import { appeler, avecLigne, type ResultatApi } from '@/lib/prestationsApi'
import { trierJours, type ResultatJour } from '@/lib/horaires'

/** `centreId` : la plage ne vaut que pour ce centre auto (lib/horairesCentre.ts) ; vide = horaire général. */
export async function creerPlage(jour: number, debut: string, fin: string, centreId?: string | null): Promise<ResultatApi<Availability>> {
  return avecLigne<Availability>(
    await appeler('enregistrer', 'POST', '/api/availabilities', {
      day_of_week: jour, start_time: debut, end_time: fin, ...(centreId ? { centre_id: centreId } : {}),
    }),
  )
}

export async function retirerPlage(id: string): Promise<ResultatApi<null>> {
  const r = await appeler('supprimer', 'DELETE', `/api/availabilities/${id}`)
  return r.ok ? { ok: true, data: null } : r
}

/** Une plage sur chaque jour, tous les appels partis en même temps, résultats rendus
 *  lundi d'abord. Un échec n'arrête pas les autres : chaque jour est indépendant (la
 *  route ne croise jamais deux jours), et l'écran retente seulement ceux qui ont échoué. */
export async function ajouterPlages(jours: number[], debut: string, fin: string, centreId?: string | null): Promise<ResultatJour[]> {
  return Promise.all(trierJours(jours).map(async (jour): Promise<ResultatJour> => {
    const r = await creerPlage(jour, debut, fin, centreId)
    return r.ok ? { jour, ok: true, plage: r.data } : { jour, ok: false, message: r.message }
  }))
}
