import type { GuideEntry, GuideSection } from '@/lib/guide'
import { GUIDE_WASH_E } from './complements'

// Le moteur de réponse de Wash-E, première version : pas d'IA, pas de clé, 0 €. Il cherche la question de l'utilisateur dans le guide d'aide de l'appli
// (lib/guide.ts, déjà traduit en anglais, espagnol et allemand), dans la langue de l'utilisateur. Quand l'IA sera branchée (Claude Haiku), elle remplacera
// cette fonction sans toucher à l'écran : même entrée (une question), même sortie (des réponses du guide).

type Traduire = (phrase: string) => string
export type Reponse = { entry: GuideEntry; section: GuideSection; score: number }

/** Minuscules, sans accents ni ponctuation : « Où est-ce ? » → « ou est ce ». */
export function normaliser(texte: string): string {
  return texte
    .toLowerCase()
    .replace(/œ/g, 'oe').replace(/ß/g, 'ss')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

const MOTS_VIDES = new Set((
  // français
  'le la les un une des du de dans sur pour par avec sans mon ma mes ton ta tes son sa ses notre votre vos nos leur que qui quoi quel quelle quels quelles est sont suis ete etre ai as avez avons ont ' +
  'je tu il elle nous vous ils elles on ce cet cette ces ca cela ici la et ou mais donc car ne pas plus se au aux en y comment pourquoi quand faire fais peux peut puis veux voudrais veut ' +
  'est ce que je dois fait voir ou besoin aide svp bonjour bonsoir salut merci ' +
  // anglais
  'the a an of to in on for with without my your our his her their is are am be been do does did can could would should how what where when why which who i you he she we they it this that these those and or but not no at by from as ' +
  'please hello hi thanks have has had want need ' +
  // espagnol
  'el los las una unos unas del al con sin por para mi mis tu tus su sus que como donde cuando porque cual quien yo es son soy ser hacer puedo puede quiero necesito hola gracias ' +
  // allemand
  'der die das ein eine einen einem einer des dem den und oder aber nicht kein mit ohne fur auf von zu bei mein meine dein deine sein ihre ihr wie was wo wann warum welche wer ich du er sie wir ist sind kann kannst mochte brauche hallo danke'
).split(/\s+/))

/** Racine approchée d'un mot : « horaires » et « horaire » se rejoignent, « changer » et « change » aussi. */
function racine(mot: string): string {
  const r = mot.replace(/(ements|ement|ations|ation|ments|ment|eurs|euse|ees|ing|ung|en|es|er|ez|ed|s|x|e)$/, '')
  return r.length >= 3 ? r : mot
}

function motsDe(texte: string): string[] {
  return normaliser(texte).split(' ').filter(m => m.length >= 3 && !MOTS_VIDES.has(m))
}

function correspond(racinesChamp: string[], racineMot: string): boolean {
  return racinesChamp.some(r => r === racineMot || (racineMot.length >= 4 && r.length >= 4 && (r.startsWith(racineMot) || racineMot.startsWith(r))))
}

const sansLiens = (s: string) => s.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')

const POIDS = { question: 8, motsCles: 5, titre: 2, reponse: 1 }
/** En dessous, on ne propose rien : mieux vaut passer la question à l'équipe qu'une réponse à côté. */
export const SEUIL_REPONSE = 5

export function chercherReponses(question: string, t: Traduire, guide: GuideSection[] = GUIDE_WASH_E, max = 3): Reponse[] {
  const mots = [...new Set(motsDe(question).map(racine))]
  if (mots.length === 0) return []

  const trouvees: Reponse[] = []
  for (const section of guide) {
    const titre = motsDe(t(section.title)).map(racine)
    for (const entry of section.entries) {
      const champs = {
        question: motsDe(t(entry.question)).map(racine),
        motsCles: (entry.keywords ?? []).flatMap(k => motsDe(k)).map(racine),
        reponse: motsDe(sansLiens(t(entry.answer))).map(racine),
      }
      let score = 0
      let couverts = 0
      for (const mot of mots) {
        let gain = 0
        if (correspond(champs.question, mot)) gain += POIDS.question
        if (correspond(champs.motsCles, mot)) gain += POIDS.motsCles
        if (correspond(titre, mot)) gain += POIDS.titre
        if (correspond(champs.reponse, mot)) gain += POIDS.reponse
        if (gain > 0) couverts += 1
        score += gain
      }
      // Un mot qui n'apparaît que dans le corps d'une réponse ne suffit pas : il faut qu'il touche la question, ses mots-clés ou son titre,
      // ou que plusieurs mots de la question se retrouvent ensemble.
      if (score < SEUIL_REPONSE && !(couverts >= 2 && score >= 3)) continue
      // Une réponse qui couvre tous les mots de la question vaut plus qu'une qui n'en couvre qu'un très bien.
      score += Math.round((couverts / mots.length) * 10)
      trouvees.push({ entry, section, score })
    }
  }
  return trouvees.sort((a, b) => b.score - a.score).slice(0, max)
}
