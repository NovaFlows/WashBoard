import { texteBorne, urlPubliqueResolue } from '@/lib/googleReviews'
import { extraireCouleursSite, type CouleursSite } from '@/lib/couleursSite'

// Lit le site web d'un laveur pour en tirer ses couleurs (lib/couleursSite.ts). L'adresse vient d'un formulaire : elle est vérifiée
// publique AVANT chaque requête, y compris après une redirection (un site qui redirige vers une adresse interne ne doit pas être suivi),
// avec un délai et une taille maximaux.

const ENTETES = {
  'User-Agent': 'Mozilla/5.0 (compatible; WashBoardBot/1.0; +https://www.washboard.fr)',
  'Accept-Language': 'fr-FR,fr;q=0.9',
}
const TAILLE_PAGE = 1_500_000
const TAILLE_FEUILLE = 800_000
const FEUILLES_MAX = 6
const REDIRECTIONS_MAX = 3

export class SiteIllisible extends Error {}

async function lire(url: string, max: number, resoudre?: Parameters<typeof urlPubliqueResolue>[1]): Promise<string> {
  let courante = url
  for (let i = 0; i <= REDIRECTIONS_MAX; i++) {
    if (!(await urlPubliqueResolue(courante, resoudre))) throw new SiteIllisible('Adresse refusée')
    const res = await fetch(courante, { redirect: 'manual', signal: AbortSignal.timeout(6_000), headers: ENTETES })
    if (res.status >= 300 && res.status < 400) {
      const suite = res.headers.get('location')
      if (!suite) throw new SiteIllisible('Redirection sans destination')
      courante = new URL(suite, courante).toString()
      continue
    }
    if (!res.ok) throw new SiteIllisible(`Réponse ${res.status}`)
    return texteBorne(res, max)
  }
  throw new SiteIllisible('Trop de redirections')
}

/** Adresse saisie → URL complète (https par défaut), ou `null`. */
export function normaliserAdresseSite(brut: string): string | null {
  const v = brut.trim()
  if (!v || v.length > 300) return null
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(v) && !/^https?:\/\//i.test(v)) return null
  try {
    const u = new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`)
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : null
  } catch { return null }
}

export async function couleursDuSite(adresse: string, resoudre?: Parameters<typeof urlPubliqueResolue>[1]): Promise<CouleursSite> {
  const html = await lire(adresse, TAILLE_PAGE, resoudre)
  const liens = [...html.matchAll(/<link\b[^>]*>/gi)].map(m => m[0])
    .filter(l => /rel=["']?stylesheet/i.test(l))
    .map(l => l.match(/href=["']([^"']+)["']/i)?.[1])
    .filter((h): h is string => !!h)
    .slice(0, FEUILLES_MAX)
  const feuilles: string[] = []
  for (const href of liens) {
    try { feuilles.push(await lire(new URL(href, adresse).toString(), TAILLE_FEUILLE, resoudre)) } catch { /* une feuille illisible n'empêche pas les autres */ }
  }
  return extraireCouleursSite(html, feuilles)
}
