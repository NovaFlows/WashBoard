import { ficheDuLien } from '@/lib/lienAvis'

// Le lien fabriqué depuis la fiche fait 82 caractères : le SMS d'avis dépasserait 160 caractères et compterait pour
// deux. Google donne la même page sous une forme courte, `g.page/r/<code>/review` (39 caractères) ; le code se
// déduit de l'identifiant de la fiche. Vérifié sur 7 fiches le 2026-12-24.

/** Lien à écrire dans un SMS : court quand il vient d'une fiche, sinon celui du laveur, tel quel. */
export function lienAvisPourSms(lien: string): string {
  const fiche = ficheDuLien(lien)
  if (!fiche) return lien
  const b = Buffer.from(fiche, 'base64url')
  // Forme connue : 0a 12 | 09 <8 octets> | 11 <8 octets : numéro de la fiche>. Toute autre : lien d'origine.
  if (b.length !== 20 || b[0] !== 0x0a || b[1] !== 0x12 || b[2] !== 0x09 || b[11] !== 0x11) return lien
  const code = Buffer.concat([Buffer.from([0x09]), b.subarray(12), Buffer.from([0x10, 0x01])]).toString('base64url')
  return `https://g.page/r/${code}/review`
}
