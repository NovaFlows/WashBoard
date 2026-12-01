import { adresseIpPrivee, versionIp } from '@/lib/adresseIp'

/** L'adresse est-elle un site public, et non une ressource interne ?
 *
 *  Ce champ est rempli librement par le laveur et récupéré par NOTRE serveur.
 *  Sans ce contrôle, il pouvait y mettre `http://localhost:3000/api/...` ou une
 *  adresse du réseau interne de l'hébergeur et s'en servir pour sonder ce qui
 *  n'est pas accessible depuis l'extérieur. Signalé par un audit externe le
 *  2026-09-05.
 *
 *  Contrôle sur le texte seul, utilisable aussi dans le navigateur (formulaire de réglages).
 *  Le serveur, lui, vérifie en plus les adresses IP derrière le nom (`urlPubliqueResolue`,
 *  lib/googleReviews.ts, audit 2026-11-30, F17). */
export function isPublicHttpUrl(brut: string): boolean {
  let url: URL
  try {
    url = new URL(brut)
  } catch {
    return false
  }

  // `file:`, `ftp:`, `data:`... n'ont aucune raison d'être ici.
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return false

  // Point final retiré (« localhost. ») : il désigne le même hôte.
  const hote = url.hostname.toLowerCase().replace(/\.$/, '')

  // Boucle locale et noms internes, dont les métadonnées des hébergeurs.
  if (hote === 'localhost' || hote.endsWith('.localhost') || hote.endsWith('.local') || hote.endsWith('.internal')) return false

  // Adresse IP écrite telle quelle, v4 ou v6 (dont ::ffff:…) : jugée sur sa valeur.
  if (versionIp(hote) && adresseIpPrivee(hote)) return false

  return true
}
