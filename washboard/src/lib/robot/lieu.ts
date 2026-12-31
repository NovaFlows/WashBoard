import { sansAccents } from '@/lib/ia/socle'
import { logger } from '@/lib/logger'

// Un client écrit « Chambly », pas « 60230 Chambly, France ». Cherché tel quel, Google trouve celle du Québec et ne mesure rien.
// On nomme donc la ville avec son code postal avant de mesurer, grâce au service d'adresses de l'État (gratuit, sans clé).

const DELAI_MS = 3_000
/** Sous ce score, le service a deviné : mieux vaut redemander au client. */
const SCORE_MIN = 0.6
const MAX_HOMONYMES = 4
const ETRANGER = /belgique|belgium|belgi[eë]|suisse|switzerland|schweiz|luxembourg|canada|qu[ée]bec|espagne|spain|allemagne|germany|deutschland|italie|italy|monaco|maroc|tunisie|alg[ée]rie/i

const cle = (s: string) => sansAccents(s).replace(/[^a-z0-9]+/g, ' ').replace(/\bst\b/g, 'saint').replace(/\bste\b/g, 'sainte').trim()

type Trouve = { type?: string; name?: string; label?: string; city?: string; postcode?: string; score?: number }
type Reponse = { features?: { properties?: Trouve; geometry?: { coordinates?: [number, number] } }[] }
type Zone = { center_address?: string | null; center_lat?: number | null; center_lng?: number | null }
/** `sur` : c'est bien la ville que le client a écrite. Sinon on a deviné : assez pour dire oui, jamais pour dire non. */
export type LieuClient = { adresse: string; sur: boolean }

async function chercher(q: string, plus = ''): Promise<Reponse> {
  const r = await fetch(`https://data.geopf.fr/geocodage/search?q=${encodeURIComponent(q)}&limit=10${plus}`, { signal: AbortSignal.timeout(DELAI_MS) })
  if (!r.ok) throw new Error(`Service d'adresses : ${r.status}`)
  return await r.json() as Reponse
}
const sansPays = (a: string) => a.replace(/,?\s*france\s*$/i, '').trim()
const lire = (r: Reponse) => (r.features ?? []).flatMap(f => (f.properties?.postcode ? [f.properties] : []))
const nomme = (p: Trouve) => `${p.postcode} ${p.name}, France`

/** Les lieux que le client a pu vouloir dire, écrits sans ambiguïté, les plus proches du laveur d'abord. */
export async function lieuxPossiblesDuClient(adresse: string, zone: Zone): Promise<LieuClient[]> {
  if (ETRANGER.test(adresse)) return [{ adresse, sur: true }]
  const chez = ETRANGER.exec(zone.center_address ?? '')?.[0]
  if (chez) return [{ adresse: `${adresse}, ${chez}`, sur: true }]
  const demande = sansPays(adresse), telle = `${demande}, France`
  if (/\b\d{5}\b/.test(demande)) return [{ adresse: telle, sur: true }]
  try {
    let lat = zone.center_lat, lng = zone.center_lng
    if ((!lat || !lng) && zone.center_address) {
      const c = await chercher(sansPays(zone.center_address)).then(r => r.features?.[0]?.geometry?.coordinates, () => undefined)
      if (c) [lng, lat] = c
    }
    // Autour du laveur : « Beaumont » écrit à un laveur de l'Oise veut dire Beaumont-sur-Oise.
    const autour = lat && lng ? `&lat=${lat}&lon=${lng}` : ''
    const [villes, tout] = (await Promise.all([chercher(demande, `&type=municipality${autour}`), chercher(demande, autour)])).map(lire)
    const memeNom = villes.filter(p => cle(p.name ?? '') === cle(demande))
    const voisines = villes.filter(p => !memeNom.includes(p) && cle(p.name ?? '').startsWith(`${cle(demande)} `) && !/arrondissement/i.test(p.name ?? ''))
    if (memeNom.length || voisines.length) return [...memeNom, ...voisines].slice(0, MAX_HOMONYMES).map(p => ({ adresse: nomme(p), sur: !voisines.length && memeNom.length <= MAX_HOMONYMES }))
    // Une rue : seulement si sa ville est bien celle écrite par le client.
    const rue = tout.find(p => p.type !== 'municipality' && p.city && ` ${cle(demande)} `.includes(` ${cle(p.city)} `) && (p.score ?? 0) >= SCORE_MIN)
    if (rue) return [{ adresse: `${rue.label}, France`, sur: true }]
    // « Chambly centre » : la ville est dans la phrase.
    const citee = villes.find(p => ` ${cle(demande)} `.includes(` ${cle(p.name ?? '')} `))
    return citee ? [{ adresse: nomme(citee), sur: false }] : []
  } catch (e) {
    logger.warn('robot.lieu.indisponible', {}, e)
    return [{ adresse: telle, sur: false }]
  }
}
