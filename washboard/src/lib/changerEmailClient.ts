// Appel du navigateur pour changer d'adresse e-mail : partagé par la feuille « Adresse e-mail » de
// Mon profil (PWA) et par l'ancien formulaire du site. La route : `POST /api/washer/email`.

export type ResultatChangementEmail = { ok: true } | { ok: false; message: string }

/** Demande l'envoi du lien de confirmation à la nouvelle adresse. `message` : une phrase française,
 *  à passer par `t()` avant de l'afficher. */
export async function demanderChangementEmail(email: string, motDePasse: string): Promise<ResultatChangementEmail> {
  try {
    const res = await fetch('/api/washer/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, motDePasse }),
    })
    if (res.ok) return { ok: true }
    const corps = await res.json().catch(() => ({})) as { error?: unknown }
    return { ok: false, message: typeof corps.error === 'string' ? corps.error : 'Changement impossible. Réessayez.' }
  } catch {
    return { ok: false, message: 'Changement impossible. Vérifiez votre connexion.' }
  }
}
