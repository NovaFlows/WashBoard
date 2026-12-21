import { z } from 'zod'
import { isValidPhone } from '@/lib/phone'
import { APPLIS_PAIEMENT, TYPES_ACOMPTE, estLienWero, estPaypalMe, ibanValide, lienValide, liensRemplis, type AppliPaiement } from './acompte'

// Tout ce qui exécute zod pour l'acompte : le schéma des réglages et `acompteActif`. Séparé de
// `acompte.ts` pour que zod (environ 30 Ko) ne parte pas vers les écrans qui n'en ont pas
// besoin (dont la page de réservation publique). À importer seulement par les routes, les pages
// serveur et les écrans qui valident vraiment dans le navigateur.

/** Réglages enregistrés avant le passage à un lien par application (un seul `lien`) :
 *  repris comme « Autre ». */
function reprendreAncienFormat(brut: unknown): unknown {
  if (brut && typeof brut === 'object' && 'lien' in brut && !('liens' in brut)) {
    const { lien, ...reste } = brut as { lien?: unknown }
    return { ...reste, liens: { autre: typeof lien === 'string' ? lien : '' } }
  }
  return brut
}

const ReglagesAcompteBase = z.object({
  actif: z.boolean(),
  type: z.enum(TYPES_ACOMPTE),
  valeur: z.number().positive('Indiquez le montant de l’acompte.'),
  /** Liens de paiement du laveur, un par application. Au moins un quand l'acompte est actif. */
  liens: z.object(Object.fromEntries(APPLIS_PAIEMENT.map(a => [a.cle, z.string().trim().max(500).optional()])) as Record<AppliPaiement, z.ZodOptional<z.ZodString>>),
  /** Heures pour payer avant annulation automatique ; `null` = jamais annulée. */
  delai_heures: z.number().int().positive().max(168).nullable(),
  remboursable: z.boolean(),
  /** Remboursé si le client annule au moins N heures avant le rendez-vous. */
  remboursement_heures: z.number().int().positive().max(720).nullable(),
  /** Virement bancaire (2026-10-17) : coordonnées montrées au client APRÈS la réservation
   *  seulement, jamais sur la page publique. */
  virement: z.object({
    titulaire: z.string().trim().max(70),
    iban: z.string().max(42),
  }).nullable().optional(),
  /** Wero (2026-10-17) : le numéro de téléphone du compte Wero du laveur, et le LIEN contenu
   *  dans son QR code Wero personnel (`https://share.weropay.eu/…`), lu dans la capture qu'il
   *  envoie. Un lien web : il s'ouvre aussi bien d'un bouton que d'un QR code scanné avec
   *  l'appareil photo. WashBoard redessine le QR code, net, à partir de ce lien. */
  wero: z.object({
    telephone: z.string().trim().max(20),
    lien: z.string().trim().max(300).nullable().optional(),
  }).nullable().optional(),
})

export const ReglagesAcompteSchema = z.preprocess(reprendreAncienFormat, ReglagesAcompteBase.superRefine((r, ctx) => {
  for (const a of APPLIS_PAIEMENT) {
    const lien = (r.liens[a.cle] ?? '').trim()
    if (lien && !lienValide(lien)) {
      ctx.addIssue({ code: 'custom', path: ['liens', a.cle], message: `Lien ${a.libelle} : collez l’adresse complète, qui commence par https://` })
    }
  }
  if (r.liens.paypal?.trim() && lienValide(r.liens.paypal.trim()) && !estPaypalMe(r.liens.paypal.trim())) {
    ctx.addIssue({ code: 'custom', path: ['liens', 'paypal'], message: 'Lien PayPal : utilisez votre lien PayPal.me (https://paypal.me/votrenom).' })
  }
  if (r.virement) {
    if (!r.virement.titulaire.trim()) ctx.addIssue({ code: 'custom', path: ['virement', 'titulaire'], message: 'Virement : indiquez le nom du titulaire du compte.' })
    if (!ibanValide(r.virement.iban)) ctx.addIssue({ code: 'custom', path: ['virement', 'iban'], message: 'Virement : cet IBAN n’est pas valide. Vérifiez-le sur votre RIB.' })
  }
  if (r.wero) {
    if (!isValidPhone(r.wero.telephone)) ctx.addIssue({ code: 'custom', path: ['wero', 'telephone'], message: 'Wero : indiquez le numéro de téléphone de votre compte Wero (ex. 06 12 34 56 78).' })
    if (r.wero.lien && !estLienWero(r.wero.lien)) ctx.addIssue({ code: 'custom', path: ['wero', 'lien'], message: 'Wero : ce QR code n’est pas un QR code Wero. Ajoutez la capture de votre QR code Wero.' })
  }
  if (r.actif && liensRemplis(r.liens).length === 0 && !r.virement && !r.wero) {
    ctx.addIssue({ code: 'custom', path: ['liens'], message: 'Ajoutez au moins un moyen de paiement : un lien, le virement ou Wero.' })
  }
  if (r.type === 'pourcentage' && r.valeur > 100) {
    ctx.addIssue({ code: 'custom', path: ['valeur'], message: 'Un acompte ne peut pas dépasser 100 % du prix.' })
  }
  if (r.remboursable && !r.remboursement_heures) {
    ctx.addIssue({ code: 'custom', path: ['remboursement_heures'], message: 'Choisissez jusqu’à quand l’acompte est remboursé.' })
  }
}))
export type ReglagesAcompte = z.infer<typeof ReglagesAcompteBase>

/** Les réglages enregistrés, s'ils sont valides ET actifs ; sinon `null` (pas d'acompte).
 *  Une valeur abîmée en base ne doit jamais bloquer une réservation. */
export function acompteActif(brut: unknown): ReglagesAcompte | null {
  const r = ReglagesAcompteSchema.safeParse(brut)
  return r.success && r.data.actif ? r.data : null
}
