import { BESOIN_MAX } from '@/lib/demandesDevis'
import { normalizePhone } from '@/lib/phone'
import { SLUG_DEMO } from '@/lib/slugDemo'

// « Relier mes outils » (Alexandre, 2026-12-28) : les demandes des formulaires de publicité arrivent dans les demandes de devis, et
// WashBoard prévient l'outil du laveur à chaque réservation. Règles pures, sans accès à la base (voir liaisonServeur.ts).

/** Ouvert à tous le 2026-12-31 (Alexandre), dès le Starter comme Claude et ChatGPT : l'offre est vérifiée à part (`facturation`). `false` le referme partout sauf sur nos comptes. */
const LIAISON_OUVERTE_A_TOUS = true
const LIAISON_COMPTES: readonly string[] = ['autonettoyage', 'autonett-test', 'kookii-clean-test']

export const liaisonOuverte = (slug: string | null | undefined): boolean => !!slug && slug !== SLUG_DEMO && (LIAISON_OUVERTE_A_TOUS || LIAISON_COMPTES.includes(slug))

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

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const nettoyerNom = (cle: string) => cle.replace(/([a-z])([A-Z])/g, '$1_$2').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '')

// Les noms de champs de Meta, de Google Ads et ceux qu'on choisit d'habitude dans Make, Zapier ou Google Sheets.
const CHAMPS = {
  nom: ['nom_complet', 'full_name', 'fullname', 'name', 'nom', 'client', 'client_name', 'nom_et_prenom', 'prenom_et_nom'],
  prenom: ['prenom', 'first_name', 'firstname', 'first'],
  famille: ['last_name', 'lastname', 'last', 'nom_de_famille'],
  email: ['email', 'e_mail', 'mail', 'adresse_e_mail', 'adresse_email', 'courriel', 'user_email', 'client_email'],
  telephone: ['telephone', 'tel', 'phone', 'phone_number', 'numero_de_telephone', 'numero', 'mobile', 'portable', 'whatsapp', 'user_phone', 'client_phone'],
  adresse: ['adresse', 'address', 'adresse_complete', 'street_address', 'rue'],
  code_postal: ['code_postal', 'postal_code', 'post_code', 'zip', 'zip_code', 'cp'],
  ville: ['ville', 'city'],
  objet: ['objet', 'prestation', 'service', 'type_de_prestation'],
  besoin: ['besoin', 'message', 'description', 'commentaire', 'details'],
  source: ['source', 'campagne', 'campaign_name', 'form_name'],
  reference: ['reference', 'leadgen_id', 'lead_id', 'response_id', 'submission_id'],
} as const
type Champ = keyof typeof CHAMPS

/** Quand le nom exact est inconnu (« Quel est votre numéro de téléphone ? ») : le premier champ qui ressemble est pris. */
const RESSEMBLE: [Champ, (cle: string, valeur: string) => boolean][] = [
  ['email', (_, v) => EMAIL.test(v)],
  ['telephone', (c, v) => /tel|phone|mobile|portable|whatsapp|numero/.test(c) && !!normalizePhone(v.replace(/^p:/i, ''))],
  ['prenom', c => /(^|_)(prenom|first_name)(_|$)/.test(c) && !/(^|_)nom(_|$)/.test(c)],
  ['nom', c => /(^|_)(nom|name)(_|$)/.test(c) && !/entreprise|societe|company|form|campa|page/.test(c)],
  ['code_postal', c => /code_postal|postal_code|zip/.test(c)],
  ['adresse', (c, v) => /(^|_)(adresse|address)(_|$)/.test(c) && !/(^|_)(ip|url|site|web)(_|$)|mail/.test(c) && v.length > 5],
  ['ville', c => /(^|_)(ville|city)(_|$)/.test(c)],
  ['objet', c => /(^|_)prestation(_|$)/.test(c)],
]

/** Renseignements techniques des régies et des outils de formulaire : inutiles au laveur. */
const IGNORES = new Set(['id', 'created_time', 'ad_id', 'ad_name', 'adset_id', 'adset_name', 'campaign_id', 'form_id', 'page_id', 'is_organic', 'platform', 'leadgen', 'object', 'google_key', 'gcl_id', 'api_version', 'lead_status', 'test', 'essai',
  'is_test', 'adgroup_id', 'creative_id', 'asset_group_id', 'lead_stage', 'lead_submit_time', 'lead_source', 'event_id', 'event_type', 'created_at', 'submitted_at', 'landed_at',
  'respondent_id', 'submission_pdf_url', 'submission_preview_url', 'token'])

const estObjet = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)

const texte = (v: unknown): string => {
  if (typeof v === 'string') return v.trim()
  if (typeof v === 'number' || typeof v === 'boolean') return String(v)
  if (Array.isArray(v)) return v.map(texte).filter(Boolean).join(', ')
  // Un choix ou un fichier joint : son libellé ou son lien.
  if (estObjet(v)) return texte(v.labels ?? v.label ?? v.text ?? v.url ?? v.title ?? null)
  return ''
}

/** Une question et sa réponse, telles que les rangent Meta, Google Ads, Tally et Typeform. `null` : ce n'en est pas une. */
function questionReponse(v: Record<string, unknown>, titres: Map<string, string>): [string, string] | null {
  if (estObjet(v.field) && typeof v.type === 'string') { // Typeform : la question est écrite ailleurs, la réponse porte le nom de son type.
    return [titres.get(texte(v.field.id)) ?? (texte(v.field.ref) || 'question'), texte(v[v.type])]
  }
  const nom = texte(v.name ?? v.column_id ?? v.column_name ?? v.label ?? v.title ?? v.question ?? v.key)
  const valeur = v.values ?? v.value ?? v.string_value ?? v.answer
  if (!nom || (valeur === undefined && !('value' in v))) return null
  // Tally répète chaque case à cocher en vrai/faux après la réponse complète, et donne les choix par numéro.
  if (v.type === 'CHECKBOXES' && typeof valeur === 'boolean') return [nom, '']
  const options = Array.isArray(v.options) ? v.options.filter(estObjet) : []
  const lire = (x: unknown) => texte(options.find(o => o.id === x) ?? x)
  return [nom, Array.isArray(valeur) ? valeur.map(lire).filter(Boolean).join(', ') : lire(valeur)]
}

const PROFONDEUR_MAX = 6
/** Un « name » rangé sous l'un d'eux est celui du formulaire ou de la pub, pas celui du client. */
const CONTENANTS = new Set(['form', 'campaign', 'page', 'ad', 'adset'])

/** Aplatit la demande, quelle que soit la façon dont l'outil l'a rangée : champs simples, objets emboîtés, listes de questions. */
function aplatir(corps: Record<string, unknown>): [string, string][] {
  const sortie: [string, string][] = []
  const titres = new Map<string, string>()
  const definition = estObjet(corps.form_response) ? corps.form_response.definition : null
  if (estObjet(definition) && Array.isArray(definition.fields)) for (const q of definition.fields.filter(estObjet)) titres.set(texte(q.id), texte(q.title))

  const parcourir = (objet: Record<string, unknown>, parent: string, niveau: number) => {
    for (const [cle, valeur] of Object.entries(objet)) {
      if (cle === 'definition') continue
      if (Array.isArray(valeur) && valeur.some(estObjet)) {
        for (const v of valeur.filter(estObjet)) {
          const lue = questionReponse(v, titres)
          if (lue) sortie.push(lue)
          else if (niveau < PROFONDEUR_MAX) parcourir(v, cle, niveau + 1)
        }
      } else if (estObjet(valeur)) {
        if (niveau < PROFONDEUR_MAX) parcourir(valeur, cle, niveau + 1)
      } else sortie.push([CONTENANTS.has(parent) ? `${parent}_${cle}` : cle, texte(valeur)])
    }
  }
  parcourir(corps, '', 0)
  return sortie.filter(([, v]) => v)
}

/** Ce que WashBoard comprend de la demande reçue. Rien n'est perdu : un champ inconnu rejoint l'explication, avec son nom. */
export function lireDemandeRecue(corps: Record<string, unknown>): { ok: true; demande: DemandeRecue } | { ok: false; erreur: string } {
  const lus: Partial<Record<Champ, string>> = {}
  const autres: string[] = []
  const inconnus: [string, string, string][] = []
  for (const [brut, valeur] of aplatir(corps)) {
    const cle = nettoyerNom(brut)
    if (IGNORES.has(cle)) continue
    const champ = (Object.keys(CHAMPS) as Champ[]).find(c => (CHAMPS[c] as readonly string[]).includes(cle))
    if (champ && !lus[champ]) lus[champ] = valeur
    else if (champ !== 'reference' && lus[champ as Champ] !== valeur) inconnus.push([brut, cle, valeur])
  }
  // Les noms exacts d'abord, les ressemblances ensuite.
  for (const [brut, cle, valeur] of inconnus) {
    const champ = RESSEMBLE.find(([c, va]) => !lus[c] && va(cle, valeur))?.[0]
    if (champ) lus[champ] = valeur
    else autres.push(`${brut.replace(/_/g, ' ').trim()} : ${valeur}`)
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
