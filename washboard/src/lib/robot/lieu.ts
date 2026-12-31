import { fuseauDeLAdresse, fuseauDuTelephone } from '@/lib/fuseaux'
import { fetchGoogleMaps } from '@/lib/googleMaps'
import { sansAccents } from '@/lib/ia/socle'
import { logger } from '@/lib/logger'

// Un client écrit « Chambly », pas « 60230 Chambly, France ». Cherché tel quel, Google trouve celle du Québec et ne mesure rien.
// On cherche donc la ville dans le pays ou le territoire du LAVEUR (Suisse, Guyane, Mayotte…), autour de chez lui :
// avec le service d'adresses de l'État pour la France et ses départements d'outre-mer (gratuit, donne les homonymes), avec Google ailleurs.

const DELAI_MS = 3_000
/** Sous ce score, le service a deviné : mieux vaut redemander au client. */
const SCORE_MIN = 0.6
const MAX_HOMONYMES = 4
/** Environ 80 km autour du laveur : une préférence donnée à Google, pas une limite. */
const AUTOUR_DEGRES = 0.7

type Pays = { code: string; nom: string; motif: RegExp; indicatif?: string; fuseau?: string; postal?: string }
const PAYS: readonly Pays[] = [
  { code: 'GF', nom: 'Guyane française', motif: /guyane(?: francaise)?|french guiana/, fuseau: 'America/Cayenne', postal: '973' },
  { code: 'MQ', nom: 'Martinique', motif: /(?:la )?martinique/, fuseau: 'America/Martinique', postal: '972' },
  { code: 'GP', nom: 'Guadeloupe', motif: /(?:la )?guadeloupe/, fuseau: 'America/Guadeloupe', postal: '971' },
  { code: 'RE', nom: 'La Réunion', motif: /la reunion|reunion/, fuseau: 'Indian/Reunion', postal: '974' },
  { code: 'YT', nom: 'Mayotte', motif: /mayotte/, fuseau: 'Indian/Mayotte', postal: '976' },
  { code: 'PM', nom: 'Saint-Pierre-et-Miquelon', motif: /saint-pierre-et-miquelon/, fuseau: 'America/Miquelon' },
  { code: 'NC', nom: 'Nouvelle-Calédonie', motif: /nouvelle-caledonie|new caledonia/, fuseau: 'Pacific/Noumea' },
  { code: 'PF', nom: 'Polynésie française', motif: /polynesie(?: francaise)?|french polynesia|tahiti/, fuseau: 'Pacific/Tahiti' },
  { code: 'WF', nom: 'Wallis-et-Futuna', motif: /wallis-et-futuna/, fuseau: 'Pacific/Wallis' },
  { code: 'CA', nom: 'Canada', motif: /canada|quebec/, fuseau: 'America/Toronto', indicatif: '+1' },
  { code: 'BE', nom: 'Belgique', motif: /belgique|belgium|belgie/, indicatif: '+32' },
  { code: 'CH', nom: 'Suisse', motif: /suisse|switzerland|schweiz|svizzera/, indicatif: '+41' },
  { code: 'LU', nom: 'Luxembourg', motif: /luxembourg/, indicatif: '+352' },
  { code: 'DE', nom: 'Allemagne', motif: /allemagne|germany|deutschland/, indicatif: '+49' },
  { code: 'ES', nom: 'Espagne', motif: /espagne|spain|espana/, indicatif: '+34' },
  { code: 'FR', nom: 'France', motif: /france/ },
]
const FRANCE = PAYS[PAYS.length - 1]

/** Le pays écrit à la fin d'une adresse. « 12 rue de Belgique » n'en est pas un. */
function paysEcrit(adresse: string | null | undefined): Pays | undefined {
  const a = sansAccents(adresse ?? '').trim(), fin = a.split(',').at(-1)!.trim()
  if (!a.includes(',') && /\b(rue|avenue|av|boulevard|bd|chemin|allee|impasse|place|route|quai|cours)\b/.test(a)) return undefined
  return PAYS.find(p => new RegExp(`(?:^|\\s)(?:${p.motif.source})$`).test(fin))
}

export type LaveurSitue = { base_address?: string | null; phone?: string | null; zone_config?: unknown }
type Zone = { center_address?: string | null; center_lat?: number | null; center_lng?: number | null }

/** Le pays ou le territoire du laveur : ses adresses d'abord, son numéro ensuite, la métropole sinon. */
export function paysDuLaveur(l: LaveurSitue): Pays {
  const adresses = [(l.zone_config as Zone | null)?.center_address, l.base_address]
  for (const a of adresses) {
    const ecrit = paysEcrit(a), fuseau = fuseauDeLAdresse(a)
    // « 97300 Cayenne, France » : le code postal est plus précis que le pays écrit.
    if (ecrit && ecrit !== FRANCE) return ecrit
    if (fuseau) return PAYS.find(p => p.fuseau === fuseau) ?? FRANCE
  }
  const tel = String(l.phone ?? '').replace(/^00/, '+'), fuseau = fuseauDuTelephone(tel)
  return PAYS.find(p => (fuseau ? p.fuseau === fuseau : p.indicatif && tel.startsWith(p.indicatif))) ?? FRANCE
}

/** `sur` : la ville que le client a écrite est forcément dans la liste. Sinon on a deviné : assez pour dire oui, jamais pour dire non. */
export type LieuClient = { adresse: string; sur: boolean }
type Point = { lat: number; lng: number }

const cle = (s: string) => sansAccents(s).replace(/[^a-z0-9]+/g, ' ').replace(/\bst\b/g, 'saint').replace(/\bste\b/g, 'sainte').trim()

type Trouve = { type?: string; name?: string; label?: string; city?: string; postcode?: string; score?: number }
type Reponse = { features?: { properties?: Trouve; geometry?: { coordinates?: [number, number] } }[] }

async function chercher(q: string, plus = ''): Promise<Reponse> {
  const r = await fetch(`https://data.geopf.fr/geocodage/search?q=${encodeURIComponent(q)}&limit=10${plus}`, { signal: AbortSignal.timeout(DELAI_MS) })
  if (!r.ok) throw new Error(`Service d'adresses : ${r.status}`)
  return await r.json() as Reponse
}

async function enFrance(demande: string, pays: Pays, centre: Point | null): Promise<LieuClient[]> {
  const autour = centre ? `&lat=${centre.lat}&lon=${centre.lng}` : ''
  // « Le Port » existe à La Réunion et en Ariège, « Saint-Denis » à La Réunion et en banlieue parisienne : on reste chez le laveur.
  const chezLui = (p: Trouve) => (pays.postal ? !!p.postcode?.startsWith(pays.postal) : !!p.postcode && !/^9[78]/.test(p.postcode))
  const lire = (r: Reponse) => (r.features ?? []).flatMap(f => (f.properties && chezLui(f.properties) ? [f.properties] : []))
  const nomme = (p: Trouve) => `${p.postcode} ${p.name}, ${pays.nom}`
  const [villes, tout] = (await Promise.all([chercher(demande, `&type=municipality${autour}`), chercher(demande, autour)])).map(lire)
  const memeNom = villes.filter(p => cle(p.name ?? '') === cle(demande))
  const voisines = villes.filter(p => !memeNom.includes(p) && cle(p.name ?? '').startsWith(`${cle(demande)} `) && !/arrondissement/i.test(p.name ?? ''))
  if (memeNom.length || voisines.length) return [...memeNom, ...voisines].slice(0, MAX_HOMONYMES).map(p => ({ adresse: nomme(p), sur: memeNom.length > 0 && memeNom.length + voisines.length <= MAX_HOMONYMES }))
  // Une rue : seulement si sa ville est bien celle écrite par le client.
  const rue = tout.find(p => p.type !== 'municipality' && p.city && ` ${cle(demande)} `.includes(` ${cle(p.city)} `) && (p.score ?? 0) >= SCORE_MIN)
  if (rue) return [{ adresse: `${rue.label}, ${pays.nom}`, sur: true }]
  // « Chambly centre » : la ville est dans la phrase.
  const citee = villes.find(p => ` ${cle(demande)} `.includes(` ${cle(p.name ?? '')} `))
  return citee ? [{ adresse: nomme(citee), sur: false }] : []
}

/** Une ville, un quartier, un code postal ou une adresse : rien d'autre ne dit où habite le client. */
const LIEUX_GOOGLE = new Set(['locality', 'sublocality', 'neighborhood', 'postal_town', 'postal_code', 'administrative_area_level_2', 'administrative_area_level_3', 'route', 'street_address', 'premise', 'subpremise'])
type Google = { status?: string; error_message?: string; results?: { formatted_address: string; types?: string[]; partial_match?: boolean; geometry?: { location?: Point } }[] }

async function parGoogle(demande: string, pays: Pays | null, centre: Point | null) {
  const cadre = centre ? `&bounds=${centre.lat - AUTOUR_DEGRES},${centre.lng - AUTOUR_DEGRES}|${centre.lat + AUTOUR_DEGRES},${centre.lng + AUTOUR_DEGRES}` : ''
  const r = await fetchGoogleMaps<Google>(`https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(demande)}&language=fr${pays ? `&components=country:${pays.code}` : ''}${cadre}`, 'robot.lieu', { signal: AbortSignal.timeout(DELAI_MS) })
  // Rien trouvé dans le pays demandé : Google rend le pays lui-même, une réponse approchée, ou un commerce qui porte ce nom.
  return (r?.results ?? []).filter(x => !x.partial_match && x.types?.some(t => LIEUX_GOOGLE.has(t)))
}

/** Les lieux que le client a pu vouloir dire, écrits sans ambiguïté, les plus proches du laveur d'abord. */
export async function lieuxPossiblesDuClient(adresse: string, laveur: LaveurSitue): Promise<LieuClient[]> {
  const zone = (laveur.zone_config ?? {}) as Zone
  const chez = paysDuLaveur(laveur), ecrit = paysEcrit(adresse)
  // Le client peut nommer le pays voisin ; « France » écrit à un laveur de Guyane ne change rien.
  const pays = ecrit && ecrit !== FRANCE ? ecrit : ecrit && !chez.postal ? ecrit : chez
  const demande = adresse.replace(/,?\s*france\s*$/i, '').trim() || adresse
  const telle = ecrit && ecrit !== FRANCE ? adresse : `${demande}, ${pays.nom}`
  const francais = pays === FRANCE || !!pays.postal
  if (francais && /\b\d{5}\b/.test(demande)) return [{ adresse: telle, sur: true }]
  try {
    let centre: Point | null = zone.center_lat && zone.center_lng ? { lat: zone.center_lat, lng: zone.center_lng } : null
    const depart = (zone.center_address || laveur.base_address || '').trim()
    if (!centre && depart) {
      if (chez === FRANCE || chez.postal) {
        const c = await chercher(depart.replace(/,?\s*france\s*$/i, '')).then(r => r.features?.[0]?.geometry?.coordinates, () => undefined)
        if (c) centre = { lng: c[0], lat: c[1] }
      } else centre = (await parGoogle(depart, chez, null))[0]?.geometry?.location ?? null
    }
    if (francais) {
      const lieux = await enFrance(demande, pays, centre)
      if (lieux.length) return lieux
    } else {
      const lieux = (await parGoogle(telle, pays, centre)).slice(0, MAX_HOMONYMES)
      if (lieux.length) return lieux.map(l => ({ adresse: l.formatted_address, sur: true }))
    }
    // Introuvable chez lui : peut-être juste de l'autre côté de la frontière (Annemasse pour un laveur de Genève).
    return (await parGoogle(demande, null, centre)).slice(0, 1).map(l => ({ adresse: l.formatted_address, sur: false }))
  } catch (e) {
    logger.warn('robot.lieu.indisponible', {}, e)
    return [{ adresse: telle, sur: false }]
  }
}
