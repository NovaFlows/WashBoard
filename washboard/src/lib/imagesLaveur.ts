// Fichiers d'image qu'un compte laveur possède dans le stockage, tels que le serveur les écrit
// (`api/washer/logo` et `api/washer/background` : `<user_id>.<extension>`). La purge d'un compte
// supprime ces chemins-là, jamais une adresse lue sur la fiche (audit 2026-11-30, F20).

const EXTENSIONS = ['png', 'jpg', 'webp']

/** L'adresse est-elle celle du logo que le serveur a écrit pour ce compte ? (paramètres de cache
 *  tolérés, `?v=…`) */
export function logoDuCompte(adresse: string, userId: string, urlSupabase: string | undefined): boolean {
  if (!urlSupabase || !/^[A-Za-z0-9-]+$/.test(userId)) return false
  const sansParametres = adresse.split('?')[0]
  const base = `${urlSupabase.replace(/\/$/, '')}/storage/v1/object/public/logos/`
  return EXTENSIONS.some(ext => sansParametres === `${base}${userId}.${ext}`)
}

export function fichiersImagesDuLaveur(userId: string): { bucket: string; chemins: string[] }[] {
  if (!/^[A-Za-z0-9-]+$/.test(userId)) return []
  const chemins = EXTENSIONS.map(ext => `${userId}.${ext}`)
  return [{ bucket: 'logos', chemins }, { bucket: 'backgrounds', chemins }]
}
