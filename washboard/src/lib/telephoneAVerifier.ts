// Compte dont le numéro reste à vérifier par le code SMS.
//
// Depuis la mise en ligne du code SMS (2026-10-21, 20:32 à Paris), un compte n'est utilisable
// qu'une fois son numéro vérifié (`washers.telephone_verifie_le`). Le drapeau « email confirmé »
// de Supabase ne suffit plus : ouvrir un lien de réinitialisation de mot de passe le pose aussi,
// ce qui permettait de sauter le code et de s'inscrire avec le numéro de quelqu'un d'autre
// (audit Claude Security, 2026-11-30, F12). Les comptes créés avant n'ont jamais eu de code :
// ils ne sont pas concernés.

export const CODE_SMS_OBLIGATOIRE_DEPUIS = '2026-10-21T18:32:05.000Z'

type Fiche = { telephone_verifie_le?: string | null; created_at?: string | null } | null | undefined

export function telephoneAVerifier(fiche: Fiche): boolean {
  if (!fiche?.created_at || fiche.telephone_verifie_le) return false
  return new Date(fiche.created_at).getTime() >= new Date(CODE_SMS_OBLIGATOIRE_DEPUIS).getTime()
}
