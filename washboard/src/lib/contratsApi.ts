import type { ContratListe, GenreContrat, ModeleContrat, Papier } from '@/lib/contrats'

export type EtatModele = { modele: ModeleContrat; propose: boolean }
export type EcranContrats = { modeles: Record<GenreContrat, EtatModele>; contrats: ContratListe[]; vendeur: Papier['vendeur'] }

/** Appel du tableau de bord. Une phrase du serveur (en français, traduite à l'écran) ou une panne réseau : toujours un message lisible. */
export async function appelContrats<T>(chemin: string, methode: 'GET' | 'PUT' | 'POST' | 'DELETE' = 'GET', corps?: unknown): Promise<T> {
  const res = await fetch(`/api/contrats${chemin}`, {
    method: methode, ...(corps === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) }),
  }).catch(() => null)
  const json = await res?.json().catch(() => null) as (T & { error?: string }) | null
  if (!res?.ok || !json) throw new Error(json?.error ?? 'Enregistrement impossible. Vérifiez votre connexion et réessayez.')
  return json
}
