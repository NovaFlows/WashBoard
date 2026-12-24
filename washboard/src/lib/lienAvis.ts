// Lien « laisser un avis » d'une fiche Google : toujours la même adresse, avec l'identifiant de la fiche à la fin.
// Un lien `g.page/r/…/review` n'est qu'un raccourci vers celle-ci (vérifié le 2026-12-24). Sans import serveur :
// lu aussi par les écrans.

const BASE = 'https://search.google.com/local/writereview?placeid='

export function lienAvisDeFiche(placeId: string): string {
  return BASE + encodeURIComponent(placeId)
}

/** La fiche d'un lien fabriqué par `lienAvisDeFiche` ; `null` pour un lien collé par le laveur. */
export function ficheDuLien(lien: string | null | undefined): string | null {
  if (!lien?.startsWith(BASE)) return null
  return decodeURIComponent(lien.slice(BASE.length).split('&')[0]) || null
}

/** Formes de liens d'avis que Google donne. Une autre adresse n'est pas refusée, seulement signalée au laveur. */
export function lienAvisReconnu(lien: string): boolean {
  let u: URL
  try { u = new URL(lien.trim()) } catch { return false }
  if (u.protocol !== 'https:') return false
  if (u.hostname === 'g.page' || u.hostname === 'maps.app.goo.gl' || u.hostname === 'share.google') return u.pathname.length > 1
  if (u.hostname === 'search.google.com') return u.pathname === '/local/writereview' && u.searchParams.has('placeid')
  return /^(www\.|maps\.)?google\.[a-z.]{2,6}$/.test(u.hostname) && (u.pathname.startsWith('/maps') || u.pathname.startsWith('/search') || (u.hostname.startsWith('maps.') && u.search.length > 1))
}
