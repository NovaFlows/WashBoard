import { whatsappDigits } from '@/lib/phone'

// Retrouver sa carte de fidélité à tout moment (demande d'un laveur de Guyane, 2026-12-28) : trois
// façons de ne plus devoir chercher un vieil e-mail. Tout ce qui se calcule sans écran est ici :
//  - le lien WhatsApp que le laveur envoie à son client ;
//  - le repère gardé sur le téléphone du client (la page de réservation affiche alors « Ma carte ») ;
//  - le petit « site installable » de la carte (manifeste et icône), propre à chaque client.

// ── WhatsApp ────────────────────────────────────────────────────────────────

/** `https://wa.me/…` prérempli, ou `null` quand le numéro n'est pas utilisable. */
export function lienWhatsAppCarte(telephone: string | null | undefined, texte: string): string | null {
  const chiffres = telephone ? whatsappDigits(telephone) : ''
  if (chiffres.length < 8) return null
  return `https://wa.me/${chiffres}?text=${encodeURIComponent(texte)}`
}

// ── Repère sur le téléphone ─────────────────────────────────────────────────

const PREFIXE_REPERE = 'wb-carte:'
/** Un jeton de carte est long et sans caractère spécial : on ne range rien d'autre. */
const FORME_JETON = /^[A-Za-z0-9_-]{16,128}$/

export function cleRepereCarte(slug: string): string {
  return `${PREFIXE_REPERE}${slug}`
}

export function jetonRetenuValide(valeur: string | null | undefined): valeur is string {
  return !!valeur && FORME_JETON.test(valeur)
}

// ── Carte installable ───────────────────────────────────────────────────────

const COULEUR_PAR_DEFAUT = '#1651E8'

/** La couleur de marque du laveur si c'est bien un code `#rrggbb`, sinon le bleu WashBoard. */
export function couleurMarque(brute: unknown): string {
  return typeof brute === 'string' && /^#[0-9a-fA-F]{6}$/.test(brute.trim()) ? brute.trim() : COULEUR_PAR_DEFAUT
}

/** Blanc ou encre selon la clarté du fond, pour que la lettre de l'icône reste lisible. */
export function texteSurFond(fond: string): string {
  const n = parseInt(couleurMarque(fond).slice(1), 16)
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  return (0.299 * r + 0.587 * g + 0.114 * b) > 160 ? '#16161A' : '#FFFFFF'
}

/** La lettre de l'icône : la première lettre ou le premier chiffre du nom, en majuscule. L'alphabet de
 *  l'image générée est latin : tout autre caractère donne un carré vide, on retombe alors sur « W ». */
export function initialeIcone(nom: string | null | undefined): string {
  const c = (nom ?? '').trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').match(/[A-Za-z0-9]/)
  return c ? c[0].toUpperCase() : 'W'
}

/** Le manifeste de la carte d'UN client : l'application installée s'ouvre sur sa carte, rien d'autre. */
export function manifesteCarte(jeton: string, nomLaveur: string, couleur: unknown) {
  const fond = couleurMarque(couleur)
  const adresse = `/fidelite/${jeton}`
  const icone = (taille: number, but: 'any' | 'maskable') => ({
    src: `${adresse}/icone?taille=${taille}${but === 'maskable' ? '&masque=1' : ''}`,
    sizes: `${taille}x${taille}`,
    type: 'image/png',
    purpose: but,
  })
  return {
    id: adresse,
    name: nomLaveur,
    short_name: nomLaveur.length > 12 ? nomLaveur.slice(0, 12).trim() : nomLaveur,
    description: `Ma carte de fidélité — ${nomLaveur}`,
    lang: 'fr',
    start_url: adresse,
    scope: adresse,
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#F6F5F3',
    theme_color: fond,
    icons: [icone(192, 'any'), icone(512, 'any'), icone(512, 'maskable')],
  }
}
