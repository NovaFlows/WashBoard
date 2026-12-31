import { sansAccents } from '@/lib/ia/socle'
import { BESOIN_MAX } from '@/lib/demandesDevis'

// Le devis demandé dans la conversation (Alexandre, 2026-12-31) : un nouveau canal, à côté du formulaire de la page de réservation.
// Règles pures : ce que le robot doit avoir compris avant d'enregistrer. L'écriture est dans demandesServeur.ts.

export type DemandeRobot = { objet: string; besoin: string; nom: string; adresse: string }

const RUE = /\b(rue|avenue|av|bd|boulevard|chemin|impasse|allee|allees|place|route|quai|cours|square|residence|lotissement|hameau|lieu[- ]dit|street|road|strasse|straat|laan|weg|via|calle)\b|stra(ss|ß)e\b/
/** Une ville seule ne suffit pas pour aller laver : l'adresse reste vide, et le client la donne en acceptant le devis. */
export function adresseComplete(lieu: string): boolean {
  const l = sansAccents(lieu)
  return /\d/.test(l.replace(/\b\d{4,5}\b/g, '')) && (RUE.test(l) || /^\d{1,4}\s*(bis|ter|[a-d])?[\s,]+[^\d,]{4,}/.test(l))
}

const mots = (texte: string) => sansAccents(texte).split(/[^\p{L}\p{N}]+/u).filter(Boolean)

/** Un nom ou une ville que le robot aurait devinés n'entrent pas chez le laveur. Trois lettres suffisent (« versaille », « Versailles ») ;
 *  dans un autre alphabet, le robot écrit le nom autrement que le client : on lui fait confiance. */
const ecritParLeClient = (valeur: string, client: string): boolean => {
  if (/[^\p{Script=Latin}\p{P}\p{N}\p{S}\p{Z}\p{M}\s]/u.test(client.replace(/\p{Extended_Pictographic}/gu, ''))) return true
  const dits = new Set(mots(client).map(m => m.slice(0, 3)))
  return mots(valeur).some(m => m.length > 1 && dits.has(m.slice(0, 3)))
}

type Lue = { ok: true; demande: DemandeRobot; lieu: string } | { ok: false; manque: string }

/** `client` : tout ce que le client a écrit. `auCentre` : le laveur ne se déplace pas, le lieu n'est pas demandé. */
export function lireDemandeRobot(a: Record<string, unknown>, client: string, objets: readonly string[], auCentre: boolean): Lue {
  const lu = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[ \t]+/g, ' ').trim().slice(0, max) : '')
  const besoin = lu(a.besoin, BESOIN_MAX - 400), nom = lu(a.nom, 100), lieu = lu(a.lieu, 300)
  const manque = [
    besoin.length < 5 ? 'ce qu’il faut nettoyer' : '',
    nom.length < 2 || !ecritParLeClient(nom, client) ? 'son nom ou son prénom' : '',
    !auCentre && (lieu.length < 2 || !ecritParLeClient(lieu, client)) ? 'la ville ou l’adresse du lavage' : '',
  ].filter(Boolean)
  if (manque.length) return { ok: false, manque: manque.join(', ') }
  const voulu = sansAccents(lu(a.categorie, 60)), complete = adresseComplete(lieu)
  return {
    ok: true, lieu,
    demande: {
      objet: (objets.find(o => sansAccents(o) === voulu) ?? 'Autre').slice(0, 60), nom,
      besoin: lieu && !complete ? `${besoin}\nLieu : ${lieu}` : besoin, adresse: complete ? lieu : '',
    },
  }
}
