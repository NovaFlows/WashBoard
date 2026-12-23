import { normaliser } from './chercher'

// Que faire d'une question avant même de chercher une réponse ? Règle d'Alexandre (2026-12-22) : « sur des trucs complexes ou de demande de feature, il faut nous
// l'envoyer ». Wash-E ne tranche donc jamais seul sur :
//  - les sujets sensibles (remboursement, résiliation, suppression du compte, accès perdu, piratage) : une décision ou une identité à vérifier, jamais une réponse
//    toute faite ;
//  - une demande de nouvelle fonction : une décision de l'équipe, et il ne promet ni date ni « on va le faire » ;
//  - un problème qui ne marche pas comme prévu : c'est peut-être un bug, que l'équipe doit voir.
// Les motifs couvrent le français, l'anglais, l'espagnol et l'allemand, sur un texte sans accents ni majuscules.

export type Orientation = 'sensible' | 'bug' | 'idee' | 'normal'

const SENSIBLE: RegExp[] = [
  /rembours|resili|supprim\w* (mon |le |ce )?compte|fermer (mon |le )?compte|desinscri|plus acces|perdu (l.|mon )?acces|perdu mon mot de passe|piratage|pirate|usurp|vol de compte|doublon de paiement|prelev\w* (en trop|deux fois)|debite\w* (en trop|deux fois)/,
  /refund|cancel (my |the )?subscription|delete (my |the )?account|close (my |the )?account|lost access|no longer have access|hacked|charged twice|double charge/,
  /reembolso|cancelar (mi |la )?suscripcion|eliminar (mi |la )?cuenta|cerrar (mi |la )?cuenta|perdi (el )?acceso|sin acceso|hackeado|cobrado dos veces/,
  /erstattung|ruckerstattung|abo kundigen|abonnement kundigen|konto (loschen|schliessen)|zugang verloren|keinen zugang|gehackt|doppelt abgebucht/,
]

const IDEE: RegExp[] = [
  /j.aimerais|il faudrait|ce serait (bien|top|genial)|serait bien|pourriez.vous (ajouter|rajouter|creer|prevoir)|possibilite de|nouvelle fonction|fonctionnalite|(ajouter|rajouter) (une |la )?(fonction|option)|integration|je souhaiterais|je voudrais (que|pouvoir)/,
  /i.d like|i would like|it would be (great|nice|good)|could you add|can you add|please add|feature request|new feature|integration/,
  /me gustaria|seria (genial|bueno|util)|podrian (anadir|agregar)|nueva funcion|funcionalidad|integracion/,
  /ich wunsche|ich hatte gern|es ware (gut|toll|schon)|konnten sie .* hinzufugen|neue funktion|funktion hinzu|integration/,
]

const BUG: RegExp[] = [
  /ne (marche|fonctionne) (pas|plus)|marche pas|marche plus|fonctionne pas|bug|erreur|impossible|n.arrive pas|n.y arrive pas|j.arrive pas|plante|bloque|disparu|ne s.affiche pas|ne s.enregistre pas|ne se (charge|ouvre) pas/,
  /doesn.t work|does not work|not working|isn.t working|error|can.t|cannot|unable to|broken|stuck|won.t (load|save|open)|nothing happens/,
  /no funciona|no me deja|no puedo|no consigo|error|se bloquea|no se guarda|no carga|no abre/,
  /funktioniert nicht|geht nicht|fehler|kann nicht|nicht moglich|hangt|wird nicht gespeichert|ladt nicht|offnet sich nicht/,
]

/** Un problème déjà identifié par l'équipe : à ajouter ici dès qu'un bug est connu, pour que Wash-E arrête de renvoyer les laveurs vers une fonction qui ne
 *  marche pas, et passe leur question à l'équipe. À retirer une fois corrigé. Chaque entrée : des mots-clés (sans accents, un seul suffit) et ce que Wash-E dit. */
export const PROBLEMES_CONNUS: { motsCles: string[]; message: string }[] = []

export function orienter(question: string): Orientation {
  const q = normaliser(question)
  if (SENSIBLE.some(m => m.test(q))) return 'sensible'
  if (IDEE.some(m => m.test(q))) return 'idee'
  if (BUG.some(m => m.test(q))) return 'bug'
  return 'normal'
}

export function problemeConnu(question: string): string | null {
  const q = normaliser(question)
  return PROBLEMES_CONNUS.find(p => p.motsCles.some(m => q.includes(normaliser(m))))?.message ?? null
}

// Une question sans sujet (« ça marche pas », « je veux désactiver ça ») : on ne devine pas, on demande de préciser. Sans ça, la recherche locale tombait sur
// la première réponse qui contenait « marche » (les notifications) et l'équipe recevait une question vide.
const MOTS_SANS_SUJET = new Set([
  'ca', 'cela', 'ceci', 'ce', 'truc', 'machin', 'chose', 'je', 'j', 'tu', 'il', 'on', 'veux', 'voudrais', 'peux', 'puis', 'faut', 'fait', 'le', 'la', 'les', 'l', 'un', 'une',
  'ne', 'n', 'pas', 'plus', 'rien', 'marche', 'marchent', 'fonctionne', 'fonctionnent', 'bug', 'bugue', 'probleme', 'souci', 'erreur', 'desactiver', 'activer', 'enlever',
  'changer', 'modifier', 'supprimer', 'retirer', 'help', 'aide', 'aidez', 'moi', 'me', 'm', 'ca', 'est', 'a', 'y', 'de', 'des', 'du', 'd', 'mais', 'et', 'ou', 'alors',
  'doesn', 't', 'work', 'works', 'not', 'it', 'this', 'that', 'i', 'want', 'to', 'no', 'funciona', 'quiero', 'esto', 'eso', 'es', 'funktioniert', 'nicht', 'das', 'ich', 'will',
])

export function tropVague(question: string): boolean {
  const mots = normaliser(question).split(' ').filter(Boolean)
  return mots.length > 0 && mots.every(m => MOTS_SANS_SUJET.has(m))
}
