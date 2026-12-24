import { fetchPlaces } from '@/lib/googleMaps'

// Fiche Google d'un laveur : recherche par nom et contrôle avant enregistrement. Demander un « Place ID » à copier
// ne marchait pas : sur 11 laveurs, au moins 7 avaient collé autre chose (constaté le 2026-12-24).

export type FicheGoogle = {
  id: string
  nom: string
  /** Adresse courte ; `null` pour une entreprise qui se déplace et n'affiche pas d'adresse. */
  lieu: string | null
  note: number | null
  avis: number
  /** Le numéro de la fiche est celui du laveur : c'est presque sûrement la sienne. */
  memeTelephone: boolean
}

type Lieu = {
  id: string
  types?: string[]
  displayName?: { text?: string }
  shortFormattedAddress?: string
  rating?: number
  userRatingCount?: number
  internationalPhoneNumber?: string
}

const CHAMPS = ['id', 'types', 'displayName', 'shortFormattedAddress', 'rating', 'userRatingCount', 'internationalPhoneNumber']
  .map(c => `places.${c}`).join(',')

export const RECHERCHE_MIN = 3
export const RECHERCHE_MAX = 100
const FICHES_MAX = 5

/** Une adresse ou une rue a aussi un identifiant Google, mais jamais de note. */
const estEntreprise = (types: string[] | undefined) => !!types?.includes('establishment')

/** Huit derniers chiffres : « 06 12 34 56 78 » et « +33 6 12 34 56 78 » sont le même numéro. */
const fin = (tel: string | null | undefined) => (tel ?? '').replace(/\D/g, '').slice(-8)

/** `null` si Google ne répond pas ; liste vide si rien n'est trouvé. */
export async function chercherFiches(texte: string, telephone: string | null): Promise<FicheGoogle[] | null> {
  const r = await fetchPlaces<{ places?: Lieu[] }>('places:searchText', CHAMPS, 'places.fiche', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ textQuery: texte, languageCode: 'fr', includePureServiceAreaBusinesses: true, pageSize: 10 }),
  })
  if (!r || !('data' in r)) return null
  const numero = fin(telephone)
  return (r.data.places ?? [])
    .filter(p => estEntreprise(p.types) && p.displayName?.text)
    .map(p => ({
      id: p.id,
      nom: p.displayName!.text!,
      lieu: p.shortFormattedAddress ?? null,
      note: typeof p.rating === 'number' && (p.userRatingCount ?? 0) > 0 ? p.rating : null,
      avis: p.userRatingCount ?? 0,
      memeTelephone: numero.length === 8 && fin(p.internationalPhoneNumber) === numero,
    }))
    .sort((a, b) => Number(b.memeTelephone) - Number(a.memeTelephone))
    .slice(0, FICHES_MAX)
}

/** Proposition à l'ouverture : le nom du laveur, puis son numéro si le nom ne suffit pas. */
export async function proposerFiches(nom: string, telephone: string | null): Promise<FicheGoogle[] | null> {
  const parNom = nom.trim().length >= RECHERCHE_MIN ? await chercherFiches(nom.trim(), telephone) : []
  if (parNom === null || parNom.some(f => f.memeTelephone) || !telephone) return parNom
  const parNumero = (await chercherFiches(telephone, telephone))?.filter(f => f.memeTelephone) ?? []
  return [...parNumero, ...parNom.filter(f => !parNumero.some(n => n.id === f.id))].slice(0, FICHES_MAX)
}

/** Lettres, chiffres, tiret et souligné : rien qui puisse changer l'adresse appelée chez Google. */
const FORMAT_ID = /^[A-Za-z0-9_-]{10,200}$/

export async function verifierFiche(id: string): Promise<'ok' | 'invalide' | 'panne'> {
  if (!FORMAT_ID.test(id)) return 'invalide'
  const r = await fetchPlaces<Lieu>(`places/${encodeURIComponent(id)}`, 'id,types', 'places.verification')
  if (!r) return 'panne'
  return 'data' in r && estEntreprise(r.data.types) ? 'ok' : 'invalide'
}
