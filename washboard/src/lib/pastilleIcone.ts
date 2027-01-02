import { COMPTES_ESSAI } from '@/lib/comptesEssai'
import { SLUG_DEMO } from '@/lib/slugDemo'

// Chiffre rouge sur l'icône de l'application installée (Alexandre, 2026-12-24) : chaque notification reçue ajoute 1
// (public/sw.js), sauf le rappel de 22 h. Ouvrir l'application le ramène à ce qui attend encore une réponse.
// Le compte vit sur l'appareil, dans un cache que la page et le service worker lisent tous les deux : aucun SQL.
// Android n'a pas cette fonction : le téléphone met lui-même un point tant qu'une notification est là.

/** Ouverte à tous les laveurs le 2027-01-02 (Alexandre), après l'essai sur AutoNett. L'équipe qui entre chez un laveur
 *  ne prend pas son chiffre : DashboardShell ne passe pas le slug pendant un accès support (cookie `wb_acces_support`).
 *  Jamais sur la démo publique : un visiteur n'a rien qui l'attend. */
const PASTILLE_ICONE_OUVERTE_A_TOUS = true
const PASTILLE_ICONE_COMPTES_TEST = COMPTES_ESSAI

export function pastilleIconeOuverte(slug: string | null | undefined): boolean {
  return !!slug && slug !== SLUG_DEMO && (PASTILLE_ICONE_OUVERTE_A_TOUS || PASTILLE_ICONE_COMPTES_TEST.includes(slug))
}

/** Mêmes noms que dans public/sw.js. */
export const CACHE_PASTILLE = 'washboard-pastille'
export const CLE_PASTILLE = '/__pastille'
/** Le service worker vient de recevoir une notification : les compteurs de l'application se relisent. */
export const EVENEMENT_NOTIFICATION = 'wb-notification'

type AvecPastille = { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> }

/** Pose le chiffre sur l'icône et le retient pour la prochaine notification. Ne lève jamais : décoratif. */
export async function reglerPastilleIcone(nombre: number, nav: AvecPastille, stockage: CacheStorage | undefined): Promise<void> {
  const n = Math.max(0, Math.floor(nombre) || 0)
  try {
    if (stockage) await (await stockage.open(CACHE_PASTILLE)).put(CLE_PASTILLE, new Response(String(n)))
    if (n > 0) await nav.setAppBadge?.(n)
    else await nav.clearAppBadge?.()
  } catch { /* navigateur sans pastille, ou notifications refusées */ }
}
