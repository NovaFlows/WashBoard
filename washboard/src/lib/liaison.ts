import { BESOIN_MAX } from '@/lib/demandesDevis'
import { normalizePhone } from '@/lib/phone'

// « Relier mes outils » (Alexandre, 2026-12-28) : les demandes des formulaires de publicité arrivent dans les demandes de devis, et
// WashBoard prévient l'outil du laveur à chaque réservation. Règles pures, sans accès à la base (voir liaisonServeur.ts).

/** En essai sur les comptes de l'équipe. La recette de Kookii Clean s'ajoute ici quand AutoNett est validé. */
const LIAISON_OUVERTE_A_TOUS = false
const LIAISON_COMPTES: readonly string[] = ['autonettoyage', 'autonett-test']

export const liaisonOuverte = (slug: string | null | undefined): boolean => !!slug && (LIAISON_OUVERTE_A_TOUS || LIAISON_COMPTES.includes(slug))

export type EtatLiaison = {
  reception: boolean
  /** Adresse secrète où déposer une demande ; `null` tant que la réception est coupée. */
  adresseDepot: string | null
  derniereDemande: string | null
  adresseAlerte: string | null
  secretAlerte: string | null
  derniereAlerte: string | null
  derniereAlerteOk: boolean | null
}

export type DemandeRecue = {
  nom: string
  email: string
  telephone: string
  adresse: string
  objet: string
  besoin: string
  source: string | null
  reference: string | null
}

const nettoyerNom = (cle: string) => cle.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '')

// Les noms de champs de Meta, de Google Ads et ceux qu'on choisit d'habitude dans Make, Zapier ou Google Sheets.
const CHAMPS = {
  nom: ['nom_complet', 'full_name', 'fullname', 'name', 'nom', 'client', 'client_name', 'nom_et_prenom', 'prenom_et_nom'],
  prenom: ['prenom', 'first_name', 'firstname'],
  famille: ['last_name', 'lastname', 'nom_de_famille'],
  email: ['email', 'e_mail', 'mail', 'adresse_e_mail', 'adresse_email', 'courriel', 'user_email', 'client_email'],
  telephone: ['telephone', 'tel', 'phone', 'phone_number', 'numero_de_telephone', 'numero', 'mobile', 'portable', 'whatsapp', 'user_phone', 'client_phone'],
  adresse: ['adresse', 'address', 'adresse_complete', 'street_address', 'rue'],
  code_postal: ['code_postal', 'postal_code', 'post_code', 'zip', 'zip_code', 'cp'],
  ville: ['ville', 'city'],
  objet: ['objet', 'prestation', 'service', 'type_de_prestation'],
  besoin: ['besoin', 'message', 'description', 'commentaire', 'details'],
  source: ['source', 'campagne', 'campaign_name', 'form_name'],
  reference: ['reference', 'leadgen_id', 'lead_id'],
} as const
type Champ = keyof typeof CHAMPS

/** Renseignements techniques des régies : inutiles au laveur. */
const IGNORES = new Set(['id', 'created_time', 'ad_id', 'ad_name', 'adset_id', 'adset_name', 'campaign_id', 'form_id', 'page_id', 'is_organic', 'platform', 'leadgen', 'object', 'google_key', 'gcl_id', 'api_version', 'lead_status', 'test', 'essai'])

const texte = (v: unknown): string => {
  if (typeof v === 'string') return v.trim()
  if (typeof v === 'number' || typeof v === 'boolean') return String(v)
  if (Array.isArray(v)) return v.map(texte).filter(Boolean).join(', ')
  return ''
}

/** Aplatit les formes reçues : champs simples, `field_data` de Meta, `user_column_data` de Google Ads, ou un objet rangé sous `data`. */
function aplatir(corps: Record<string, unknown>): [string, string][] {
  const sortie: [string, string][] = []
  for (const [cle, valeur] of Object.entries(corps)) {
    if (Array.isArray(valeur) && valeur.some(v => v !== null && typeof v === 'object')) {
      for (const v of valeur as Record<string, unknown>[]) {
        if (!v || typeof v !== 'object') continue
        const nom = texte(v.name ?? v.column_id ?? v.column_name)
        if (nom) sortie.push([nom, texte(v.values ?? v.value ?? v.string_value)])
      }
    } else if (valeur && typeof valeur === 'object' && !Array.isArray(valeur)) {
      for (const [c, v] of Object.entries(valeur as Record<string, unknown>)) sortie.push([c, texte(v)])
    } else sortie.push([cle, texte(valeur)])
  }
  return sortie.filter(([, v]) => v)
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Ce que WashBoard comprend de la demande reçue. Rien n'est perdu : un champ inconnu rejoint l'explication, avec son nom. */
export function lireDemandeRecue(corps: Record<string, unknown>): { ok: true; demande: DemandeRecue } | { ok: false; erreur: string } {
  const lus: Partial<Record<Champ, string>> = {}
  const autres: string[] = []
  for (const [brut, valeur] of aplatir(corps)) {
    const cle = nettoyerNom(brut)
    if (IGNORES.has(cle)) continue
    const champ = (Object.keys(CHAMPS) as Champ[]).find(c => (CHAMPS[c] as readonly string[]).includes(cle))
    if (champ && !lus[champ]) lus[champ] = valeur
    else if (lus[champ as Champ] !== valeur) autres.push(`${brut.replace(/_/g, ' ').trim()} : ${valeur}`)
  }

  const nom = lus.famille || lus.prenom
    ? [...new Set([lus.prenom, lus.famille ?? lus.nom])].filter(Boolean).join(' ')
    : lus.nom ?? ''
  const emailBrut = (lus.email ?? '').toLowerCase()
  const email = EMAIL.test(emailBrut) && emailBrut.length <= 200 ? emailBrut : ''
  // Les exports de Meta écrivent « p:+33612345678 ».
  const telBrut = (lus.telephone ?? '').replace(/^p:/i, '')
  const telephone = normalizePhone(telBrut) ?? ''
  if (!email && !telephone) return { ok: false, erreur: 'Il faut au moins un téléphone ou un e-mail valide.' }
  // Une coordonnée illisible reste sous les yeux du laveur.
  if (telBrut && !telephone) autres.push(`Téléphone : ${telBrut}`)
  if (emailBrut && !email) autres.push(`E-mail : ${emailBrut}`)

  // Une ville seule n'est pas une adresse où aller laver : le client donnera la sienne en acceptant le devis.
  const lieu = [lus.code_postal, lus.ville].filter(Boolean).join(' ')
  const adresse = lus.adresse ? [lus.adresse, lieu].filter(Boolean).join(', ') : ''
  if (!adresse && lieu) autres.push(`Ville : ${lieu}`)

  return {
    ok: true,
    demande: {
      nom: (nom || email || telephone).slice(0, 100), email, telephone, adresse: adresse.slice(0, 300),
      objet: (lus.objet ?? 'À préciser').slice(0, 60),
      besoin: [lus.besoin, ...autres].filter(Boolean).join('\n').slice(0, BESOIN_MAX),
      source: lus.source?.slice(0, 80) ?? null, reference: lus.reference?.slice(0, 120) ?? null,
    },
  }
}

export type EvenementAlerte = 'reservation.creee' | 'reservation.annulee' | 'essai'

export const MESSAGE_LIAISON_EN_ATTENTE = 'Cette fonction attend une dernière mise en service. Rien n’est cassé de votre côté.'
