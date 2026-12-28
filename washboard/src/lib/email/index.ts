import { TEXTE_REFUS } from '@/lib/demandesDevis'
import { Resend } from 'resend'
import type { VehicleItem } from '@/types'
import { escapeHtml } from '@/lib/escapeHtml'
import { formatPhone } from '@/lib/phone'
import { FUSEAU } from '@/lib/dateUtils'
import { adresseAvecLieu, libelleAdresse } from '@/lib/centreAuto'
import { trustedOrigin } from '@/lib/appOrigin'
import { assistanceThreadUrl } from '@/lib/supportMapping'
import { PLAN_PRICES, BOOKING_QUOTA, SITE_URL_FALLBACK, formatEuros } from '@/lib/plan'
import { teintesCarte } from '@/lib/carteFidelite'
import type { SituationAcompte } from '@/lib/annulationClient'
import {
  COULEUR, POLICE, MONO, page, enteteWashBoard, enteteLaveur, iconeTitre, titre, paragraphe,
  bouton, boutonEnLigne, details, encadre, bloc, etiquette, inerte, type LigneDetail,
} from './gabarit'

/** Client d'envoi, créé à chaque appel : la clé est lue au moment de l'envoi, pas au chargement du module. */
function clientResend(): Resend {
  return new Resend(process.env.RESEND_API_KEY)
}

/** Origine des images (logo, icônes) pour les emails qui ne reçoivent pas `appUrl`. */
function origineImages(): string {
  return process.env.NEXT_PUBLIC_APP_URL ?? SITE_URL_FALLBACK
}

const QUESTIONS = 'Des questions ? Écrivez-nous à novaflows.pro@gmail.com'

/** L'étoile du créneau optimisé (l'ancien caractère étoile), dessinée. */
function etoileCreneau(base: string, alt: string): string {
  return `<img src="${base}/email/etoile.png" width="14" height="14" alt="${alt}" style="display:inline-block;vertical-align:-2px;border:0;">`
}

/** L'adresse dans un email au client : la sienne, sans lien ; celle du centre auto du laveur, laissée telle quelle
 *  (la messagerie en fait un lien vers l'itinéraire, utile ici). */
function adressePourClient(adresse: string, lieu: unknown): string {
  return lieu === 'centre' ? escapeHtml(adresse) : inerte(adresse)
}

function formatVehicle(type?: string, count?: number): string | null {
  if (!type) return null
  const labels: Record<string, string> = {
    citadine: 'Citadine', citadine_2p: 'Citadine 2p', berline: 'Berline',
    SUV: 'SUV / 4x4', monospace: 'Monospace', utilitaire: 'Utilitaire',
  }
  const label = labels[type] ?? type
  return count && count > 1 ? `${label} ×${count}` : label
}

// Type, modèles et options arrivent tels que le client les a envoyés au formulaire de
// réservation : échappés ici, sinon un modèle « <a href=…> » partait en lien cliquable.
function vehiclesHtml(items: VehicleItem[]): string {
  return items.map(v => {
    const label = formatVehicle(v.type, v.count) ?? v.type
    const mdls  = (v.models ?? []).filter(Boolean)
    const sub   = mdls.length ? `<br/><span style="font-size:13px;color:${COULEUR.gris};font-weight:500;">${escapeHtml(mdls.join(' · '))}</span>` : ''
    return `<span style="display:block;">${escapeHtml(label)}${sub}</span>`
  }).join('')
}

/** Petit encadré blanc à l'intérieur d'un bloc papier (moyens de paiement de l'acompte). */
function sousBloc(html: string): string {
  return `<div style="margin-top:10px;padding:12px 14px;background:${COULEUR.carte};border:1px solid ${COULEUR.filet};border-radius:10px;font-family:${POLICE};font-size:13.5px;color:${COULEUR.encre};line-height:1.6;">${html}</div>`
}

/** Ce qui est dû à titre d'acompte et comment le payer (voir lib/acompte.ts). */
type AcompteDu = { montant: number; liens: { libelle: string; url: string }[]; virement?: { titulaire: string; iban: string; reference: string } | null; wero?: { telephone: string; lien: string | null } | null }

/** Bloc acompte commun à « Demande reçue » et au rappel avant l'échéance : montant, lignes
 *  d'explication (texte brut, échappé ici), puis les moyens de paiement du laveur. */
function blocAcompte(a: AcompteDu, lignes: string[]): string {
  return bloc(`
<p style="margin:0 0 6px;font-size:15px;font-weight:700;color:${COULEUR.encre};">Acompte à régler : ${formatEuros(a.montant)} €</p>
${lignes.map(c => `<p style="margin:0 0 4px;font-size:13.5px;color:${COULEUR.gris};line-height:1.5;">${escapeHtml(c)}</p>`).join('')}
${a.wero ? sousBloc(`<strong>Par Wero</strong><br>
Envoyez ${formatEuros(a.montant)} € avec Wero, depuis l’application de votre banque, au <strong style="white-space:nowrap;">${escapeHtml(a.wero.telephone)}</strong>.
${a.wero.lien ? `<br>${boutonEnLigne('Payer avec Wero', escapeHtml(a.wero.lien))}` : ''}`) : ''}
${a.virement ? sousBloc(`<strong>Par virement</strong><br>
Titulaire : ${escapeHtml(a.virement.titulaire)}<br>
IBAN : <span style="font-family:${MONO};">${escapeHtml(a.virement.iban)}</span><br>
Montant : ${formatEuros(a.montant)} €<br>
Libellé à indiquer : <strong style="font-family:${MONO};">${escapeHtml(a.virement.reference)}</strong>`) : ''}
${a.liens.map(l => boutonEnLigne(`Payer avec ${escapeHtml(l.libelle)}`, escapeHtml(l.url))).join('')}`)
}

/** « Un empêchement ? » + lien d'annulation, au bas des emails de réservation. Le délai de 24 h est fixe
 *  (lib/annulationClient.ts) ; vide sans lien. */
function phraseLienAnnulation(lien: string | null | undefined): string {
  if (!lien) return ''
  return paragraphe(`Un empêchement ? Vous pouvez <a href="${escapeHtml(lien)}" style="color:${COULEUR.encre};font-weight:700;">annuler votre réservation</a> jusqu’à 24 h avant le rendez-vous.`, { ton: 'gris', marge: '18px 0 0' })
}

// ── Email 1 : accusé de réception (statut pending) ────────────────────────
type SendRequestParams = {
  to: string
  /** Fuseau du laveur (lib/fuseaux.ts) ; absent = Paris. */
  fuseau?: string
  clientName: string
  washerName: string
  serviceName: string
  servicePrice: number
  isSmartSlot?: boolean
  smartDiscount?: number
  address: string
  /** 'centre' : le client vient au centre auto du laveur (lib/centreAuto.ts). */
  lieu?: string | null
  scheduledAt: string
  bookingId: string
  vehicleType?: string
  vehicleCount?: number
  vehiclesDetail?: VehicleItem[]
  notes?: string
  selectedAddons?: Array<{ label: string; price: number }>
  /** Carte de fidélité du client chez ce laveur (lib/fidelite.ts). */
  fidelite?: { url: string; progression: number; requis: number; phrase: string }
  /** Acompte demandé par le laveur, payé par SON lien (voir lib/acompte.ts). */
  acompte?: AcompteDu & { conditions: string[] }
  /** Lien « Annuler ma réservation » (lib/bookingToken.ts) ; absent = pas de ligne d'annulation. */
  lienAnnulation?: string | null
}

export async function sendBookingRequest(params: SendRequestParams) {
  const resend = clientResend()
  const base = origineImages()

  const date         = new Date(params.scheduledAt)
  const formattedDate = date.toLocaleDateString('fr-FR', { timeZone: params.fuseau ?? FUSEAU, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  const time          = date.toLocaleTimeString('fr-FR', { timeZone: params.fuseau ?? FUSEAU, hour: '2-digit', minute: '2-digit' })
  const ref           = params.bookingId.slice(0, 8).toUpperCase()
  const discount      = Number(params.smartDiscount ?? 0)
  const finalPrice    = params.isSmartSlot && discount > 0 ? Math.max(0, params.servicePrice - discount) : params.servicePrice
  const priceStr      = Number.isInteger(finalPrice) ? String(finalPrice) : finalPrice.toFixed(2)
  const vehicleContent1 = params.vehiclesDetail?.length
    ? vehiclesHtml(params.vehiclesDetail)
    : (escapeHtml(formatVehicle(params.vehicleType, params.vehicleCount)) || null)

  const lignes: LigneDetail[] = [
    { libelle: 'Prestation', valeur: escapeHtml(params.serviceName) },
    ...(vehicleContent1 ? [{ libelle: 'Véhicule(s)', valeur: vehicleContent1 }] : []),
    ...(params.selectedAddons?.length ? [{ libelle: 'Options', valeur: escapeHtml(params.selectedAddons.map(a => a.label).join(' · ')) }] : []),
    { libelle: 'Date', valeur: formattedDate },
    { libelle: 'Heure', valeur: time },
    { libelle: libelleAdresse(params.lieu), valeur: adressePourClient(params.address, params.lieu) },
    ...(params.notes ? [{ libelle: 'Notes', gauche: true, valeur: `<span style="font-size:13px;font-weight:400;font-style:italic;color:${COULEUR.gris};">${escapeHtml(params.notes)}</span>` }] : []),
    { libelle: 'Montant estimé', fort: true, valeur: `${inerte(`${priceStr}€`)}${params.isSmartSlot && discount > 0 ? ` ${etoileCreneau(base, 'créneau optimisé')}` : ''} <span style="font-weight:400;color:${COULEUR.gris};">(sur place)</span>` },
  ]

  const acompte = params.acompte ? blocAcompte(params.acompte, params.acompte.conditions) : ''

  const fidelite = params.fidelite ? bloc(`
<p style="margin:0 0 6px;font-size:15px;font-weight:700;color:${COULEUR.encre};">Votre carte de fidélité : ${params.fidelite.progression} / ${params.fidelite.requis}</p>
<p style="margin:0 0 10px;font-size:13.5px;color:${COULEUR.gris};line-height:1.5;">${escapeHtml(params.fidelite.phrase)}</p>
<a href="${escapeHtml(params.fidelite.url)}" style="font-size:14px;font-weight:700;color:${COULEUR.encre};">Voir ma carte</a>`) : ''

  return resend.emails.send({
    from: `WashBoard <noreply@washboard.fr>`,
    to: params.to,
    subject: `Demande reçue — en attente de confirmation (Réf. ${ref})`,
    html: page({
      titre: 'Demande reçue',
      entete: enteteLaveur(escapeHtml(params.washerName)),
      contenu: `
${titre({ texte: 'Demande reçue', sousTitre: `En attente de confirmation par ${escapeHtml(params.washerName)}` })}
${paragraphe(`Bonjour <strong>${escapeHtml(params.clientName)}</strong>,`, { marge: '0 0 8px' })}
${paragraphe(`Votre demande de réservation a bien été reçue. <strong>${escapeHtml(params.washerName)}</strong> va la confirmer dans les plus brefs délais.
Vous recevrez un email de confirmation dès que c&apos;est accepté.`, { marge: '0 0 20px' })}
${details(lignes)}
${acompte}
${fidelite}
${paragraphe(`Référence de votre demande : <strong style="font-family:${MONO};color:${COULEUR.encre};">${ref}</strong>`, { ton: 'gris', marge: '0' })}
${phraseLienAnnulation(params.lienAnnulation)}`,
      pied: 'Ce message est un accusé de réception automatique. Un email de confirmation suivra si votre prestataire accepte.',
    }),
  })
}

// ── Email 2 : rendez-vous confirmé (statut confirmed) ───────────────────────
type SendConfirmationParams = {
  to: string
  /** Fuseau du laveur (lib/fuseaux.ts) ; absent = Paris. */
  fuseau?: string
  clientName: string
  clientEmail: string
  washerName: string
  washerPhone?: string | null
  serviceName: string
  vehicleType?: string
  vehicleCount?: number
  vehiclesDetail?: VehicleItem[]
  notes?: string
  servicePrice: number
  isSmartSlot?: boolean
  smartDiscount?: number
  address: string
  lieu?: string | null
  scheduledAt: string
  bookingId: string
  /** Acompte déjà versé : déduit de ce qui reste à régler sur place. */
  acompteRegle?: number
  /** Jeton d'accès au PDF (voir bookingToken). Requis et non optionnel : un appel qui
   *  l'oublierait enverrait un lien que le client ne pourra plus ouvrir si la réservation
   *  est verrouillée — mieux vaut que ça ne compile pas. `null` seulement si la clé manque. */
  jeton: string | null
  appUrl?: string
  /** Lien « Annuler ma réservation » (lib/bookingToken.ts) ; absent = pas de ligne d'annulation. */
  lienAnnulation?: string | null
}

export async function sendBookingConfirmation(params: SendConfirmationParams) {
  const resend = clientResend()

  const date = new Date(params.scheduledAt)
  const formattedDate = date.toLocaleDateString('fr-FR', { timeZone: params.fuseau ?? FUSEAU,
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  })
  const time = date.toLocaleTimeString('fr-FR', { timeZone: params.fuseau ?? FUSEAU, hour: '2-digit', minute: '2-digit' })
  const today = new Date().toLocaleDateString('fr-FR', { timeZone: params.fuseau ?? FUSEAU, day: 'numeric', month: 'long', year: 'numeric' })

  const ref       = params.bookingId.slice(0, 8).toUpperCase()
  const discount  = Number(params.smartDiscount ?? 0)
  const finalPrice = params.isSmartSlot && discount > 0
    ? Math.max(0, params.servicePrice - discount)
    : params.servicePrice
  const acompte = Math.min(finalPrice, Math.max(0, params.acompteRegle ?? 0))
  const finalPriceStr = Number.isInteger(finalPrice) ? String(finalPrice) : finalPrice.toFixed(2)
  const basePriceStr  = Number.isInteger(params.servicePrice) ? String(params.servicePrice) : params.servicePrice.toFixed(2)

  const appUrl    = params.appUrl ?? process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000'
  const pdfUrl    = `${appUrl}/api/bookings/${params.bookingId}/pdf${params.jeton ? `?jeton=${params.jeton}` : ''}`
  const vehicleStr   = params.vehiclesDetail?.length
    ? params.vehiclesDetail.map(v => {
        const lbl  = formatVehicle(v.type, v.count) ?? v.type
        const mdls = (v.models ?? []).filter(Boolean)
        return mdls.length ? `${lbl} (${mdls.join(', ')})` : lbl
      }).join(', ')
    : (formatVehicle(params.vehicleType, params.vehicleCount) ?? '')
  const vehicleLabel = vehicleStr ? ` — ${escapeHtml(vehicleStr)}` : ''
  const optimise     = params.isSmartSlot && discount > 0
  const nom          = escapeHtml(params.washerName)
  const tel          = params.washerPhone ? escapeHtml(params.washerPhone) : ''

  const colonne = (libelle: string, corps: string, separe: boolean) =>
    `<td class="wb-col" width="33%" style="width:33%;padding:0 12px 0 ${separe ? '14px' : '0'};vertical-align:top;${separe ? `border-left:1px solid ${COULEUR.filet};` : ''}">
${etiquette(libelle, '0 0 6px')}
${corps}
</td>`

  const ligneMontant = (libelle: string, montant: string) => `
  <tr>
    <td style="padding:9px 12px 9px 0;font-size:14px;color:${COULEUR.gris};">${libelle}</td>
    <td style="padding:9px 0;text-align:right;white-space:nowrap;font-size:14px;font-weight:600;color:${COULEUR.encre};">${inerte(montant)}</td>
  </tr>`

  const contenu = `
${titre({ surtitre: `Réf. ${ref}`, texte: 'Rendez-vous confirmé' })}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;margin:4px 0 26px;"><tr>
${colonne('Prestataire', `<p style="margin:0;font-size:14px;font-weight:700;color:${COULEUR.encre};">${nom}</p>${tel ? `<p style="margin:3px 0 0;font-size:13px;color:${COULEUR.gris};">${tel}</p>` : ''}`, false)}
${colonne('Client', `<p style="margin:0;font-size:14px;font-weight:700;color:${COULEUR.encre};">${escapeHtml(params.clientName)}</p><p style="margin:3px 0 0;font-size:13px;color:${COULEUR.gris};word-break:break-all;">${inerte(params.clientEmail)}</p>`, true)}
${colonne('Date d&apos;émission', `<p style="margin:0;font-size:14px;font-weight:600;color:${COULEUR.encre};">${today}</p>`, true)}
</tr></table>

<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;font-family:${POLICE};">
  <tr>
    <td style="padding:0 0 8px;border-bottom:1px solid ${COULEUR.filet};">${etiquette('Désignation', '0')}</td>
    <td style="padding:0 0 8px;border-bottom:1px solid ${COULEUR.filet};text-align:right;white-space:nowrap;">${etiquette('Montant', '0')}</td>
  </tr>
  <tr>
    <td style="padding:16px 12px 16px 0;vertical-align:top;border-bottom:1px solid ${COULEUR.filet};">
      <p style="margin:0 0 4px;font-size:15px;font-weight:700;line-height:1.4;color:${COULEUR.encre};">${escapeHtml(params.serviceName)}${vehicleLabel}</p>
      <p style="margin:0 0 2px;font-size:13px;line-height:1.5;color:${COULEUR.gris};">${formattedDate} à ${time}</p>
      <p style="margin:0;font-size:13px;line-height:1.5;color:${COULEUR.gris};">${adressePourClient(adresseAvecLieu(params.address, params.lieu), params.lieu)}</p>
      ${optimise ? `<p style="margin:8px 0 0;font-size:12.5px;font-weight:600;color:${COULEUR.encre};">${etoileCreneau(appUrl, '')} Créneau optimisé (-${discount}€)</p>` : ''}
    </td>
    <td style="padding:16px 0;vertical-align:top;text-align:right;white-space:nowrap;border-bottom:1px solid ${COULEUR.filet};">
      ${optimise
        ? `<p style="margin:0 0 2px;font-size:13px;color:${COULEUR.grisPetit};text-decoration:line-through;">${inerte(`${basePriceStr}€`)}</p>
      <p style="margin:0;font-size:15px;font-weight:700;color:${COULEUR.encre};">${inerte(`${finalPriceStr}€`)}</p>`
        : `<p style="margin:0;font-size:15px;font-weight:700;color:${COULEUR.encre};">${inerte(`${finalPriceStr}€`)}</p>`}
    </td>
  </tr>
${acompte > 0 ? `${ligneMontant('Total', `${finalPriceStr}€`)}${ligneMontant('Acompte réglé', `−${formatEuros(acompte)}€`)}` : ''}  <tr>
    <td style="padding:14px 12px 0 0;border-top:2px solid ${COULEUR.encre};font-size:12.5px;font-weight:700;line-height:1.35;letter-spacing:.06em;color:${COULEUR.encre};">${acompte > 0 ? 'RESTE' : 'TOTAL'} À RÉGLER SUR PLACE</td>
    <td style="padding:12px 0 0;border-top:2px solid ${COULEUR.encre};text-align:right;white-space:nowrap;font-size:24px;font-weight:700;letter-spacing:-0.02em;font-stretch:108%;color:${COULEUR.encre};">${inerte(`${acompte > 0 ? formatEuros(Math.max(0, finalPrice - acompte)) : finalPriceStr}€`)}</td>
  </tr>
</table>
<div style="height:24px;line-height:24px;font-size:0;">&nbsp;</div>
${params.notes ? bloc(`${etiquette('Notes du client', '0 0 4px')}<p style="margin:0;font-size:14px;line-height:1.5;font-style:italic;color:${COULEUR.encre};">${escapeHtml(params.notes)}</p>`) : ''}
${encadre(`<strong>Cet email n’est pas une facture</strong><br><span style="font-weight:400;color:${COULEUR.gris};">Votre prestataire établit la facture une fois la prestation réalisée. Référence : <strong style="color:${COULEUR.encre};">${ref}</strong> · Émis le ${today}</span>`, 'neutre')}
${bouton('Télécharger la confirmation PDF', pdfUrl, 'sombre', '0')}
${phraseLienAnnulation(params.lienAnnulation)}`

  return resend.emails.send({
    from: `WashBoard <noreply@washboard.fr>`,
    to: params.to,
    subject: `Rendez-vous confirmé — ${params.washerName} (Réf. ${ref})`,
    html: page({
      titre: 'Rendez-vous confirmé',
      entete: enteteLaveur(nom, `Prestataire de nettoyage et d'entretien à domicile${tel ? `<br>${tel}` : ''}`),
      contenu,
      pied: 'Cet email a été généré automatiquement par WashBoard · Réservation de prestations à domicile',
    }),
  })
}

// ── Email 5 : relance client (rebooking) ─────────────────────────────────
type SendFollowupEmailParams = {
  to: string
  clientName: string
  washerName: string
  message: string
}

export async function sendFollowupEmail(params: SendFollowupEmailParams) {
  const resend = clientResend()

  return resend.emails.send({
    from: `${escapeHtml(params.washerName)} via WashBoard <noreply@washboard.fr>`,
    to: params.to,
    subject: `Un message de ${escapeHtml(params.washerName)}`,
    html: page({
      titre: `Un message de ${escapeHtml(params.washerName)}`,
      entete: enteteLaveur(escapeHtml(params.washerName)),
      contenu: `
${titre({ texte: `Un message de ${escapeHtml(params.washerName)}` })}
${paragraphe(escapeHtml(params.message), { marge: '0', style: 'white-space:pre-line;line-height:1.7;' })}`,
      pied: `Message envoyé via WashBoard pour le compte de ${escapeHtml(params.washerName)}`,
    }),
  })
}

// ── Email 4 : demande d'avis Google (suivi client) ────────────────────────
type SendReviewRequestParams = {
  to: string
  clientName: string
  washerName: string
  reviewUrl: string
}

export async function sendReviewRequest(params: SendReviewRequestParams) {
  const resend = clientResend()
  const base = origineImages()

  return resend.emails.send({
    from: `WashBoard <noreply@washboard.fr>`,
    to: params.to,
    subject: `Votre avis compte pour ${escapeHtml(params.washerName)}`,
    html: page({
      titre: 'Merci pour votre confiance !',
      entete: enteteLaveur(escapeHtml(params.washerName)),
      contenu: `
${titre({ texte: 'Merci pour votre confiance !', sousTitre: `Comment s'est passé votre lavage avec ${escapeHtml(params.washerName)} ?` })}
${paragraphe(`Bonjour <strong>${escapeHtml(params.clientName)}</strong>,`, { marge: '0 0 8px' })}
${paragraphe(`Votre véhicule est tout propre ? On espère que vous êtes satisfait·e !
Un petit avis Google aiderait énormément <strong>${escapeHtml(params.washerName)}</strong> — ça prend moins d'une minute.`, { marge: '0 0 22px' })}
<img src="${base}/email/etoiles.png" width="144" height="24" alt="" style="display:block;border:0;margin:0 0 24px;">
${bouton('Laisser un avis Google', escapeHtml(params.reviewUrl), 'sombre', '0')}
${paragraphe('Merci beaucoup pour votre soutien', { ton: 'gris', marge: '20px 0 0' })}`,
      pied: `Message envoyé via WashBoard pour le compte de ${escapeHtml(params.washerName)}`,
    }),
  })
}

// ── Email 5 : facture au client professionnel ─────────────────────────────
type SendFactureParams = {
  to: string
  clientName: string
  washerName: string
  numero: string
  bookingId: string
  /** Même règle que `SendConfirmationParams.jeton`. */
  jeton: string | null
  appUrl?: string
}

export async function sendFacture(params: SendFactureParams) {
  const resend = clientResend()
  const appUrl = params.appUrl ?? process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000'
  const url = `${appUrl}/api/bookings/${params.bookingId}/pdf${params.jeton ? `?jeton=${params.jeton}` : ''}`

  return resend.emails.send({
    from: `${escapeHtml(params.washerName)} via WashBoard <noreply@washboard.fr>`,
    to: params.to,
    subject: `Facture ${escapeHtml(params.numero)} — ${escapeHtml(params.washerName)}`,
    html: page({
      titre: `Facture ${escapeHtml(params.numero)}`,
      entete: enteteLaveur(escapeHtml(params.washerName)),
      contenu: `
${titre({ texte: `Facture ${escapeHtml(params.numero)}` })}
${paragraphe(`Bonjour <strong>${escapeHtml(params.clientName)}</strong>,`, { marge: '0 0 8px' })}
${paragraphe(`Merci pour votre confiance. Vous trouverez ci-dessous la facture de la prestation réalisée par
<strong>${escapeHtml(params.washerName)}</strong>.`, { marge: '0 0 24px' })}
${bouton('Télécharger la facture (PDF)', escapeHtml(url), 'sombre', '0')}`,
      pied: `Message envoyé via WashBoard pour le compte de ${escapeHtml(params.washerName)}`,
    }),
  })
}

// ── Email 6 : devis ou facture écrits à la main ───────────────────────────
//
// Envoyé à la demande du laveur, depuis l'écran « Devis et factures ». Le PDF part en PIÈCE
// JOINTE (demande d'Alexandre, 2026-09-27 : un client veut recevoir le document, pas un lien
// à aller chercher), ET le lien reste dans le message : la pièce jointe se perd dans un fil
// de discussion, le lien sert toujours la dernière version.
type SendDocumentParams = {
  to: string
  clientName: string
  washerName: string
  /** Réponses du client (acceptation d'un devis, question) : elles doivent arriver au laveur,
   *  pas dans le vide de `noreply@`. */
  washerEmail?: string | null
  genre: 'devis' | 'facture'
  numero: string
  documentId: string
  montantTtc: number
  /** Devis : jusqu'à quand le prix tient, déjà mis en forme (« 27 octobre 2026 »). */
  valableJusquau?: string | null
  /** Devis né d'une demande en ligne : page où le client l'accepte en choisissant son créneau (lib/bookingToken.ts, `lienDevis`). */
  lienReponse?: string | null
  /** Le PDF lui-même, joint au message. */
  piece?: { nom: string; contenu: Buffer } | null
  appUrl?: string
}

export async function sendDocument(params: SendDocumentParams) {
  const resend = clientResend()
  const appUrl = params.appUrl ?? process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000'
  const url = `${appUrl}/api/documents/${params.documentId}/pdf`
  const devis = params.genre === 'devis'
  const titreDoc = devis ? 'Devis' : 'Facture'
  const montant = `${params.montantTtc.toFixed(2).replace('.', ',')} €`

  return resend.emails.send({
    from: `${escapeHtml(params.washerName)} via WashBoard <noreply@washboard.fr>`,
    to: params.to,
    ...(params.washerEmail ? { replyTo: params.washerEmail } : {}),
    subject: `${titreDoc} ${escapeHtml(params.numero)} — ${escapeHtml(params.washerName)}`,
    ...(params.piece ? { attachments: [{ filename: params.piece.nom, content: params.piece.contenu }] } : {}),
    html: page({
      titre: `${titreDoc} ${escapeHtml(params.numero)}`,
      entete: enteteLaveur(escapeHtml(params.washerName)),
      contenu: `
${titre({ texte: `${titreDoc} ${escapeHtml(params.numero)}` })}
${paragraphe(`Bonjour <strong>${escapeHtml(params.clientName)}</strong>,`, { marge: '0 0 8px' })}
${paragraphe(devis
  ? `Voici le devis demandé à <strong>${escapeHtml(params.washerName)}</strong>, d'un montant de <strong>${montant}</strong>.`
  : `Merci pour votre confiance. Voici la facture de <strong>${escapeHtml(params.washerName)}</strong>, d'un montant de <strong>${montant}</strong>.`, { marge: '0 0 20px' })}
${devis && params.valableJusquau
  ? encadre(`Ce prix reste valable jusqu'au <strong>${escapeHtml(params.valableJusquau)}</strong>.${params.lienReponse ? '' : ' Pour l\'accepter, répondez simplement à cet email.'}`, 'neutre', '0 0 20px')
  : ''}
${paragraphe('Le PDF est joint à ce message.', { ton: 'gris', marge: '0 0 16px' })}
${params.lienReponse
  ? bouton('Voir mon devis et choisir un créneau', escapeHtml(params.lienReponse), 'sombre', '0')
  : bouton(`Ouvrir ${devis ? 'le devis' : 'la facture'} en ligne`, escapeHtml(url), 'sombre', '0')}`,
      pied: `Message envoyé via WashBoard pour le compte de ${escapeHtml(params.washerName)}`,
    }),
  })
}

/** Au laveur : un client demande un devis depuis sa page (lib/demandesDevis.ts). Les photos restent dans l'appli. */
export async function sendLaveurDemandeDevis({ to, washerName, demandeId, clientName, clientPhone, adresse, objet, besoin, photos }: {
  to: string; washerName: string; demandeId: string; clientName: string; clientPhone: string
  adresse: string; objet: string; besoin: string; photos: number
}) {
  const url = process.env.NEXT_PUBLIC_APP_URL ?? SITE_URL_FALLBACK
  return clientResend().emails.send({
    from: 'WashBoard <noreply@washboard.fr>',
    to,
    subject: `Demande de devis de ${escapeHtml(clientName)}`,
    html: page({
      titre: 'Demande de devis',
      entete: enteteWashBoard(url),
      contenu: `
${titre({ texte: 'Un client demande un devis', sousTitre: 'Il attend votre prix' })}
${paragraphe(`Bonjour <strong>${escapeHtml(washerName)}</strong>,`, { marge: '0 0 12px' })}
${details([
  { libelle: 'Client', valeur: escapeHtml(clientName) },
  ...(clientPhone ? [{ libelle: 'Téléphone', valeur: escapeHtml(clientPhone) }] : []),
  { libelle: 'À laver', valeur: escapeHtml(objet) },
  ...(adresse ? [{ libelle: 'Adresse', valeur: escapeHtml(adresse) }] : []),
  ...(photos > 0 ? [{ libelle: 'Photos', valeur: String(photos) }] : []),
])}
${besoin ? encadre(escapeHtml(besoin).replace(/\n/g, '<br/>'), 'neutre', '0 0 20px') : ''}
${bouton('Voir la demande →', `${url}/dashboard/chiffres/documents?demande=${demandeId}`, 'accent', '0')}`,
      pied: QUESTIONS,
    }),
  })
}

/** Au client : le laveur ne donne pas suite à sa demande de devis. */
export async function sendDevisDecline({ to, clientName, washerName }: { to: string; clientName: string; washerName: string }) {
  return clientResend().emails.send({
    from: `${escapeHtml(washerName)} via WashBoard <noreply@washboard.fr>`,
    to,
    subject: 'Votre demande de devis',
    html: page({
      titre: 'Votre demande de devis',
      entete: enteteLaveur(escapeHtml(washerName)),
      contenu: `
${titre({ texte: 'Votre demande de devis' })}
${paragraphe(`Bonjour <strong>${escapeHtml(clientName)}</strong>,`, { marge: '0 0 8px' })}
${paragraphe(TEXTE_REFUS[0], { marge: '0 0 8px' })}
${paragraphe(TEXTE_REFUS[1], { marge: '0 0 8px' })}
${paragraphe(`Bonne journée,<br/><strong>${escapeHtml(washerName)}</strong>`, { marge: '0' })}`,
      pied: `Message envoyé via WashBoard pour le compte de ${escapeHtml(washerName)}`,
    }),
  })
}

// ── Email 3 : notification nouvelle réservation au laveur ─────────────────
type SendWasherNotificationParams = {
  to: string
  /** Fuseau du laveur (lib/fuseaux.ts) ; absent = Paris. */
  fuseau?: string
  washerName: string
  clientName: string
  clientEmail: string
  clientPhone: string
  serviceName: string
  vehicleType?: string
  vehicleCount?: number
  vehiclesDetail?: VehicleItem[]
  notes?: string
  selectedAddons?: Array<{ label: string; price: number }>
  address: string
  lieu?: string | null
  scheduledAt: string
  bookedPrice: number
  bookingId: string
}

/** Email au laveur pour une réservation au-delà de son quota.
 *
 *  Un gabarit à part plutôt qu'une option de plus sur l'email complet : celui-ci
 *  compose le téléphone, l'adresse, le montant et l'heure à une dizaine
 *  d'endroits. Y ajouter des « si masqué » un peu partout, c'est garantir qu'un
 *  jour l'un d'eux sera oublié — et un seul oubli suffit à tout révéler.
 *
 *  Le laveur apprend LE JOUR, et rien d'autre. Pas même le nom : reconnu, il
 *  suffirait à rappeler le client par ses propres moyens (voir
 *  `masquerVerrouillees`). La fonction ne le reçoit donc pas — un paramètre
 *  absent ne peut pas finir dans l'objet ou le corps du message. */
export async function sendWasherBookingLocked({ to, washerName, scheduledAt, appUrl, fuseau }: {
  fuseau?: string
  to: string
  washerName: string
  scheduledAt: string
  appUrl?: string
}) {
  const resend = clientResend()
  const url = appUrl ?? process.env.NEXT_PUBLIC_APP_URL ?? SITE_URL_FALLBACK
  // Le jour, jamais l'heure : l'heure suffirait a honorer le rendez-vous sans
  // rien payer.
  const jour = new Date(scheduledAt).toLocaleDateString('fr-FR', {
    timeZone: fuseau ?? FUSEAU, weekday: 'long', day: 'numeric', month: 'long',
  })
  const jourTitre = jour.charAt(0).toUpperCase() + jour.slice(1)

  return resend.emails.send({
    from: 'WashBoard <noreply@washboard.fr>',
    to,
    subject: `Nouvelle réservation — ${jour}`,
    html: page({
      titre: 'Nouvelle réservation',
      entete: enteteWashBoard(url),
      contenu: `
${titre({ icone: iconeTitre(url, 'cadenas'), texte: 'Nouvelle réservation', sousTitre: 'Elle dépasse votre offre actuelle' })}
${paragraphe(`Bonjour <strong>${escapeHtml(washerName)}</strong>,`, { marge: '0 0 18px' })}
${bloc(`<p style="margin:0 0 4px;font-size:19px;font-weight:700;letter-spacing:-0.01em;color:${COULEUR.encre};">${jourTitre}</p>
<p style="margin:0;font-size:14px;color:${COULEUR.gris};">Client masqué par votre offre</p>`, '0 0 20px')}
${paragraphe(`Son nom, son téléphone, son adresse et l'heure du rendez-vous sont masqués : cette réservation
dépasse ce que votre offre affiche ce mois-ci. Changez d'offre pour la débloquer —
et toutes les suivantes avec.`, { marge: '0 0 24px' })}
${bouton('Débloquer cette réservation →', `${url}/dashboard/abonnement`, 'accent', '0')}`,
      pied: QUESTIONS,
    }),
  })
}

export async function sendWasherNotification(params: SendWasherNotificationParams) {
  const resend = clientResend()

  const date          = new Date(params.scheduledAt)
  const formattedDate = date.toLocaleDateString('fr-FR', { timeZone: params.fuseau ?? FUSEAU, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  const time          = date.toLocaleTimeString('fr-FR', { timeZone: params.fuseau ?? FUSEAU, hour: '2-digit', minute: '2-digit' })
  const ref           = params.bookingId.slice(0, 8).toUpperCase()
  const priceStr      = Number.isInteger(params.bookedPrice) ? String(params.bookedPrice) : params.bookedPrice.toFixed(2)
  const base          = process.env.NEXT_PUBLIC_APP_URL ?? SITE_URL_FALLBACK
  const dashboardUrl  = `${base}/dashboard`
  const vehicleContent3 = params.vehiclesDetail?.length
    ? vehiclesHtml(params.vehiclesDetail)
    : (escapeHtml(formatVehicle(params.vehicleType, params.vehicleCount)) || null)

  // Ordre de lecture du laveur entre deux prestations : quand, où, qui, quoi.
  const lignes: LigneDetail[] = [
    { libelle: 'Date', valeur: `${formattedDate} à ${time}` },
    { libelle: libelleAdresse(params.lieu), valeur: escapeHtml(params.address) },
    { libelle: 'Client', valeur: escapeHtml(params.clientName) },
    { libelle: 'Téléphone', valeur: `<a href="tel:${escapeHtml(params.clientPhone)}" style="color:${COULEUR.accent};">${escapeHtml(params.clientPhone)}</a>` },
    { libelle: 'Email', valeur: `<a href="mailto:${escapeHtml(params.clientEmail)}" style="color:${COULEUR.accent};">${escapeHtml(params.clientEmail)}</a>` },
    { libelle: 'Prestation', valeur: escapeHtml(params.serviceName) },
    ...(vehicleContent3 ? [{ libelle: 'Véhicule(s)', valeur: vehicleContent3 }] : []),
    ...(params.selectedAddons?.length ? [{ libelle: 'Options', valeur: escapeHtml(params.selectedAddons.map(a => a.label).join(' · ')) }] : []),
    { libelle: 'Montant', fort: true, valeur: `${priceStr}€` },
  ]

  return resend.emails.send({
    from: `WashBoard <noreply@washboard.fr>`,
    to: params.to,
    subject: `Nouvelle réservation — ${escapeHtml(params.clientName)} (Réf. ${ref})`,
    html: page({
      titre: 'Nouvelle réservation',
      entete: enteteWashBoard(base),
      contenu: `
${titre({ icone: iconeTitre(base, 'calendrier'), texte: 'Nouvelle réservation', sousTitre: 'Un client vient de faire une demande sur votre page WashBoard' })}
${paragraphe(`Bonjour <strong>${escapeHtml(params.washerName)}</strong>,`, { marge: '0 0 12px' })}
${details(lignes)}
${params.notes ? bloc(`${etiquette('Notes du client', '0 0 4px')}<p style="margin:0;font-size:14px;line-height:1.5;font-style:italic;color:${COULEUR.encre};">${escapeHtml(params.notes)}</p>`, '0 0 24px') : ''}
${bouton('Voir dans WashBoard', dashboardUrl, 'accent', '0')}`,
      pied: `Réf. <strong>${ref}</strong> · WashBoard`,
    }),
  })
}

// ── Email : rappel J-3 avant fin du trial ────────────────────────────────
export async function sendTrialReminder({ to, washerName, trialEndsAt, appUrl }: {
  to: string; washerName: string; trialEndsAt: string; appUrl?: string
}) {
  const resend = clientResend()
  const url = appUrl ?? process.env.NEXT_PUBLIC_APP_URL ?? SITE_URL_FALLBACK
  const date = new Date(trialEndsAt).toLocaleDateString('fr-FR', { timeZone: FUSEAU, weekday: 'long', day: 'numeric', month: 'long' })

  return resend.emails.send({
    from: 'WashBoard <noreply@washboard.fr>',
    to,
    subject: `Votre essai gratuit se termine dans 3 jours — WashBoard`,
    html: page({
      titre: 'Plus que 3 jours',
      entete: enteteWashBoard(url),
      contenu: `
${titre({ icone: iconeTitre(url, 'sablier'), texte: 'Plus que 3 jours', sousTitre: 'Votre essai gratuit WashBoard se termine bientôt' })}
${paragraphe(`Bonjour <strong>${escapeHtml(washerName)}</strong>,`, { marge: '0 0 8px' })}
${paragraphe(`Votre période d&apos;essai gratuit se termine le <strong>${date}</strong>.
Pour continuer à utiliser WashBoard sans interruption, activez votre abonnement avant cette date.`, { marge: '0 0 20px' })}
${encadre('Après expiration, vous avez encore 30 jours pour régulariser avant que votre page de réservation soit suspendue.', 'ambre')}
${bouton('Activer mon abonnement →', `${url}/dashboard/abonnement`, 'accent', '0')}`,
      pied: QUESTIONS,
    }),
  })
}

// ── Email : expiration du trial (J0) ─────────────────────────────────────
export async function sendTrialExpired({ to, washerName, appUrl, retourGratuit = false }: {
  to: string; washerName: string; appUrl?: string
  /** Règle 2026 : le compte retombe sur Découverte au lieu d'être suspendu.
   *  Le ton de l'email change du tout au tout — annoncer une coupure qui
   *  n'aura pas lieu, c'est perdre la confiance du laveur ET la crédibilité de
   *  tous les emails suivants. */
  retourGratuit?: boolean
}) {
  const resend = clientResend()
  const url = appUrl ?? process.env.NEXT_PUBLIC_APP_URL ?? SITE_URL_FALLBACK

  if (retourGratuit) {
    return resend.emails.send({
      from: 'WashBoard <noreply@washboard.fr>',
      to,
      subject: `Votre essai est terminé — quelle formule vous va ?`,
      html: page({
        titre: 'Votre essai gratuit est terminé',
        entete: enteteWashBoard(url),
        contenu: `
${titre({ icone: iconeTitre(url, 'etiquette'), texte: 'Votre essai gratuit est terminé', sousTitre: 'Rien ne s&apos;arrête — à vous de choisir la suite' })}
${paragraphe(`Bonjour <strong>${escapeHtml(washerName)}</strong>,`, { marge: '0 0 8px' })}
${paragraphe(`Vous avez essayé WashBoard avec tout le produit. Votre page de
réservation, votre agenda et vos clients sont toujours là — nous ne coupons rien.`, { marge: '0 0 20px' })}
${encadre(`En attendant votre choix, votre compte est passé sur l&apos;offre Découverte :
gratuite, ${BOOKING_QUOTA.decouverte} réservations par mois.`, 'neutre', '0 0 20px')}
${paragraphe(`Dès que votre activité dépasse ce rythme, passez à la formule qui vous va :
<strong>Starter à ${formatEuros(PLAN_PRICES.starter)}€/mois</strong> (${BOOKING_QUOTA.starter} réservations),
ou <strong>Pro à ${formatEuros(PLAN_PRICES.pro)}€/mois</strong> (réservations illimitées, comptabilité, avis Google, relances).`, { marge: '0 0 24px' })}
${bouton('Choisir ma formule →', `${url}/dashboard/abonnement`, 'accent', '0')}
${paragraphe('Sans engagement · Vous pouvez rester sur Découverte aussi longtemps que vous voulez', { ton: 'petit', marge: '16px 0 0' })}`,
        pied: QUESTIONS,
      }),
    })
  }

  return resend.emails.send({
    from: 'WashBoard <noreply@washboard.fr>',
    to,
    subject: `Votre essai gratuit a expiré — WashBoard`,
    html: page({
      titre: 'Essai expiré',
      entete: enteteWashBoard(url),
      contenu: `
${titre({ icone: iconeTitre(url, 'alerte'), texte: 'Essai expiré', sousTitre: 'Votre période d&apos;essai gratuit est terminée' })}
${paragraphe(`Bonjour <strong>${escapeHtml(washerName)}</strong>,`, { marge: '0 0 8px' })}
${paragraphe(`Votre essai gratuit WashBoard est arrivé à son terme. Votre dashboard reste accessible,
mais votre page de réservation sera suspendue dans <strong>30 jours</strong> si vous n&apos;activez pas votre abonnement.`, { marge: '0 0 20px' })}
${encadre('Sans abonnement actif, vos clients ne pourront plus réserver en ligne dans 30 jours.', 'rouge')}
${bouton(`Activer mon abonnement — à partir de ${formatEuros(PLAN_PRICES.starter)}€/mois →`, `${url}/dashboard/abonnement`, 'accent', '0')}
${paragraphe('PayPal ou virement · Activation sous 24h · Sans engagement', { ton: 'petit', marge: '16px 0 0' })}`,
      pied: QUESTIONS,
    }),
  })
}

// ── Email : rappel renouvellement abonnement J-3 ─────────────────────────
export async function sendSubReminder({ to, washerName, endsAt, appUrl }: {
  to: string; washerName: string; endsAt: string; appUrl?: string
}) {
  const resend = clientResend()
  const url = appUrl ?? process.env.NEXT_PUBLIC_APP_URL ?? SITE_URL_FALLBACK
  const date = new Date(endsAt).toLocaleDateString('fr-FR', { timeZone: FUSEAU, weekday: 'long', day: 'numeric', month: 'long' })

  return resend.emails.send({
    from: 'WashBoard <noreply@washboard.fr>',
    to,
    subject: `Votre abonnement WashBoard se termine dans 3 jours`,
    html: page({
      titre: 'Renouvellement dans 3 jours',
      entete: enteteWashBoard(url),
      contenu: `
${titre({ icone: iconeTitre(url, 'sablier'), texte: 'Renouvellement dans 3 jours', sousTitre: 'Votre abonnement WashBoard arrive à échéance' })}
${paragraphe(`Bonjour <strong>${escapeHtml(washerName)}</strong>,`, { marge: '0 0 8px' })}
${paragraphe(`Votre abonnement WashBoard se termine le <strong>${date}</strong>.
Pour continuer à recevoir des réservations sans interruption, renouvelez votre paiement avant cette date.`, { marge: '0 0 20px' })}
${encadre('Effectuez votre paiement par PayPal ou virement — activation sous 24h ouvrées.', 'ambre')}
${bouton('Renouveler mon abonnement →', `${url}/dashboard/abonnement`, 'accent', '0')}`,
      pied: QUESTIONS,
    }),
  })
}

// ── Email : abonnement payant expiré (J0) ────────────────────────────────
export async function sendSubExpired({ to, washerName, appUrl }: {
  to: string; washerName: string; appUrl?: string
}) {
  const resend = clientResend()
  const url = appUrl ?? process.env.NEXT_PUBLIC_APP_URL ?? SITE_URL_FALLBACK

  return resend.emails.send({
    from: 'WashBoard <noreply@washboard.fr>',
    to,
    subject: `Votre abonnement WashBoard a expiré`,
    html: page({
      titre: 'Abonnement expiré',
      entete: enteteWashBoard(url),
      contenu: `
${titre({ icone: iconeTitre(url, 'alerte'), texte: 'Abonnement expiré', sousTitre: 'Votre abonnement WashBoard est arrivé à échéance' })}
${paragraphe(`Bonjour <strong>${escapeHtml(washerName)}</strong>,`, { marge: '0 0 8px' })}
${paragraphe(`Votre abonnement WashBoard est expiré. Votre page de réservation sera suspendue
dans <strong>30 jours</strong> si vous ne renouvelez pas votre paiement.`, { marge: '0 0 20px' })}
${encadre('Sans renouvellement, vos clients ne pourront plus réserver en ligne dans 30 jours.', 'rouge')}
${bouton(`Renouveler mon abonnement — à partir de ${formatEuros(PLAN_PRICES.starter)}€/mois →`, `${url}/dashboard/abonnement`, 'accent', '0')}
${paragraphe('PayPal ou virement · Activation sous 24h · Sans engagement', { ton: 'petit', marge: '16px 0 0' })}`,
      pied: QUESTIONS,
    }),
  })
}

// ── Email : confirmation d'un changement d'adresse e-mail ────────────────
//
// Envoyé à la NOUVELLE adresse seulement (voir `app/api/washer/email/route.ts`). Le lien est celui de
// WashBoard, jamais celui de Supabase : il ouvre une page à bouton, et seul le bouton applique le
// changement. Pas de durée de validité dans le texte : elle dépend d'un réglage de Supabase.
export async function sendChangementEmail({ to, lien, appUrl }: {
  to: string; lien: string; appUrl?: string
}) {
  const resend = clientResend()
  const base = appUrl ?? trustedOrigin(null)

  return resend.emails.send({
    from: 'WashBoard <noreply@washboard.fr>',
    to,
    subject: 'Confirmez votre nouvelle adresse e-mail WashBoard',
    html: page({
      titre: 'Confirmez votre nouvelle adresse',
      entete: enteteWashBoard(base),
      contenu: `
${titre({ icone: iconeTitre(base, 'enveloppe'), texte: 'Confirmez votre nouvelle adresse', sousTitre: 'Votre identifiant de connexion WashBoard va changer' })}
${paragraphe('Bonjour,', { marge: '0 0 8px' })}
${paragraphe('Vous avez demandé à utiliser cette adresse e-mail pour vous connecter à WashBoard. Ouvrez le lien ci-dessous et confirmez sur la page qui s&apos;affiche&nbsp;: à partir de là, c&apos;est cette adresse que vous utiliserez pour vous connecter.', { marge: '0 0 24px' })}
${bouton('Confirmer cette adresse', escapeHtml(lien), 'accent', '0')}
${paragraphe('Ce lien ne sert qu&apos;une fois et sa durée de validité est limitée.', { ton: 'petit', marge: '20px 0 20px' })}
${encadre('Vous n&apos;êtes pas à l&apos;origine de cette demande&nbsp;? Ignorez ce message&nbsp;: votre adresse actuelle reste inchangée.', 'neutre', '0')}`,
      pied: QUESTIONS,
    }),
  })
}

// Envoyé à l'ANCIENNE adresse, sans lien : sa confirmation n'est plus exigée (voir
// `app/api/washer/email/route.ts`), ces avertissements rendent un détournement visible au
// propriétaire du compte. Un à la demande, un autre quand le changement est appliqué.
// `adresseMasquee` : la nouvelle adresse, masquée (`lib/changerEmail`).
export async function sendAlerteChangementEmail({ to, adresseMasquee, appliquee = false, appUrl }: {
  to: string; adresseMasquee: string; appliquee?: boolean; appUrl?: string
}) {
  const resend = clientResend()
  const base = appUrl ?? trustedOrigin(null)

  const objet = appliquee ? 'Adresse e-mail modifiée sur votre compte WashBoard' : 'Demande de changement d\'adresse e-mail sur votre compte WashBoard'
  const intro = appliquee
    ? `L&apos;adresse e-mail de connexion de votre compte a été remplacée par <strong>${escapeHtml(adresseMasquee)}</strong>. Cette adresse-ci ne permet plus de vous connecter.`
    : `Quelqu&apos;un a demandé à remplacer l&apos;adresse e-mail de connexion de votre compte par <strong>${escapeHtml(adresseMasquee)}</strong>. Un lien de confirmation a été envoyé à cette nouvelle adresse.`
  const suite = appliquee
    ? 'Si c&apos;est vous, il n&apos;y a rien à faire.'
    : 'Si c&apos;est vous, il n&apos;y a rien à faire ici&nbsp;: ouvrez le lien reçu à la nouvelle adresse.'

  return resend.emails.send({
    from: 'WashBoard <noreply@washboard.fr>',
    to,
    subject: objet,
    html: page({
      titre: objet,
      entete: enteteWashBoard(base),
      contenu: `
${titre({ icone: iconeTitre(base, 'cadenas'), texte: appliquee ? 'Adresse e-mail modifiée' : 'Changement d&apos;adresse demandé', sousTitre: appliquee ? 'Le changement vient d&apos;être appliqué sur votre compte WashBoard' : 'Une demande vient d&apos;être faite sur votre compte WashBoard' })}
${paragraphe('Bonjour,', { marge: '0 0 8px' })}
${paragraphe(intro, { marge: '0 0 20px' })}
${paragraphe(suite, { marge: '0 0 20px' })}
${encadre('Si ce n&apos;est pas vous, quelqu&apos;un connaît peut-être votre mot de passe. Écrivez-nous tout de suite&nbsp;: nous vous aiderons à reprendre la main sur votre compte.', 'ambre', '0')}`,
      pied: QUESTIONS,
    }),
  })
}

// ── Email : réponse de l'équipe à une question support ───────────────────
//
// Ne contient JAMAIS le texte de la réponse : un email circule en clair, peut
// être transféré, et la réponse peut mentionner des détails de compte. Le
// laveur la lit une fois connecté, via le bouton ci-dessous — voir
// `src/app/api/support/team-questions/[id]/route.ts`.
// Volontairement SANS paramètre pour le texte de la réponse : un email circule
// en clair et se transfère, la réponse peut contenir des détails de compte.
// Le laveur la lit une fois connecté. Et le titre de la question n'entre
// jamais dans l'objet (fixe) : il est écrit par le laveur. Le test
// `support.test.ts` fige le contenu de cet email pour que toute évolution de
// l'un ou l'autre point soit un choix conscient.
export async function sendSupportReply({ to, titreQuestion, questionId, appUrl }: {
  to: string; titreQuestion: string; questionId: string; appUrl?: string
}) {
  const resend = clientResend()
  const base = appUrl ?? trustedOrigin(null)
  const url = `${base}${assistanceThreadUrl(questionId)}`

  return resend.emails.send({
    from: 'WashBoard <noreply@washboard.fr>',
    to,
    subject: `Réponse de l'équipe WashBoard`,
    html: page({
      titre: 'Nouvelle réponse',
      entete: enteteWashBoard(base),
      contenu: `
${titre({ icone: iconeTitre(base, 'bulle'), texte: 'Nouvelle réponse', sousTitre: 'L&apos;équipe WashBoard a répondu à votre question' })}
${paragraphe(`À propos de : <strong style="color:${COULEUR.encre};">${escapeHtml(titreQuestion)}</strong>`, { ton: 'gris', marge: '0 0 24px' })}
${bouton('Voir la réponse →', url, 'accent', '0')}
${paragraphe('Connectez-vous à votre tableau de bord pour la lire.', { ton: 'petit', marge: '16px 0 0' })}`,
    }),
  })
}

// ── Email : dernier avertissement avant coupure totale (J-5 fin de grâce) ─
export async function sendGraceEndingWarning({ to, washerName, cutoffDate, appUrl }: {
  to: string; washerName: string; cutoffDate: string; appUrl?: string
}) {
  const resend = clientResend()
  const url = appUrl ?? process.env.NEXT_PUBLIC_APP_URL ?? SITE_URL_FALLBACK
  const date = new Date(cutoffDate).toLocaleDateString('fr-FR', { timeZone: FUSEAU, weekday: 'long', day: 'numeric', month: 'long' })

  return resend.emails.send({
    from: 'WashBoard <noreply@washboard.fr>',
    to,
    subject: `Dans 5 jours vous perdez l'accès complet à WashBoard`,
    html: page({
      titre: 'Dernier rappel avant coupure',
      entete: enteteWashBoard(url),
      contenu: `
${titre({ icone: iconeTitre(url, 'alerte'), texte: 'Dernier rappel avant coupure', sousTitre: 'Il vous reste 5 jours pour régulariser' })}
${paragraphe(`Bonjour <strong>${escapeHtml(washerName)}</strong>,`, { marge: '0 0 8px' })}
${paragraphe(`Vous avez déjà bénéficié d&apos;un mois complet de délai de grâce depuis la fin de votre abonnement.
Le <strong>${date}</strong>, si votre situation n&apos;est pas régularisée, votre accès à WashBoard sera
<strong>entièrement coupé</strong> :`, { marge: '0 0 10px' })}
<ul style="margin:0 0 22px;padding-left:20px;font-family:${POLICE};font-size:15px;color:${COULEUR.encre};line-height:1.8;">
  <li>Accès à votre tableau de bord</li>
  <li>Page de réservation en ligne</li>
  <li>Réception de nouvelles réservations</li>
</ul>
${encadre('Réglez votre retard dès maintenant, ou contactez-nous pour prendre vos dispositions.', 'rouge')}
${bouton('Régulariser mon compte →', `${url}/dashboard/abonnement`, 'accent', '0')}
${paragraphe('PayPal ou virement · Activation sous 24h', { ton: 'petit', marge: '16px 0 0' })}`,
      pied: QUESTIONS,
    }),
  })
}

/** Annonce unique (2026-12-15, 15 h) : le lien de réservation court du laveur, `washboard.fr/<slug>`. */
export async function sendAnnonceLienCourt({ to, washerName, slug, appUrl }: {
  to: string; washerName: string; slug: string; appUrl?: string
}) {
  const resend = new Resend(process.env.RESEND_API_KEY)
  const url = appUrl ?? process.env.NEXT_PUBLIC_APP_URL ?? 'https://www.washboard.fr'
  const court = `${url.replace(/^https?:\/\/(www\.)?/, '')}/${escapeHtml(slug)}`

  return resend.emails.send({
    from: 'WashBoard <noreply@washboard.fr>',
    to,
    subject: 'Votre lien de réservation est plus court',
    html: page({
      titre: 'Votre lien de réservation est plus court',
      entete: enteteWashBoard(url),
      contenu: `
${titre({ icone: iconeTitre(url, 'etiquette'), texte: 'Un lien plus court pour vos réseaux', sousTitre: 'Plus joli sur Instagram, TikTok et Facebook' })}
${paragraphe(`Bonjour <strong>${escapeHtml(washerName)}</strong>,`, { marge: '0 0 8px' })}
${paragraphe(`Votre lien de réservation a une version courte, à mettre dans votre bio :`, { marge: '0 0 10px' })}
${encadre(`<strong style="font-size:18px;">${court}</strong>`, 'neutre')}
<ul style="margin:0 0 22px;padding-left:20px;font-family:${POLICE};font-size:15px;color:${COULEUR.encre};line-height:1.7;">
  <li style="margin-bottom:4px;">le même lien partout : il reconnaît tout seul si le client vient d&apos;Instagram, de TikTok ou de Facebook ;</li>
  <li>vos anciens liens continuent de fonctionner, sans rien changer.</li>
</ul>
${bouton('Voir mon lien →', `${url}/dashboard/parametres/liens`, 'accent', '0')}`,
      pied: QUESTIONS,
    }),
  })
}

/** Réservation annulée faute d'acompte réglé dans le délai choisi par le laveur
 *  (`api/cron/acomptes`, voir lib/acompte.ts). */
export async function sendAnnulationAcompte({ to, clientName, washerName, scheduledAt, lienReservation, fuseau }: {
  fuseau?: string
  to: string
  clientName: string
  washerName: string
  scheduledAt: string
  /** Page de réservation du laveur (`/book/<slug>`) ; sans elle, pas de bouton. */
  lienReservation?: string | null
}) {
  const resend = clientResend()
  const date = new Date(scheduledAt)
  const jour = date.toLocaleDateString('fr-FR', { timeZone: fuseau ?? FUSEAU, weekday: 'long', day: 'numeric', month: 'long' })
  const heure = date.toLocaleTimeString('fr-FR', { timeZone: fuseau ?? FUSEAU, hour: '2-digit', minute: '2-digit' })
  return resend.emails.send({
    from: `${escapeHtml(washerName)} via WashBoard <noreply@washboard.fr>`,
    to,
    subject: `Réservation annulée : acompte non réglé`,
    html: page({
      titre: 'Réservation annulée',
      entete: enteteLaveur(escapeHtml(washerName)),
      contenu: `
${titre({ texte: 'Réservation annulée' })}
${paragraphe(`Bonjour <strong>${escapeHtml(clientName)}</strong>,`, { marge: '0 0 8px' })}
${paragraphe(`Votre réservation avec <strong>${escapeHtml(washerName)}</strong> du ${jour} à ${heure} a été annulée :
l’acompte n’a pas été réglé dans le délai indiqué au moment de réserver.`, { marge: '0 0 14px' })}
${paragraphe('Si vous souhaitez toujours ce lavage, vous pouvez réserver un nouveau créneau depuis la même page.', { marge: '0' })}
${lienReservation ? bouton('Réserver un nouveau créneau', escapeHtml(lienReservation), 'sombre', '22px 0 0') : ''}`,
      pied: `Message envoyé via WashBoard pour le compte de ${escapeHtml(washerName)}`,
    }),
  })
}

/** Phrase sur l'acompte quand le CLIENT annule (lib/annulationClient.ts) : aucune sans acompte. */
function phraseAcompteAnnulation(a: SituationAcompte, washerName: string): string {
  if (a.cas === 'perdu') return `L’acompte de ${formatEuros(a.montant)} € que vous avez versé ne sera pas remboursé.`
  if (a.cas === 'rembourse') return `L’acompte de ${formatEuros(a.montant)} € que vous avez versé vous sera remboursé : ${washerName} vous recontactera pour cela.`
  return ''
}

/** Confirmation au client qui vient d'annuler sa réservation depuis le lien de son email. */
export async function sendAnnulationParClient({ to, clientName, washerName, washerPhone, serviceName, scheduledAt, fuseau, acompte, lienReservation }: {
  to: string; clientName: string; washerName: string; washerPhone?: string | null; serviceName: string
  scheduledAt: string; fuseau?: string; acompte: SituationAcompte; lienReservation?: string | null
}) {
  const resend = clientResend()
  const date = new Date(scheduledAt)
  const jour = date.toLocaleDateString('fr-FR', { timeZone: fuseau ?? FUSEAU, weekday: 'long', day: 'numeric', month: 'long' })
  const heure = date.toLocaleTimeString('fr-FR', { timeZone: fuseau ?? FUSEAU, hour: '2-digit', minute: '2-digit' })
  const phrase = phraseAcompteAnnulation(acompte, washerName)
  return resend.emails.send({
    from: `${escapeHtml(washerName)} via WashBoard <noreply@washboard.fr>`,
    to,
    subject: 'Votre réservation est annulée',
    html: page({
      titre: 'Réservation annulée',
      entete: enteteLaveur(escapeHtml(washerName)),
      contenu: `
${titre({ texte: 'Réservation annulée' })}
${paragraphe(`Bonjour <strong>${escapeHtml(clientName)}</strong>,`, { marge: '0 0 8px' })}
${paragraphe(`Votre réservation <strong>${escapeHtml(serviceName)}</strong> avec <strong>${escapeHtml(washerName)}</strong> du ${jour} à ${heure} est bien annulée. ${escapeHtml(washerName)} en a été prévenu.`, { marge: '0 0 14px' })}
${phrase ? encadre(escapeHtml(phrase), 'neutre') : ''}
${paragraphe(`Une question ?${washerPhone?.trim() ? ` Appelez ${escapeHtml(washerName)} au <strong style="white-space:nowrap;">${escapeHtml(formatPhone(washerPhone))}</strong>.` : ` Répondez directement à ${escapeHtml(washerName)}.`}`, { ton: 'gris', marge: '14px 0 0' })}
${lienReservation ? bouton('Réserver un autre créneau', escapeHtml(lienReservation), 'sombre', '22px 0 0') : ''}`,
      pied: `Message envoyé via WashBoard pour le compte de ${escapeHtml(washerName)}`,
    }),
  })
}

/** Prévient le laveur qu'un client vient d'annuler (jamais pour une réservation masquée par le quota). */
export async function sendLaveurAnnulationParClient({ to, washerName, clientName, clientPhone, serviceName, scheduledAt, fuseau, acompte }: {
  to: string; washerName: string; clientName: string; clientPhone?: string | null; serviceName: string
  scheduledAt: string; fuseau?: string; acompte: SituationAcompte
}) {
  const resend = clientResend()
  const base = process.env.NEXT_PUBLIC_APP_URL ?? 'https://www.washboard.fr'
  const date = new Date(scheduledAt)
  const jour = date.toLocaleDateString('fr-FR', { timeZone: fuseau ?? FUSEAU, weekday: 'long', day: 'numeric', month: 'long' })
  const heure = date.toLocaleTimeString('fr-FR', { timeZone: fuseau ?? FUSEAU, hour: '2-digit', minute: '2-digit' })
  const montant = acompte.cas === 'perdu' || acompte.cas === 'rembourse' ? formatEuros(acompte.montant) : ''
  const lignes: LigneDetail[] = [
    { libelle: 'Client', valeur: escapeHtml(clientName) },
    ...(clientPhone ? [{ libelle: 'Téléphone', valeur: `<a href="tel:${escapeHtml(clientPhone)}" style="color:${COULEUR.accent};">${escapeHtml(clientPhone)}</a>` }] : []),
    { libelle: 'Prestation', valeur: escapeHtml(serviceName) },
    { libelle: 'Rendez-vous', valeur: `${jour} à ${heure}` },
  ]
  const acompteTexte = acompte.cas === 'perdu'
    ? `Le client avait versé ${montant} € d’acompte : il est à conserver (non remboursable selon vos conditions).`
    : acompte.cas === 'rembourse'
      ? `Le client avait versé ${montant} € d’acompte : vos conditions prévoient de le lui rembourser.`
      : ''
  return resend.emails.send({
    from: `WashBoard <noreply@washboard.fr>`,
    to,
    subject: `Réservation annulée par ${escapeHtml(clientName)}`,
    html: page({
      titre: 'Réservation annulée',
      entete: enteteWashBoard(base),
      contenu: `
${titre({ icone: iconeTitre(base, 'calendrier'), texte: 'Un client a annulé', sousTitre: 'Le créneau est libre à nouveau' })}
${paragraphe(`Bonjour <strong>${escapeHtml(washerName)}</strong>,`, { marge: '0 0 12px' })}
${details(lignes)}
${acompteTexte ? encadre(escapeHtml(acompteTexte), 'neutre') : ''}
${bouton('Ouvrir mon agenda →', `${base}/dashboard/calendrier`, 'accent', '0')}`,
      pied: QUESTIONS,
    }),
  })
}

/** Remise accordée par le laveur sur une réservation prise en ligne (lib/remiseLaveur.ts). */
export async function sendRemiseLaveur({ to, clientName, washerName, serviceName, scheduledAt, ancienPrix, nouveauPrix, fuseau }: {
  fuseau?: string
  to: string
  clientName: string
  washerName: string
  serviceName: string
  scheduledAt: string
  ancienPrix: number
  nouveauPrix: number
}) {
  const resend = clientResend()
  const date = new Date(scheduledAt)
  const jour = date.toLocaleDateString('fr-FR', { timeZone: fuseau ?? FUSEAU, weekday: 'long', day: 'numeric', month: 'long' })
  const heure = date.toLocaleTimeString('fr-FR', { timeZone: fuseau ?? FUSEAU, hour: '2-digit', minute: '2-digit' })
  return resend.emails.send({
    from: `${escapeHtml(washerName)} via WashBoard <noreply@washboard.fr>`,
    to,
    subject: `${washerName} vous a fait une remise`,
    html: page({
      titre: 'Une remise sur votre réservation',
      entete: enteteLaveur(escapeHtml(washerName)),
      contenu: `
${titre({ texte: 'Une remise sur votre réservation' })}
${paragraphe(`Bonjour <strong>${escapeHtml(clientName)}</strong>,`, { marge: '0 0 8px' })}
${paragraphe(`<strong>${escapeHtml(washerName)}</strong> vous a fait une remise sur votre réservation
« ${escapeHtml(serviceName)} » du ${jour} à ${heure} : votre lavage passe de
<strong>${formatEuros(ancienPrix)} €</strong> à <strong>${formatEuros(nouveauPrix)} €</strong>.`, { marge: '0 0 14px' })}
${paragraphe('Rien à faire de votre côté : le nouveau prix est déjà pris en compte.', { marge: '0' })}`,
      pied: `Message envoyé via WashBoard pour le compte de ${escapeHtml(washerName)}`,
    }),
  })
}

/** Petite pastille à côté d'une ligne (« Ajoutée », « Retirée »). */
function pastille(texte: string): string {
  return `<span style="display:inline-block;margin-left:8px;padding:2px 8px;border:1px solid ${COULEUR.filet};border-radius:999px;background:${COULEUR.papier};font-family:${POLICE};font-size:10.5px;font-weight:700;line-height:1.5;letter-spacing:.08em;text-transform:uppercase;color:${COULEUR.gris};vertical-align:2px;white-space:nowrap;">${texte}</span>`
}

/** Prestation ajoutée ou retirée par le laveur sur une réservation prise en ligne
 *  (lib/prestationsRendezVous.ts) : le client reçoit le détail à jour, comme sur son reçu. */
export async function sendPrestationModifiee({
  to, clientName, washerName, washerPhone, prestation, ajout, scheduledAt, address, lieu, bookingId,
  lignes, ancienPrix, nouveauPrix, jeton, appUrl, fuseau, supplement = false,
}: {
  to: string
  clientName: string
  washerName: string
  washerPhone?: string | null
  /** Fuseau du laveur (lib/fuseaux.ts) ; Paris par défaut. */
  fuseau?: string
  /** Nom de la prestation ajoutée ou retirée. */
  prestation: string
  ajout: boolean
  /** Un supplément du laveur (lib/supplement.ts), pas une prestation : `prestation` est son libellé. */
  supplement?: boolean
  scheduledAt: string
  address: string
  lieu?: string | null
  bookingId: string
  /** Détail du prix APRÈS la modification (lignesDetailPrix). */
  lignes: { libelle: string; montant: number }[]
  ancienPrix: number
  nouveauPrix: number
  /** Jeton du reçu PDF : seulement si un reçu a déjà été envoyé (rendez-vous confirmé). */
  jeton?: string | null
  appUrl?: string
}) {
  const resend = clientResend()
  const date = new Date(scheduledAt)
  const jour = date.toLocaleDateString('fr-FR', { timeZone: fuseau ?? FUSEAU, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  const heure = date.toLocaleTimeString('fr-FR', { timeZone: fuseau ?? FUSEAU, hour: '2-digit', minute: '2-digit' })
  const ref = bookingId.slice(0, 8).toUpperCase()
  const nom = escapeHtml(washerName)
  const tel = washerPhone ? escapeHtml(formatPhone(washerPhone)) : ''
  const nomPrestation = escapeHtml(prestation)
  const ecart = Math.round((nouveauPrix - ancienPrix) * 100) / 100

  // Montants ligne par ligne seulement s'ils tombent juste sur le total (sinon remise ou
  // créneau optimisé en jeu : les noms seuls, le total fait foi).
  const somme = lignes.reduce((s, l) => s + l.montant, 0)
  const avecMontants = Math.abs(somme - nouveauPrix) < 0.005
  const estAjoutee = (libelle: string) => ajout && (libelle === prestation || libelle.startsWith(`${prestation} × `))
  const cellule = 'padding:12px 0;vertical-align:top;border-bottom:1px solid ' + COULEUR.filet + ';'
  const rang = (libelle: string, montant: string, barre = false) => `<tr>
    <td style="${cellule}padding-right:12px;font-size:14.5px;line-height:1.45;font-weight:600;color:${barre ? COULEUR.grisPetit : COULEUR.encre};">${libelle}</td>
    <td style="${cellule}text-align:right;white-space:nowrap;font-size:14.5px;line-height:1.45;font-weight:600;color:${barre ? COULEUR.grisPetit : COULEUR.encre};">${montant}</td>
  </tr>`
  const rangs = lignes.map(l => rang(
    `${escapeHtml(l.libelle)}${estAjoutee(l.libelle) ? pastille(supplement ? 'Ajouté' : 'Ajoutée') : ''}`,
    avecMontants ? `${formatEuros(l.montant)} €` : '',
  ))
  if (!ajout) {
    rangs.push(rang(
      `<s>${nomPrestation}</s>${pastille(supplement ? 'Retiré' : 'Retirée')}`,
      avecMontants && ecart < 0 ? `<s>${formatEuros(-ecart)} €</s>` : '',
      true,
    ))
  }

  const tableau = `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;font-family:${POLICE};margin:0 0 8px;">
  <tr>
    <td style="padding:0 0 8px;border-bottom:1px solid ${COULEUR.filet};">${etiquette('Prestations', '0')}</td>
    <td style="padding:0 0 8px;border-bottom:1px solid ${COULEUR.filet};text-align:right;white-space:nowrap;">${avecMontants ? etiquette('Montant', '0') : ''}</td>
  </tr>
  ${rangs.join('\n  ')}
  <tr>
    <td style="padding:14px 12px 0 0;border-top:2px solid ${COULEUR.encre};vertical-align:bottom;font-size:12.5px;font-weight:700;line-height:1.35;letter-spacing:.06em;color:${COULEUR.encre};">NOUVEAU TOTAL<br><span style="font-weight:500;letter-spacing:0;color:${COULEUR.gris};">à régler sur place</span></td>
    <td style="padding:12px 0 0;border-top:2px solid ${COULEUR.encre};text-align:right;white-space:nowrap;vertical-align:bottom;">
      <span style="display:block;font-size:13px;color:${COULEUR.grisPetit};text-decoration:line-through;">${formatEuros(ancienPrix)} €</span>
      <span style="display:block;font-size:24px;font-weight:700;letter-spacing:-0.02em;font-stretch:108%;color:${COULEUR.encre};">${formatEuros(nouveauPrix)} €</span>
    </td>
  </tr>
</table>`

  const base = appUrl ?? process.env.NEXT_PUBLIC_APP_URL ?? SITE_URL_FALLBACK
  const recu = jeton !== undefined && jeton !== null
    ? bouton('Télécharger la confirmation à jour', `${base}/api/bookings/${bookingId}/pdf?jeton=${jeton}`, 'sombre', '24px 0 0')
    : ''

  const contact = tel
    ? `Une question ? Contactez <strong>${nom}</strong> au <strong style="white-space:nowrap;">${tel}</strong>.`
    : `Une question ? Contactez directement <strong>${nom}</strong>.`

  return resend.emails.send({
    from: `${nom} via WashBoard <noreply@washboard.fr>`,
    to,
    subject: ajout ? `${washerName} a ajouté ${supplement ? 'un supplément' : 'une prestation'} à votre réservation` : `${washerName} a retiré ${supplement ? 'un supplément' : 'une prestation'} de votre réservation`,
    html: page({
      titre: 'Votre réservation est mise à jour',
      entete: enteteLaveur(nom, tel || undefined),
      contenu: `
${titre({
  surtitre: `Réf. ${ref}`,
  texte: 'Votre réservation est mise à jour',
  sousTitre: ajout ? `« ${nomPrestation} » a été ${supplement ? 'ajouté' : 'ajoutée'} à votre rendez-vous.` : `« ${nomPrestation} » a été ${supplement ? 'retiré' : 'retirée'} de votre rendez-vous.`,
})}
${paragraphe(`Bonjour <strong>${escapeHtml(clientName)}</strong>,`, { marge: '0 0 8px' })}
${paragraphe(`<strong>${nom}</strong> a mis à jour votre rendez-vous : le prix passe de
<strong>${formatEuros(ancienPrix)} €</strong> à <strong>${formatEuros(nouveauPrix)} €</strong>. Voici le détail à jour.`, { marge: '0 0 20px' })}
${details([
  { libelle: 'Date', valeur: jour },
  { libelle: 'Heure', valeur: heure },
  { libelle: libelleAdresse(lieu), valeur: adressePourClient(address, lieu) },
], '0 0 24px')}
${tableau}
${encadre(`${supplement && ajout ? `Ce supplément ne vous convient pas ? Dites-le à ${nom} avant le lavage.` : 'Rien à faire de votre côté : le nouveau prix est déjà pris en compte.'}<br><span style="font-weight:400;color:${COULEUR.gris};">${contact}</span>`, 'neutre', '20px 0 0')}
${recu}`,
      pied: `Message envoyé via WashBoard pour le compte de ${nom}`,
    }),
  })
}

/** Rappel avant l'échéance de l'acompte, une seule fois (`api/cron/acomptes`, règle dans
 *  `rappelAcompteDu`). Les moyens de paiement sont ceux de « Demande reçue », relus dans les
 *  réglages actuels du laveur. */
export async function sendRappelAcompte({ to, clientName, washerName, washerPhone, scheduledAt, echeance, bookingId, acompte, fuseau }: {
  fuseau?: string
  to: string
  clientName: string
  washerName: string
  /** Pour que le client qui a déjà payé puisse le dire au laveur avant l'échéance. */
  washerPhone?: string | null
  scheduledAt: string
  echeance: string
  bookingId: string
  acompte: AcompteDu
}) {
  const resend = clientResend()
  const rdv = new Date(scheduledAt)
  const jourRdv = rdv.toLocaleDateString('fr-FR', { timeZone: fuseau ?? FUSEAU, weekday: 'long', day: 'numeric', month: 'long' })
  const heureRdv = rdv.toLocaleTimeString('fr-FR', { timeZone: fuseau ?? FUSEAU, hour: '2-digit', minute: '2-digit' })
  const fin = new Date(echeance)
  const jourFin = fin.toLocaleDateString('fr-FR', { timeZone: fuseau ?? FUSEAU, weekday: 'long', day: 'numeric', month: 'long' })
  const heureFin = fin.toLocaleTimeString('fr-FR', { timeZone: fuseau ?? FUSEAU, hour: '2-digit', minute: '2-digit' })
  const avant = `avant le ${jourFin} à ${heureFin}`
  const ref = bookingId.slice(0, 8).toUpperCase()
  // Clé d'idempotence : un envoi livré mais signalé en échec (réseau) est réessayé au passage
  // suivant du cron ; Resend reconnaît la clé (24 h) et n'envoie pas une seconde fois.
  return resend.emails.send({
    from: `${escapeHtml(washerName)} via WashBoard <noreply@washboard.fr>`,
    to,
    subject: `Rappel : acompte à régler ${avant} — ${washerName}`,
    html: page({
      titre: 'Acompte à régler',
      entete: enteteLaveur(escapeHtml(washerName)),
      contenu: `
${titre({ texte: 'Acompte à régler', sousTitre: `Avant le ${jourFin} à ${heureFin} (heure de Paris)` })}
${paragraphe(`Bonjour <strong>${escapeHtml(clientName)}</strong>,`, { marge: '0 0 8px' })}
${paragraphe(`Votre réservation avec <strong>${escapeHtml(washerName)}</strong> du ${jourRdv} à ${heureRdv} attend encore le règlement de l’acompte.
Sans paiement enregistré ${avant}, elle sera annulée automatiquement et le créneau libéré.`, { marge: '0 0 20px' })}
${blocAcompte(acompte, [])}
${paragraphe(`Si vous avez déjà payé, prévenez <strong>${escapeHtml(washerName)}</strong>${washerPhone?.trim() ? ` au <strong style="white-space:nowrap;">${escapeHtml(formatPhone(washerPhone))}</strong>` : ''} avant cette échéance : les paiements sont notés à la main, et un paiement non noté à temps entraîne l’annulation de la réservation.`, { ton: 'gris', marge: '0 0 16px' })}
${paragraphe(`Référence de votre demande : <strong style="font-family:${MONO};color:${COULEUR.encre};">${ref}</strong>`, { ton: 'gris', marge: '0' })}`,
      pied: `Message envoyé via WashBoard pour le compte de ${escapeHtml(washerName)}`,
    }),
  }, { idempotencyKey: `acompte-rappel/${bookingId}` })
}

/** Rappel de rendez-vous, quelques heures avant (`api/cron/rappels-rdv`, règles dans
 *  `lib/rappelsRdv.ts`). La date est écrite en toutes lettres : le même message sert pour « 24 h
 *  avant » et pour « 3 h avant ». La clé d'idempotence évite un doublon si Resend a livré un envoi
 *  que le réseau a signalé en échec. */
export async function sendRappelRdv({ to, clientName, washerName, washerPhone, scheduledAt, serviceName, address, lieu, bookingId, heures, fuseau }: {
  fuseau?: string
  to: string
  clientName: string
  washerName: string
  washerPhone?: string | null
  scheduledAt: string
  serviceName: string
  address: string
  lieu?: string | null
  bookingId: string
  /** Rappel que ce message représente (24 = « 24 h avant ») : sépare les envois d'un même rendez-vous. */
  heures: number
}) {
  const resend = clientResend()
  const rdv = new Date(scheduledAt)
  const jour = rdv.toLocaleDateString('fr-FR', { timeZone: fuseau ?? FUSEAU, weekday: 'long', day: 'numeric', month: 'long' })
  const heure = rdv.toLocaleTimeString('fr-FR', { timeZone: fuseau ?? FUSEAU, hour: '2-digit', minute: '2-digit' })
  const ref = bookingId.slice(0, 8).toUpperCase()
  const tel = washerPhone?.trim() ? formatPhone(washerPhone) : ''
  const lignes: LigneDetail[] = [
    { libelle: 'Prestation', valeur: escapeHtml(serviceName) },
    { libelle: 'Date', valeur: jour },
    { libelle: 'Heure', valeur: heure },
    { libelle: libelleAdresse(lieu), valeur: adressePourClient(address, lieu) },
  ]
  return resend.emails.send({
    from: `${escapeHtml(washerName)} via WashBoard <noreply@washboard.fr>`,
    to,
    subject: `Rappel : votre rendez-vous du ${jour} à ${heure} — ${washerName}`,
    html: page({
      titre: 'Rappel de rendez-vous',
      entete: enteteLaveur(escapeHtml(washerName)),
      contenu: `
${titre({ texte: 'Rappel de rendez-vous', sousTitre: `${jour} à ${heure}` })}
${paragraphe(`Bonjour <strong>${escapeHtml(clientName)}</strong>,`, { marge: '0 0 8px' })}
${paragraphe(`Un petit rappel : vous avez rendez-vous avec <strong>${escapeHtml(washerName)}</strong>.`, { marge: '0 0 20px' })}
${details(lignes)}
${paragraphe(`Un empêchement ? Prévenez <strong>${escapeHtml(washerName)}</strong>${tel ? ` au <strong style="white-space:nowrap;">${escapeHtml(tel)}</strong>` : ''} dès que possible, pour qu’il puisse libérer le créneau.`, { ton: 'gris', marge: '0 0 16px' })}
${paragraphe(`Référence : <strong style="font-family:${MONO};color:${COULEUR.encre};">${ref}</strong>`, { ton: 'gris', marge: '0' })}`,
      pied: `Message envoyé via WashBoard pour le compte de ${escapeHtml(washerName)}`,
    }),
  }, { idempotencyKey: `rappel-rdv/${bookingId}/${heures}` })
}

/** « Votre tampon est arrivé » : envoyé quand le laveur marque la prestation terminée
 *  (`api/bookings/[id]` → `prevenirTampon`, option C retenue par Alexandre le 2026-10-18). Le
 *  lien ouvre la page carte avec `?tampon=1`, où le tampon frappe la carte sous ses yeux. La
 *  carte du message reprend la couleur choisie par le laveur, pas le bleu WashBoard. */
export async function sendTamponFidelite({ to, clientName, washerName, url, nouveaux = 1, tampons, requis, complete, phrase, couleur }: {
  to: string
  clientName: string | null
  washerName: string
  url: string
  /** Tampons apportés par cette prestation (un par véhicule si le laveur l'a choisi). */
  nouveaux?: number
  /** Tampons sur la carte, ce dernier compris. */
  tampons: number
  requis: number
  /** Ce tampon complète la carte : la récompense est débloquée. */
  complete: boolean
  phrase: string
  couleur: string
}) {
  const resend = clientResend()
  const t = teintesCarte(couleur)
  const titreCarte = complete ? 'Votre carte est complète' : nouveaux > 1 ? `Vos ${nouveaux} tampons sont arrivés` : 'Votre tampon est arrivé'
  const ronds = Array.from({ length: requis }, (_, i) => {
    if (i >= tampons) return `<span style="display:inline-block;box-sizing:border-box;width:18px;height:18px;border-radius:9px;border:2px solid rgba(255,255,255,.42);margin:0 6px 6px 0;"></span>`
    const dernier = complete && i === requis - 1
    return `<span style="display:inline-block;width:18px;height:18px;border-radius:9px;background:${dernier ? '#E8B84A' : '#FFFFFF'};margin:0 6px 6px 0;"></span>`
  }).join('')

  return resend.emails.send({
    from: `${escapeHtml(washerName)} via WashBoard <noreply@washboard.fr>`,
    to,
    subject: complete ? `Votre carte de fidélité ${washerName} est complète` : nouveaux > 1 ? `Vos ${nouveaux} tampons ${washerName} sont arrivés` : `Votre tampon ${washerName} est arrivé`,
    html: page({
      titre: titreCarte,
      entete: enteteLaveur(escapeHtml(washerName)),
      contenu: `
${clientName ? paragraphe(`Bonjour ${escapeHtml(clientName)},`, { ton: 'gris', marge: '0 0 6px' }) : ''}
${titre({ texte: titreCarte })}
<div style="border-radius:18px;padding:22px 22px 16px;background-color:${t.base};background-image:linear-gradient(135deg,${t.clair} 0%,${t.base} 48%,${t.sombre} 100%);color:${t.texte};">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">
    <tr>
      <td style="vertical-align:top;font-family:${POLICE};">
        <div style="font-size:19px;font-weight:800;line-height:1.1;color:${t.texte};">${escapeHtml(washerName)}</div>
        <div style="margin-top:4px;font-size:10.5px;font-weight:700;letter-spacing:.16em;text-transform:uppercase;color:${t.texteDoux};">Carte de fidélité</div>
      </td>
      <td style="vertical-align:top;text-align:right;white-space:nowrap;font-family:${POLICE};font-size:26px;font-weight:800;line-height:1;color:${t.texte};">${tampons}/${requis}</td>
    </tr>
  </table>
  <div style="margin-top:18px;line-height:0;font-size:0;">${ronds}</div>
</div>
${paragraphe(escapeHtml(phrase), { marge: '20px 0 22px', style: 'line-height:1.5;' })}
${bouton(complete ? 'Voir ma carte' : nouveaux > 1 ? 'Voir mes tampons' : 'Voir mon tampon', escapeHtml(url), 'sombre', '0')}`,
      pied: `Message envoyé via WashBoard pour le compte de ${escapeHtml(washerName)}.`,
    }),
  })
}

/** Au parrain, quand un filleul devient abonné (lib/parrainageServeur.ts, `recompenserParrain`). */
export async function sendParrainageRecompense({ to, washerName, filleulName, phrase, titre: titreRecompense = 'Votre mois est offert', appUrl }: {
  to: string
  washerName: string
  filleulName: string
  /** Ce qui a été appliqué, en clair : « Votre prochain paiement est repoussé au 5 janvier. » */
  phrase: string
  /** Autre titre quand le parrain reçoit de l'argent à la place du mois. */
  titre?: string
  appUrl?: string
}) {
  const resend = clientResend()
  const url = appUrl ?? process.env.NEXT_PUBLIC_APP_URL ?? SITE_URL_FALLBACK
  return resend.emails.send({
    from: 'WashBoard <noreply@washboard.fr>',
    to,
    subject: `${filleulName} est devenu client : ${titreRecompense.charAt(0).toLowerCase()}${titreRecompense.slice(1)}`,
    html: page({
      titre: titreRecompense,
      entete: enteteWashBoard(url),
      contenu: `
${titre({ icone: iconeTitre(url, 'etiquette'), texte: titreRecompense, sousTitre: 'Merci de faire connaître WashBoard' })}
${paragraphe(`Bonjour <strong>${escapeHtml(washerName)}</strong>,`, { marge: '0 0 8px' })}
${paragraphe(`<strong>${escapeHtml(filleulName)}</strong>, que vous avez parrainé, vient de s&apos;abonner. ${escapeHtml(phrase)}`, { marge: '0 0 20px' })}
${bouton('Parrainer un autre collègue', `${url}/dashboard/parrainage`, 'accent', '0')}
${paragraphe('Chaque collègue qui s&apos;abonne avec votre code vous offre un mois de plus.', { ton: 'petit', marge: '16px 0 0' })}`,
      pied: QUESTIONS,
    }),
  })
}

// ── Promo du laveur à ses clients (lib/promos.ts) ─────────────────────────
export type PromoAEnvoyer = {
  to: string
  /** Lien de désinscription propre à cette adresse (lib/promos.ts, `lienDesinscription`). */
  lienDesinscription: string
  prenom: string
}

/** Envoie la même promo à plusieurs clients, par paquets de 100 (limite de Resend). Chaque message porte le nom du
 *  laveur comme annonceur, la mention « Publicité » et SON lien de désinscription (en pied, et en en-tête
 *  List-Unsubscribe pour le bouton « Se désabonner » des messageries). Renvoie les adresses envoyées et celles en échec. */
export async function sendPromos(params: {
  washerName: string
  washerPhone?: string | null
  lienReservation: string
  sujet: string
  message: string
  destinataires: PromoAEnvoyer[]
}): Promise<{ envoyes: string[]; echecs: { to: string; cause: string }[] }> {
  const resend = clientResend()
  const nom = escapeHtml(params.washerName)
  const envoyes: string[] = []
  const echecs: { to: string; cause: string }[] = []

  for (let i = 0; i < params.destinataires.length; i += 100) {
    const paquet = params.destinataires.slice(i, i + 100)
    const messages = paquet.map(d => {
      const texte = params.message.replace(/\{\{?prenom\}?\}/gi, d.prenom)
      return {
        from: `${params.washerName.replace(/[<>"]/g, '')} via WashBoard <promos@washboard.fr>`,
        to: d.to,
        subject: params.sujet,
        headers: {
          'List-Unsubscribe': `<${d.lienDesinscription}>`,
          'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
        },
        html: page({
          titre: params.sujet,
          entete: enteteLaveur(nom),
          contenu: `
${etiquette('Publicité', '0 0 8px')}
${titre({ texte: escapeHtml(params.sujet) })}
${paragraphe(escapeHtml(texte), { marge: '0 0 22px', style: 'white-space:pre-line;line-height:1.7;' })}
${bouton('Réserver', escapeHtml(params.lienReservation), 'sombre', '0')}
${params.washerPhone ? paragraphe(`Ou appelez ${nom} au ${escapeHtml(formatPhone(params.washerPhone))}.`, { ton: 'gris', marge: '16px 0 0' }) : ''}`,
          pied: `Cette offre vous est envoyée par ${nom} parce que vous avez déjà fait appel à ses services, via WashBoard.<br>Vous ne souhaitez plus recevoir ses offres ? <a href="${escapeHtml(d.lienDesinscription)}" style="color:inherit;text-decoration:underline;">Se désinscrire</a>`,
        }),
      }
    })
    try {
      const r = await resend.batch.send(messages)
      if (r.error) throw new Error(r.error.message)
      for (const d of paquet) envoyes.push(d.to)
    } catch (e) {
      const cause = e instanceof Error ? e.message : String(e)
      for (const d of paquet) echecs.push({ to: d.to, cause })
    }
  }
  return { envoyes, echecs }
}

// ── Contrats et abonnements (lib/contrats.ts) ─────────────────────────────
type ContratMail = {
  to: string; clientName: string; washerName: string; washerEmail?: string | null
  prestation: string; rythme: string; prix: string; lien: string
  piece?: { nom: string; contenu: Buffer } | null
}

const detailsContrat = (p: Pick<ContratMail, 'prestation' | 'rythme' | 'prix'>, dates: string[] = []) => details([
  { libelle: 'Prestation', valeur: escapeHtml(p.prestation) },
  { libelle: 'Rythme', valeur: escapeHtml(p.rythme) },
  { libelle: 'Prix', valeur: escapeHtml(p.prix), fort: true },
  ...(dates.length > 0 ? [{ libelle: 'Prochains lavages', valeur: dates.map(escapeHtml).join('<br/>') }] : []),
])

/** Au client : son contrat à lire et à signer. */
export async function sendContratASigner(p: ContratMail) {
  const nom = escapeHtml(p.washerName)
  return clientResend().emails.send({
    from: `${nom} via WashBoard <noreply@washboard.fr>`,
    to: p.to,
    ...(p.washerEmail ? { replyTo: p.washerEmail } : {}),
    subject: `Votre contrat avec ${nom}`,
    html: page({
      titre: 'Votre contrat',
      entete: enteteLaveur(nom),
      contenu: `
${titre({ texte: 'Votre contrat est prêt' })}
${paragraphe(`Bonjour <strong>${escapeHtml(p.clientName)}</strong>,`, { marge: '0 0 8px' })}
${paragraphe(`<strong>${nom}</strong> vous propose un contrat. Lisez-le puis signez-le en ligne, avec le doigt ou la souris.`, { marge: '0 0 20px' })}
${detailsContrat(p)}
${bouton('Lire et signer le contrat', escapeHtml(p.lien), 'sombre', '0')}`,
      pied: `Message envoyé via WashBoard pour le compte de ${nom}`,
    }),
  })
}

/** Au client : contrat signé (PDF joint), avec le lien pour déplacer, sauter ou arrêter. */
export async function sendContratSigne(p: ContratMail & { dates: string[]; arret: boolean }) {
  const nom = escapeHtml(p.washerName)
  return clientResend().emails.send({
    from: `${nom} via WashBoard <noreply@washboard.fr>`,
    to: p.to,
    ...(p.washerEmail ? { replyTo: p.washerEmail } : {}),
    subject: `Contrat signé avec ${nom}`,
    ...(p.piece ? { attachments: [{ filename: p.piece.nom, content: p.piece.contenu }] } : {}),
    html: page({
      titre: 'Contrat signé',
      entete: enteteLaveur(nom),
      contenu: `
${titre({ texte: 'Votre contrat est signé' })}
${paragraphe(`Bonjour <strong>${escapeHtml(p.clientName)}</strong>,`, { marge: '0 0 8px' })}
${paragraphe(`Merci pour votre confiance. ${p.piece ? 'Votre contrat est joint à ce message. ' : ''}Gardez cet e-mail : son bouton ouvre vos prochains lavages${p.arret ? ', pour les déplacer, en sauter un ou tout arrêter' : ', pour les déplacer ou en sauter un'}.`, { marge: '0 0 20px' })}
${detailsContrat(p, p.dates)}
${bouton('Gérer mes lavages', escapeHtml(p.lien), 'sombre', '0')}`,
      pied: `Message envoyé via WashBoard pour le compte de ${nom}`,
    }),
  })
}

/** Au client : le contrat est arrêté, par lui ou par le laveur. */
export async function sendContratArrete(p: { to: string; clientName: string; washerName: string; washerEmail?: string | null; prestation: string; par: 'client' | 'laveur'; gardes: string[] }) {
  const nom = escapeHtml(p.washerName)
  return clientResend().emails.send({
    from: `${nom} via WashBoard <noreply@washboard.fr>`,
    to: p.to,
    ...(p.washerEmail ? { replyTo: p.washerEmail } : {}),
    subject: `Contrat arrêté avec ${nom}`,
    html: page({
      titre: 'Contrat arrêté',
      entete: enteteLaveur(nom),
      contenu: `
${titre({ texte: 'Votre contrat est arrêté' })}
${paragraphe(`Bonjour <strong>${escapeHtml(p.clientName)}</strong>,`, { marge: '0 0 8px' })}
${paragraphe(p.par === 'client' ? `Votre arrêt est bien enregistré pour : ${escapeHtml(p.prestation)}.` : `<strong>${nom}</strong> a arrêté votre contrat pour : ${escapeHtml(p.prestation)}.`, { marge: '0 0 16px' })}
${p.gardes.length > 0
  ? encadre(`Ce lavage est maintenu, car il a lieu dans moins de 24 heures : <strong>${p.gardes.map(escapeHtml).join(', ')}</strong>.`, 'neutre', '0 0 16px')
  : paragraphe('Les lavages suivants du contrat sont annulés.', { marge: '0 0 16px' })}`,
      pied: `Message envoyé via WashBoard pour le compte de ${nom}`,
    }),
  })
}

/** Au laveur : ce que son client vient de faire sur un contrat. */
export async function sendLaveurContrat(p: { to: string; washerName: string; clientName: string; clientPhone: string | null; moment: 'signe' | 'refuse' | 'arrete'; prestation: string; rythme: string; prix: string; aPlacer: string[] }) {
  const url = process.env.NEXT_PUBLIC_APP_URL ?? SITE_URL_FALLBACK
  const texte = { signe: 'Contrat signé', refuse: 'Contrat refusé', arrete: 'Contrat arrêté' }[p.moment]
  return clientResend().emails.send({
    from: 'WashBoard <noreply@washboard.fr>',
    to: p.to,
    subject: `${texte} par ${p.clientName.replace(/[\r\n]/g, ' ')}`,
    html: page({
      titre: texte,
      entete: enteteWashBoard(url),
      contenu: `
${titre({ texte })}
${paragraphe(`Bonjour <strong>${escapeHtml(p.washerName)}</strong>,`, { marge: '0 0 12px' })}
${details([
  { libelle: 'Client', valeur: escapeHtml(p.clientName) },
  ...(p.clientPhone ? [{ libelle: 'Téléphone', valeur: escapeHtml(formatPhone(p.clientPhone)) }] : []),
  { libelle: 'Prestation', valeur: escapeHtml(p.prestation) },
  { libelle: 'Rythme', valeur: escapeHtml(p.rythme) },
  { libelle: 'Prix', valeur: escapeHtml(p.prix) },
])}
${p.moment === 'signe' ? paragraphe('Ses lavages sont dans votre agenda, déjà confirmés.', { marge: '0 0 16px' }) : ''}
${p.moment === 'arrete' ? paragraphe('Ses prochains lavages ont été retirés de votre agenda.', { marge: '0 0 16px' }) : ''}
${p.aPlacer.length > 0 ? encadre(`Ces dates ne sont pas libres dans votre agenda, choisissez un autre créneau : <strong>${p.aPlacer.map(escapeHtml).join(', ')}</strong>.`, 'ambre', '0 0 20px') : ''}
${bouton('Voir mes contrats', `${url}/dashboard/chiffres/contrats`, 'accent', '0')}`,
      pied: QUESTIONS,
    }),
  })
}
