import { fetchPlaces } from '@/lib/googleMaps'
import { lookup } from 'dns/promises'
import { adresseIpPrivee, versionIp } from '@/lib/adresseIp'
import { isPublicHttpUrl } from '@/lib/urlPublique'

// Côté serveur seulement (résolution DNS). Le contrôle sur le texte vit dans lib/urlPublique.ts,
// qui sert aussi dans le navigateur ; ré-exporté ici pour les appelants existants.
export { isPublicHttpUrl }

export type GoogleReview = {
  author: string
  rating: number
  text: string
  relativeTime: string
}

export type GoogleReviewResult = {
  reviews: GoogleReview[]
  aggregate?: { value: number; count: number }
}

/** Comme `isPublicHttpUrl`, et chaque adresse IP derrière le nom est publique. Un nom de domaine
 *  pointé vers 127.0.0.1 ou 169.254.169.254 passait le contrôle sur le seul texte
 *  (audit Claude Security, 2026-11-30, F17). */
export async function urlPubliqueResolue(
  brut: string,
  resoudre: (hote: string) => Promise<{ address: string }[]> = h => lookup(h, { all: true }),
): Promise<boolean> {
  if (!isPublicHttpUrl(brut)) return false
  const hote = new URL(brut).hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '')
  if (versionIp(hote)) return true
  try {
    const adresses = await resoudre(hote)
    return adresses.length > 0 && adresses.every(a => !adresseIpPrivee(a.address))
  } catch {
    return false
  }
}

/** Corps de la réponse, coupé à `max` octets : une page géante ne doit pas saturer le serveur. */
export async function texteBorne(res: Response, max: number): Promise<string> {
  if (!res.body) return (await res.text()).slice(0, max)
  const lecteur = res.body.getReader()
  const morceaux: Uint8Array[] = []
  let total = 0
  while (total < max) {
    const { done, value } = await lecteur.read()
    if (done || !value) break
    morceaux.push(value)
    total += value.byteLength
  }
  await lecteur.cancel().catch(() => {})
  return new TextDecoder().decode(Buffer.concat(morceaux).subarray(0, max))
}

export async function scrapeWebsiteReviews(websiteUrl: string): Promise<GoogleReviewResult> {
  if (!(await urlPubliqueResolue(websiteUrl))) return { reviews: [] }

  try {
    // Délai maximal : une adresse qui ne répond jamais bloquait le rendu de la
    // page de réservation du laveur, donc ses propres clients.
    const res = await fetch(websiteUrl, {
      next: { revalidate: 86400 },
      signal: AbortSignal.timeout(5_000),
      // Une redirection peut mener vers une adresse interne : on ne la suit
      // pas, la vérification ci-dessus ne porterait alors sur rien.
      redirect: 'error',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept-Language': 'fr-FR,fr;q=0.9',
      },
    })
    if (!res.ok) return { reviews: [] }

    const html = await texteBorne(res, 1_000_000)

    // La moyenne (si le site en publie une) vit dans son balisage structuré,
    // AVANT qu'on retire les <script> ci-dessous pour lire le texte brut.
    const aggregate = extraireAggregateRatingJsonLd(html) ?? undefined

    // Supprimer scripts, styles, commentaires
    const stripped = html
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<style[\s\S]*?<\/style>/gi, '')
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(?:p|div|li|section|article|h[1-6]|blockquote)>/gi, '\n')
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;|&#x27;/g, "'")
      .replace(/\r\n/g, '\n')

    const lines = stripped.split('\n').map(l => l.trim()).filter(Boolean)

    const reviews: GoogleReview[] = []

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]
      // Compter les ★ dans la ligne — gérer les espaces entre ★ ★ ★ ★ ★
      const starCount = (line.match(/★/g) ?? []).length
      if (starCount < 1 || starCount > 5) continue

      // Chercher le texte de l'avis dans les lignes suivantes
      let reviewText = ''
      let author = ''

      for (let j = i + 1; j < Math.min(i + 8, lines.length); j++) {
        const next = lines[j].replace(/★/g, '').trim()
        if (!next || next.length < 5) continue
        // Ignorer les lignes qui ressemblent à des notes chiffrées (ex: "4.9", "47 avis")
        if (/^\d+([.,]\d+)?(\s*\/\s*\d+)?(\s*(avis|reviews|étoiles?))?$/i.test(next)) continue
        if (!reviewText && next.length > 15) {
          reviewText = next
        } else if (reviewText && !author && next.length < 60 && !/^\d/.test(next)) {
          author = next
          break
        }
      }

      if (reviewText) {
        reviews.push({
          author: author || 'Client',
          rating: Math.min(5, Math.max(1, starCount)),
          text: reviewText,
          relativeTime: '',
        })
      }
    }

    // Dédupliquer
    const seen = new Set<string>()
    const unique = reviews.filter(r => {
      const key = r.text.slice(0, 30)
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })

    return { reviews: unique.slice(0, 5), aggregate }
  } catch {
    return { reviews: [] }
  }
}

/** Cherche un `aggregateRating` (vocabulaire schema.org) dans les blocs
 *  JSON-LD de la page — la moyenne et le nombre d'avis tels que le site les
 *  publie lui-même (widget d'avis, thème avec données structurées...),
 *  plutôt qu'une estimation reconstituée à partir des quelques avis qu'on a
 *  pu repérer en scannant le texte. `null` si la page n'en expose aucun. */
function extraireAggregateRatingJsonLd(html: string): { value: number; count: number } | null {
  for (const bloc of html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    let data: unknown
    try {
      data = JSON.parse(bloc[1])
    } catch {
      continue
    }
    const trouve = chercherAggregateRating(data)
    if (trouve) return trouve
  }
  return null
}

function chercherAggregateRating(noeud: unknown, profondeur = 0): { value: number; count: number } | null {
  // Les JSON-LD imbriquent rarement plus de quelques niveaux : cette limite
  // évite seulement une récursion infinie sur un document pathologique.
  if (profondeur > 6 || !noeud || typeof noeud !== 'object') return null

  if (Array.isArray(noeud)) {
    for (const item of noeud) {
      const trouve = chercherAggregateRating(item, profondeur + 1)
      if (trouve) return trouve
    }
    return null
  }

  const objet = noeud as Record<string, unknown>
  const agg = objet.aggregateRating
  if (agg && typeof agg === 'object') {
    const a = agg as Record<string, unknown>
    const value = Number(a.ratingValue)
    const count = Number(a.reviewCount ?? a.ratingCount)
    if (Number.isFinite(value) && value > 0 && value <= 5 && Number.isFinite(count) && count > 0) {
      return { value, count: Math.round(count) }
    }
  }

  for (const valeur of Object.values(objet)) {
    if (valeur && typeof valeur === 'object') {
      const trouve = chercherAggregateRating(valeur, profondeur + 1)
      if (trouve) return trouve
    }
  }
  return null
}

/** Note officielle d'un laveur sur Google, via l'API Places — seulement s'il a
 *  renseigné l'identifiant de sa fiche (`google_place_id`). Mise en cache 24 h
 *  comme `scrapeWebsiteReviews` : une note ne change pas d'une visite à
 *  l'autre, et chaque appel est facturé à Google.
 *
 *  `null` si l'identifiant est vide, si Google ne renvoie rien d'exploitable
 *  (fiche sans avis, identifiant invalide), ou en cas de panne — déjà tracée
 *  par `fetchPlaces` (REQUEST_DENIED, clé absente...), même leçon que
 *  l'incident de facturation du 2026-08-26 sur les autres API Maps. */
export async function fetchGooglePlaceRating(placeId: string): Promise<{ value: number; count: number } | null> {
  const r = await lireFiche(placeId)
  if (!r) return null
  const { rating, userRatingCount } = r
  if (typeof rating !== 'number' || typeof userRatingCount !== 'number' || userRatingCount <= 0) return null
  return { value: rating, count: Math.round(userRatingCount) }
}

/** Nom de la fiche enregistrée, pour l'écran « Ma note Google ». Même appel que la note, donc même cache. */
export async function nomFicheGoogle(placeId: string): Promise<string | null> {
  return (await lireFiche(placeId))?.displayName?.text ?? null
}

async function lireFiche(placeId: string) {
  const r = await fetchPlaces<{ displayName?: { text?: string }; rating?: number; userRatingCount?: number }>(
    `places/${encodeURIComponent(placeId)}?languageCode=fr`, 'displayName,rating,userRatingCount', 'places.rating', { next: { revalidate: 86400 } },
  )
  return r && 'data' in r ? r.data : null
}

/** Avis à afficher sur la page de réservation d'un laveur : Google en
 *  priorité s'il a renseigné sa fiche (`google_place_id`) — la note
 *  officielle, à jour — sinon, ou si Google ne répond rien d'exploitable, on
 *  retombe sur ce que son propre site publie (`scrapeWebsiteReviews`). Pensé
 *  pour le laveur qui n'a qu'un site, sans fiche Google renseignée : il garde
 *  quand même une note affichée si son site en publie une.
 *
 *  Les extraits d'avis (citations) restent ceux du site dans tous les cas :
 *  l'API Places impose des règles d'affichage (attribution, tri, mise à jour)
 *  pour les siens, qu'on ne gère pas ici. */
export async function reviewsForWasher(washer: {
  website_url: string | null
  google_place_id?: string | null
}): Promise<GoogleReviewResult> {
  const site = washer.website_url ? await scrapeWebsiteReviews(washer.website_url) : { reviews: [] }

  const placeId = washer.google_place_id?.trim()
  if (placeId) {
    const google = await fetchGooglePlaceRating(placeId)
    if (google) return { reviews: site.reviews, aggregate: google }
  }

  return site
}
