import { normalizePhone as canonique, territoireLointain } from './phone'

/** Territoire lointain (PF, NC, WF, PM) visé par un numéro tel que saisi : « + » ou « 00 » puis l'indicatif.
 *  Lu sur l'indicatif seul, même si le reste du numéro est invalide : un numéro douteux vers ces
 *  territoires ne doit pas passer le verrou. */
function territoireVise(brut: string | null | undefined) {
  const m = /^\s*(?:\+|00)\s*(689|687|681|508)/.exec(String(brut ?? ''))
  return m ? territoireLointain(`+${m[1]}0`) : null
}

/** Un SMS vers un client de PF, NC, WF ou PM ne part que si le laveur est lui-même dans ce territoire
 *  (SMS à 8-20 crédits, destination que rien ne limitait côté réservation publique). Vaut même quand
 *  le territoire est ouvert dans NEXT_PUBLIC_PAYS_INSCRIPTION : l'ouverture concerne l'inscription.
 *  Toute autre destination est autorisée ici, comme avant. */
export function smsClientAutorise(telephoneLaveur: string | null | undefined, telephoneClient: string | null | undefined): boolean {
  const cible = territoireVise(telephoneClient)
  if (!cible) return true
  return territoireLointain(canonique(telephoneLaveur)) === cible
}
