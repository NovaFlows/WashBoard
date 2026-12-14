import type { PaysTelephone, TerritoireLointain } from '@/lib/phone'

// Pays ouverts à l'inscription (2026-11-14).
//
// Le Luxembourg et le Québec sont CODÉS (téléphone, profil de facturation), mais ils ne s'ouvrent
// pas tout seuls : le code de confirmation arrive par SMS, et rien ne prouve encore que Brevo le
// livre là-bas (expéditeur « WashBoard » en lettres, refusé en Amérique du Nord ; pays à activer
// dans le compte). Un pays ouvert trop tôt enfermerait ses inscrits devant un code qui n'arrive pas.
//
// Une variable d'environnement les allume, sans nouveau déploiement de code :
//   NEXT_PUBLIC_PAYS_INSCRIPTION = FR,BE,CH,LU      (liste séparée par des virgules)
// Elle est publique (préfixe NEXT_PUBLIC_) parce que la page d'inscription en a besoin pour
// n'afficher que ces pays ; le serveur lit la même, et refuse les autres. Absente : FR, BE, CH.
// La valeur est lue au DÉPLOIEMENT : après l'avoir changée, il faut redéployer.

export const PAYS_OUVERTS_PAR_DEFAUT: readonly PaysTelephone[] = ['FR', 'BE', 'CH', 'LU', 'DE', 'ES']
// Le Québec est codé (téléphone, facturation) mais PAS ouvrable, même par la variable d'environnement :
// le fuseau de l'appli est celui de Paris dans une cinquantaine de fichiers (6 h de décalage au Québec :
// créneaux, rappels et jours qui basculent faux). À ajouter ici quand le fuseau sera par laveur.
// L'Allemagne et l'Espagne (2026-11-15) sont ouvertes par défaut à la demande d'Alexandre ; leurs profils de
// facturation attendent toujours une relecture par un comptable de chaque pays.
const CONNUS: readonly PaysTelephone[] = ['FR', 'BE', 'CH', 'LU', 'DE', 'ES']

/** Les pays ouverts à l'inscription. La France y est toujours : on ne ferme pas le pays d'origine. */
export function paysOuverts(valeur: string | undefined = process.env.NEXT_PUBLIC_PAYS_INSCRIPTION): PaysTelephone[] {
  const demandes = String(valeur ?? '')
    .split(',')
    .map(p => p.trim().toUpperCase())
    .filter((p): p is PaysTelephone => (CONNUS as readonly string[]).includes(p))
  const liste = demandes.length > 0 ? demandes : [...PAYS_OUVERTS_PAR_DEFAUT]
  return [...new Set<PaysTelephone>(['FR', ...liste])]
}

// Polynésie française (PF), Nouvelle-Calédonie (NC), Wallis-et-Futuna (WF), Saint-Pierre-et-Miquelon (PM)
// (2026-12) : leurs numéros sont reconnus partout, mais le code SMS d'inscription n'y part que si le
// territoire est nommé dans la même variable : NEXT_PUBLIC_PAYS_INSCRIPTION = FR,BE,CH,PF,NC
// Fermés par défaut (SMS chers, cibles classiques de la fraude). Hors de `PaysTelephone`, donc absents
// de la liste déroulante de l'inscription : on y tape le numéro avec son indicatif (+689…).

const TERRITOIRES: readonly TerritoireLointain[] = ['PF', 'NC', 'WF', 'PM']

export function territoiresOuverts(valeur: string | undefined = process.env.NEXT_PUBLIC_PAYS_INSCRIPTION): TerritoireLointain[] {
  const demandes = String(valeur ?? '').split(',').map(p => p.trim().toUpperCase())
  return TERRITOIRES.filter(t => demandes.includes(t))
}

/** Pour les messages d'aide : le nom, un exemple, et comment le dire dans « Il faut un numéro de mobile (…) ». */
export const AIDE_TERRITOIRES: Readonly<Record<TerritoireLointain, { libelle: string; exemple: string; mobile: string }>> = {
  PF: { libelle: 'Polynésie française', exemple: '+689 87 12 34 56', mobile: '+689 87, 88 ou 89 en Polynésie française' },
  NC: { libelle: 'Nouvelle-Calédonie', exemple: '+687 75 12 34', mobile: '+687 en Nouvelle-Calédonie' },
  WF: { libelle: 'Wallis-et-Futuna', exemple: '+681 82 12 34', mobile: '+681 à Wallis-et-Futuna' },
  PM: { libelle: 'Saint-Pierre-et-Miquelon', exemple: '+508 55 12 34', mobile: '+508 à Saint-Pierre-et-Miquelon' },
}

/** « , +689 87 12 34 56 en Polynésie française » pour chaque territoire ouvert ; vide si aucun. */
export function exemplesTerritoiresOuverts(valeur?: string): string {
  return territoiresOuverts(valeur).map(t => `, ${AIDE_TERRITOIRES[t].exemple} en ${AIDE_TERRITOIRES[t].libelle}`).join('')
}
