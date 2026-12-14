import { createHmac, randomInt, timingSafeEqual } from 'crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import { logger } from '@/lib/logger'
import { sendSms, EXPEDITEUR_SMS_DEFAUT } from '@/lib/sms'
import { MOBILE_ALLEMAGNE, MOBILE_ESPAGNE, estMobileLointain, normaliserMobile, paysDuTelephone, territoireLointain } from '@/lib/phone'
import { AIDE_TERRITOIRES, paysOuverts, territoiresOuverts } from '@/lib/paysInscription'

// Confirmation de l'inscription par un code reçu par SMS (décision d'Alexandre, 2026-10-21) :
// remplace le code par email. Un compte n'est utilisable qu'une fois son numéro vérifié — fini
// les inscriptions avec un numéro inventé (« merci pour les travaux », numéro non attribué).
//
// Le code n'est jamais stocké en clair : table `codes_sms` (une ligne par compte en attente,
// lisible par le seul serveur), empreinte HMAC, 10 minutes de validité, 5 essais.
//
// Le vrai risque d'un envoi de SMS ouvert à tous est la fraude (« SMS pumping ») : des robots
// déclenchent des milliers d'envois vers des numéros surtaxés, et la facture grimpe en une
// nuit. Parades, toutes ici :
//   - mobiles français (06, 07) ou belges (04xx) seulement — les numéros surtaxés visés sont à l'étranger ;
//   - 60 s entre deux envois, 5 envois au plus par compte ;
//   - un plafond global : au-delà de PLAFOND_24H comptes en attente sur 24 h, plus aucun SMS,
//     et l'erreur se voit dans les journaux. Les comptes confirmés quittent la table : seuls
//     les comptes jamais confirmés (ceux d'un robot) remplissent le plafond.

export const LONGUEUR_CODE_SMS = 6
const VALIDITE_MS = 10 * 60 * 1000
const ESSAIS_MAX = 5
const ENVOIS_MAX = 5
const DELAI_RENVOI_MS = 60 * 1000
const PLAFOND_24H = 30

/** Un mobile français (10 chiffres, 06/07) ou belge (+32 4xx), sous la forme canonique de
 *  `normalizePhone`. Gardé sous ce nom : la Belgique s'est ajoutée le 2026-11-11, les autres pays
 *  restent refusés (fraude aux SMS surtaxés, voir plus haut). */
export function estMobileFrancais(telephone: string | null | undefined, env: Record<string, string | undefined> = process.env): boolean {
  const t = telephone ?? ''
  if (/^0[67]\d{8}$/.test(t) || /^\+324[5-9]\d{7}$/.test(t) || /^\+417[5-9]\d{7}$/.test(t)) return true
  // Luxembourg (+352 6…) et Québec (+1, indicatif québécois) : reconnus, mais acceptés seulement
  // quand le pays est ouvert à l'inscription (`lib/paysInscription`) — ou pour un numéro de test,
  // qui n'envoie aucun SMS. Tant que Brevo n'a pas prouvé qu'il y livre, le code ne partirait pas.
  // Pacifique et Saint-Pierre-et-Miquelon : mêmes règles, avec leur propre liste (`territoiresOuverts`).
  const territoire = territoireLointain(t)
  if (territoire) {
    return estMobileLointain(t) && (territoiresOuverts(env.NEXT_PUBLIC_PAYS_INSCRIPTION).includes(territoire) || codeDuNumeroTest(t, env) !== null)
  }
  const pays = paysDuTelephone(t)
  const formatOk = pays === 'LU' ? /^\+3526\d{8}$/.test(t) : pays === 'QC' ? /^\+1\d{10}$/.test(t)
    : pays === 'DE' ? MOBILE_ALLEMAGNE.test(t) : pays === 'ES' ? MOBILE_ESPAGNE.test(t) : false
  if (!formatOk) return false
  return paysOuverts(env.NEXT_PUBLIC_PAYS_INSCRIPTION).includes(pays) || codeDuNumeroTest(t, env) !== null
}

/** Ce qu'on dit à quelqu'un dont le numéro n'est pas un mobile accepté. */
export const PHRASE_MOBILE_REQUIS = 'Il faut un numéro de mobile (06 ou 07 en France, 04 en Belgique, +41 7x en Suisse) : le code arrive par SMS.'

/** La même phrase, avec les pays réellement ouverts à l'inscription (Luxembourg, Québec si allumés). */
export function phraseMobileRequis(env: Record<string, string | undefined> = process.env): string {
  const ouverts = paysOuverts(env.NEXT_PUBLIC_PAYS_INSCRIPTION)
  const en = ['06 ou 07 en France', '04 en Belgique', '+41 7x en Suisse']
  if (ouverts.includes('LU')) en.push('6x au Luxembourg')
  if (ouverts.includes('QC')) en.push('un numéro québécois')
  if (ouverts.includes('DE')) en.push('+49 15x, 16x ou 17x en Allemagne')
  if (ouverts.includes('ES')) en.push('6xx ou 7xx en Espagne')
  for (const t of territoiresOuverts(env.NEXT_PUBLIC_PAYS_INSCRIPTION)) en.push(AIDE_TERRITOIRES[t].mobile)
  return `Il faut un numéro de mobile (${en.join(', ')}) : le code arrive par SMS.`
}

/** Numéro de TEST (2026-11-11) : pour essayer l'inscription avec un numéro qui n'existe pas (ex. un
 *  numéro belge fictif), sans envoyer de SMS. Deux variables d'environnement, toutes deux
 *  nécessaires — jamais dans le dépôt, qui est public :
 *    SMS_NUMEROS_TEST = numéros séparés par des virgules (forme saisie, ils sont normalisés ici)
 *    SMS_CODE_TEST    = le code à six chiffres que ces numéros acceptent
 *  Sans l'une des deux, rien n'est contourné. À retirer de Vercel après l'essai : tant qu'elles
 *  existent, quiconque connaît le numéro ET le code peut s'inscrire sans recevoir de SMS. */
export function codeDuNumeroTest(telephone: string, env: Record<string, string | undefined> = process.env): string | null {
  const code = (env.SMS_CODE_TEST ?? '').trim()
  if (!/^\d{6}$/.test(code)) return null
  const liste = (env.SMS_NUMEROS_TEST ?? '').split(',').map(n => normaliserMobile(n)).filter((n): n is string => !!n)
  return liste.includes(telephone) ? code : null
}

/** « 06 •• •• •• 78 » : assez pour reconnaître son numéro, sans l'afficher. */
export function telephoneMasque(telephone: string): string {
  if (telephone.startsWith('+32')) return `+32 ${telephone.slice(3, 4)}•• •• •• ${telephone.slice(-2)}`
  if (telephone.startsWith('+41')) return `+41 ${telephone.slice(3, 5)} ••• •• ${telephone.slice(-2)}`
  if (telephone.startsWith('+352')) return `+352 ${telephone.slice(4, 5)}•• ••• ${telephone.slice(-2)}`
  if (territoireLointain(telephone)) return `${telephone.slice(0, 4)} •• •• ${telephone.length > 10 ? '•• ' : ''}${telephone.slice(-2)}`
  if (telephone.startsWith('+1')) return `+1 ${telephone.slice(2, 5)} ••• ••${telephone.slice(-2)}`
  return `${telephone.slice(0, 2)} •• •• •• ${telephone.slice(-2)}`
}

/** Texte du SMS. La dernière ligne (« @domaine #code ») permet au téléphone de proposer le
 *  code tout seul au-dessus du clavier, rattaché au bon site. Un seul segment (< 160 car.). */
export function texteSmsCode(code: string): string {
  return `WashBoard : votre code de confirmation est ${code}. Il expire dans 10 minutes.\n\n@www.washboard.fr #${code}`
}

function empreinte(userId: string, code: string): string {
  return createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY ?? 'washboard').update(`${userId}:${code}`).digest('hex')
}

function nouveauCode(): string {
  return String(randomInt(0, 10 ** LONGUEUR_CODE_SMS)).padStart(LONGUEUR_CODE_SMS, '0')
}

export type EnvoiCode =
  | { ok: true }
  | { ok: false; raison: 'numero' | 'trop_d_envois' | 'plafond' | 'panne' }
  | { ok: false; raison: 'attente'; secondes: number }

/** Envoie (ou renvoie) un code au numéro du compte. Ne lève jamais : l'appelant affiche la
 *  raison. Un nouveau code remplace l'ancien et remet les essais à zéro. */
export async function envoyerCodeSms(
  admin: SupabaseClient,
  { userId, telephone }: { userId: string; telephone: string },
  maintenant: Date = new Date(),
): Promise<EnvoiCode> {
  if (!estMobileFrancais(telephone)) return { ok: false, raison: 'numero' }
  try {
    const { data: existant, error: erreurLecture } = await admin
      .from('codes_sms').select('envois, dernier_envoi_le').eq('user_id', userId).maybeSingle()
    if (erreurLecture) throw erreurLecture
    if (existant) {
      const ecoule = maintenant.getTime() - new Date(existant.dernier_envoi_le as string).getTime()
      if (ecoule < DELAI_RENVOI_MS) return { ok: false, raison: 'attente', secondes: Math.ceil((DELAI_RENVOI_MS - ecoule) / 1000) }
      if (Number(existant.envois) >= ENVOIS_MAX) return { ok: false, raison: 'trop_d_envois' }
    } else {
      // Comptés : les INSCRIPTIONS des dernières 24 h encore sans numéro vérifié. Avant, on comptait
      // les codes par date de dernier envoi : redemander un code prolongeait le blocage, et un
      // laveur qui changeait de numéro occupait une place (audit Claude Security, 2026-11-30, F6).
      const depuis = new Date(maintenant.getTime() - 24 * 60 * 60 * 1000).toISOString()
      const { count, error: erreurCompte } = await admin
        .from('washers').select('id', { count: 'exact', head: true }).is('telephone_verifie_le', null).gte('created_at', depuis)
      if (erreurCompte) throw erreurCompte
      if ((count ?? 0) >= PLAFOND_24H) {
        logger.error('auth.code_sms.plafond_atteint', { enAttente: count, plafond: PLAFOND_24H })
        return { ok: false, raison: 'plafond' }
      }
    }

    // Numéro de test (voir `codeDuNumeroTest`) : code fixe, aucun SMS. Le reste du parcours
    // (empreinte, expiration, essais) est inchangé : seul l'envoi réel est sauté.
    const codeTest = codeDuNumeroTest(telephone)
    const code = codeTest ?? nouveauCode()
    const { error: erreurEcriture } = await admin.from('codes_sms').upsert({
      user_id: userId,
      telephone,
      code_hash: empreinte(userId, code),
      expire_le: new Date(maintenant.getTime() + VALIDITE_MS).toISOString(),
      essais: 0,
      envois: Number(existant?.envois ?? 0) + 1,
      dernier_envoi_le: maintenant.toISOString(),
    }, { onConflict: 'user_id' })
    if (erreurEcriture) throw erreurEcriture

    if (codeTest) {
      logger.info('auth.code_sms.numero_test', { userId })
      return { ok: true }
    }
    await sendSms({ to: telephone, content: texteSmsCode(code), sender: EXPEDITEUR_SMS_DEFAUT })
    logger.info('auth.code_sms.envoye', { userId })
    return { ok: true }
  } catch (e) {
    logger.error('auth.code_sms.envoi_failed', { userId }, e)
    return { ok: false, raison: 'panne' }
  }
}

export type VerificationCode = 'ok' | 'invalide' | 'expire' | 'bloque' | 'absent' | 'panne'

/** Vérifie le code tapé. Réussi, la ligne disparaît : le code ne sert qu'une fois. */
export async function verifierCodeSms(
  admin: SupabaseClient,
  userId: string,
  code: string,
  maintenant: Date = new Date(),
): Promise<VerificationCode> {
  try {
    const { data: ligne, error } = await admin
      .from('codes_sms').select('code_hash, expire_le, essais').eq('user_id', userId).maybeSingle()
    if (error) throw error
    if (!ligne) return 'absent'
    if (Number(ligne.essais) >= ESSAIS_MAX) return 'bloque'
    if (new Date(ligne.expire_le as string).getTime() < maintenant.getTime()) return 'expire'

    const attendu = Buffer.from(String(ligne.code_hash), 'hex')
    const recu = Buffer.from(empreinte(userId, code), 'hex')
    if (attendu.length !== recu.length || !timingSafeEqual(attendu, recu)) {
      await admin.from('codes_sms').update({ essais: Number(ligne.essais) + 1 }).eq('user_id', userId)
      return Number(ligne.essais) + 1 >= ESSAIS_MAX ? 'bloque' : 'invalide'
    }
    await admin.from('codes_sms').delete().eq('user_id', userId)
    return 'ok'
  } catch (e) {
    logger.error('auth.code_sms.verification_failed', { userId }, e)
    return 'panne'
  }
}

/** La phrase à afficher pour un envoi refusé. */
export function phraseEnvoi(r: Exclude<EnvoiCode, { ok: true }>): string {
  switch (r.raison) {
    case 'attente': return `Un SMS vient de partir. Attends ${r.secondes} s avant d'en redemander un.`
    case 'numero': return phraseMobileRequis()
    case 'trop_d_envois': return 'Trop de codes demandés pour cette inscription. Recommence-la, ou écris-nous à contact@washboard.fr.'
    case 'plafond': return 'Trop d’inscriptions en ce moment. Réessaie dans quelques heures, ou écris-nous à contact@washboard.fr.'
    case 'panne': return 'Le SMS n’a pas pu partir. Réessaie dans un instant.'
  }
}
