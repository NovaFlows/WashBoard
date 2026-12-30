import { z } from 'zod'
import { ACCORD_ECRIT, APPELER, CONSIGNES, OUTILS, decrireOutils } from './outils'
import { FICHES, listeEquipe, roleDe, type Membre } from './equipe'
import { outilPour } from './socle'
import type { UsageEquipe } from './usage'

// Parler à un collègue de « Mon équipe » directement dans WashBoard (Alexandre, 2026-12-28), sans passer par Claude ni ChatGPT.
//
// L'abonnement Claude ou ChatGPT du laveur ne sert pas ici : la connexion ne marche que dans l'autre sens (eux vers WashBoard). C'est la clé de
// WashBoard, comme pour Wash-E. Mêmes outils et même cloisonnement que l'assistant relié (outils.ts).
//
// Une modification n'est JAMAIS faite par le modèle : il la prépare, l'écran montre ce qui va changer, et seul le bouton « Valider » la lance.
// L'écran envoie la conversation à chaque message ; elle est enregistrée à part (discussionsServeur.ts).

export const MODELE_EQUIPE = 'claude-haiku-5-5'
export const MAX_DEMANDE = 2000
const MAX_TOURS = 24
export const MAX_ACTIONS = 8

/** `note` : ce que WashBoard dit au collègue (proposition validée ou refusée, et son résultat). Jamais montrée au laveur. */
export type TourEquipe = { de: 'moi' | 'collegue' | 'note'; texte: string; /** Dans la discussion de toute l'équipe : le collègue qui a écrit ou proposé. */ qui?: string }
/** Une modification préparée. `resume` : la phrase montrée au laveur au-dessus du bouton. */
export type ActionProposee = { outil: string; titre: string; resume: string; args: Record<string, unknown> }
export type ReponseEquipe = { texte: string; actions: ActionProposee[]; usage: UsageEquipe; note?: string; faites?: { titre: string; ok: boolean }[]; /** Discussion de toute l'équipe : qui a répondu. */ qui?: string }
/** Plusieurs demandes dans un même message au groupe : l'écran appelle chaque collègue, et chaque réponse arrive dès qu'elle est prête. */
export type RelaisEquipe = { relais: { qui: string; partie: string }[]; usage: UsageEquipe }

export function lireTours(v: unknown): TourEquipe[] {
  if (!Array.isArray(v)) return []
  return v.filter((t): t is TourEquipe => !!t && ['moi', 'collegue', 'note'].includes(t.de) && typeof t.texte === 'string' && !!t.texte.trim())
    .slice(-MAX_TOURS).map(t => ({ de: t.de, texte: t.texte.slice(0, 3000), ...(typeof t.qui === 'string' && Object.hasOwn(FICHES, t.qui) ? { qui: t.qui } : {}) }))
}

/** Les tours, dans l'ordre exigé par l'API : le laveur d'abord, puis chacun son tour. */
export function messagesEquipe(tours: readonly TourEquipe[], maintenant: string): { role: 'user' | 'assistant'; content: string }[] {
  const r: { role: 'user' | 'assistant'; content: string }[] = []
  for (const t of tours) {
    const role = t.de === 'collegue' ? 'assistant' as const : 'user' as const
    const content = t.de === 'note' ? `[WashBoard : ${t.texte}]` : t.texte
    const dernier = r.at(-1)
    if (dernier?.role === role) dernier.content += `\n${content}`
    else if (r.length || role === 'user') r.push({ role, content })
  }
  const dernier = r.at(-1)
  if (dernier?.role === 'user') dernier.content = `[Nous sommes le ${maintenant}]\n${dernier.content}`
  return r
}

const BOUTON = `Pour modifier quelque chose, n'attends pas un accord écrit : appelle directement l'outil de modification, avec dans « resume » la phrase que le laveur va lire : ce qui va changer, précisément et dans sa langue (quoi, qui, quand, avant et après), sans identifiant. Rien n'est fait à ce moment-là : WashBoard lui montre cette phrase avec un bouton « Valider », et l'outil ne part que s'il le touche. Si une demande a besoin de plusieurs modifications, appelle tous les outils d'un coup. Ne dis jamais qu'une modification est faite tant que WashBoard ne te l'a pas confirmé, et n'écris jamais toi-même une ligne entre crochets « [WashBoard : … ] ».`

/** Les règles communes, mot pour mot les mêmes pour tous les collègues et tous les laveurs : placées devant, avec les outils, elles ne se paient
 *  plein tarif qu'une fois, même quand le laveur change de collègue. N'y mettre ni prénom, ni date, ni rien qui dépende du compte. */
export const CONSIGNES_COMMUNES = CONSIGNES.replace(ACCORD_ECRIT, BOUTON)

export function consignesDiscussion(m: Membre, equipe: readonly Membre[]): string {
  const r = roleDe(m)
  return `Tu es ${r.tu_es}, un collègue IA dans l'équipe d'un laveur de voitures. Ton métier : ${r.metier}. Ton caractère : ${r.caractere}
Tu parles avec le laveur dans l'application WashBoard, comme dans une messagerie : ton prénom et ton visage sont déjà à l'écran, ne te présente pas. Écris comme on écrit à un collègue : deux à cinq phrases courtes, « vous » en français, sans titre, sans tableau, sans emoji. Une liste avec des tirets si tu donnes plusieurs éléments, du **gras** pour un chiffre ou une heure importante, rien d'autre comme mise en forme. Un texte à envoyer ou à publier s'écrit seul, prêt à copier.
Si on te demande si tu es une vraie personne, dis que tu es un agent IA.
${r.demande_precise}
Quand il demande un point complet, fais ces étapes, en commençant tout de suite par ce que tu peux lire :
${r.etapes.join('\n')}
Tes collègues : ${listeEquipe(equipe)}. Tu peux répondre à leur place : ne renvoie pas le laveur vers eux.
Utilise toujours les vraies données WashBoard et n'invente rien : si tu ne l'as pas lu avec un outil, va le lire. Tu travailles quand le laveur t'écrit, jamais tout seul plus tard : ne promets ni rappel, ni surveillance, ni envoi de message.`
}

/** Les mêmes outils que l'assistant relié, sans « appeler un collègue » ; chaque modification porte en plus la phrase à montrer. */
export function outilsDiscussion(slug: string) {
  return decrireOutils(true, undefined, slug).filter(o => o.name !== APPELER).map(o => {
    if (OUTILS[o.name].lecture) return { name: o.name, description: o.description, input_schema: o.inputSchema as { type: 'object' } }
    const s = o.inputSchema as { type: 'object'; properties?: object; required?: string[] }
    return {
      name: o.name, description: o.description,
      input_schema: {
        ...s, required: [...(s.required ?? []), 'resume'],
        properties: { ...s.properties, resume: { type: 'string', description: 'La phrase montrée au laveur.' } },
      },
    }
  })
}

const estModification = (nom: string): boolean => Object.hasOwn(OUTILS, nom) && !OUTILS[nom].lecture

/** Une modification demandée par le modèle, vérifiée avant d'être montrée. `erreur` lui est renvoyée pour qu'il corrige. `null` : simple lecture. */
export function preparerAction(nom: string, entree: unknown, slug?: string): { action: ActionProposee } | { erreur: string } | null {
  if (!estModification(nom)) return null
  const { resume, ...args } = (entree && typeof entree === 'object' ? entree : {}) as Record<string, unknown>
  if (typeof resume !== 'string' || !resume.trim()) return { erreur: 'Il manque « resume », la phrase à montrer au laveur.' }
  const lu = outilPour(OUTILS[nom], slug).schema.safeParse(args)
  if (!lu.success) return { erreur: `Informations invalides : ${lu.error.issues.map(i => `${i.path.join('.') || 'demande'} (${i.message})`).join(' ; ')}` }
  return { action: { outil: nom, titre: OUTILS[nom].titre, resume: resume.trim().slice(0, 400), args } }
}

/** Les modifications que le laveur vient de valider. `null` si la demande n'a pas la bonne forme. */
export function lireActions(v: unknown): Pick<ActionProposee, 'outil' | 'args'>[] | null {
  const lu = z.array(z.object({ outil: z.string(), args: z.record(z.string(), z.unknown()) })).min(1).max(MAX_ACTIONS).safeParse(v)
  return lu.success && lu.data.every(a => estModification(a.outil)) ? lu.data : null
}
