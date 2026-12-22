import { after } from 'next/server'
import { logger } from './logger'

/** Exécute `tache` une fois la réponse envoyée, sans que Vercel la coupe. Hors d'une requête (tests), la tâche
 *  s'exécute tout de suite : l'appelant attend donc toujours le retour (`await apresReponse(...)`). */
export async function apresReponse(evenement: string, tache: () => Promise<unknown>): Promise<void> {
  const protegee = async () => {
    try { await tache() } catch (e) { logger.error(evenement, {}, e) }
  }
  try {
    after(protegee)
  } catch {
    await protegee()
  }
}

/** Lance une lecture sans l'attendre. Un échec jamais relu (refus rendu entre-temps) ne remonte pas en erreur
 *  non gérée ; celui qui attend la promesse le reçoit normalement. */
export function lancer<T>(lecture: PromiseLike<T>): Promise<T> {
  const promesse = Promise.resolve(lecture)
  promesse.catch(() => {})
  return promesse
}
