import type { ActionProposee, TourEquipe } from './discussion'

// Les conversations avec « Mon équipe », côté navigateur : elles restent sur l'appareil du laveur (rien en base).

export type MsgFil = {
  de: 'moi' | 'collegue' | 'note'; texte: string
  actions?: ActionProposee[]
  /** Où en est la proposition. `remplacee` : le laveur a écrit autre chose sans répondre. */
  etat?: 'attente' | 'envoi' | 'validee' | 'refusee' | 'remplacee'
  faites?: { titre: string; ok: boolean }[]
}
export type Fils = Record<string, MsgFil[]>
const MAX_PAR_FIL = 60
const cle = (slug: string) => `wb-equipe-${slug}`

export const estOui = (texte: string): boolean =>
  /^(oui|ouais|ok|okay|d’accord|d'accord|vas[- ]y|valide|valider|c’est bon|c'est bon|parfait|go|yes|yep|sí|si|vale|ja|passt|oui vas[- ]y|ok vas[- ]y)[\s.!]*$/i.test(texte.trim())

/** Ce qui part au serveur : la proposition elle-même est redite au collègue, sinon il ne saurait plus ce qu'il avait préparé. */
export function toursDuFil(fil: readonly MsgFil[]): TourEquipe[] {
  return fil.flatMap(m => {
    const tours: TourEquipe[] = m.texte.trim() ? [{ de: m.de, texte: m.texte }] : []
    if (m.actions?.length) {
      const quoi = m.actions.map(a => `${a.titre} (${a.resume})`).join(' ; ')
      const suite = { attente: 'en attente de sa réponse', envoi: 'il vient de toucher « Valider »', validee: 'il a touché « Valider »', refusee: 'il a touché « Non » : rien n’a été fait', remplacee: 'il a écrit autre chose sans valider : rien n’a été fait' }[m.etat ?? 'attente']
      tours.push({ de: 'note', texte: `Tu as proposé au laveur : ${quoi}. ${suite[0].toUpperCase()}${suite.slice(1)}.` })
    }
    return tours
  })
}

export function lireFils(slug: string, depot: Pick<Storage, 'getItem'>): Fils {
  try {
    const lu = JSON.parse(depot.getItem(cle(slug)) ?? '{}') as Fils
    if (!lu || typeof lu !== 'object' || Array.isArray(lu)) return {}
    return Object.fromEntries(Object.entries(lu).filter(([, f]) => Array.isArray(f)).map(([id, f]) => [id, f
      .filter(m => m && typeof m.texte === 'string' && ['moi', 'collegue', 'note'].includes(m.de))
      // Page fermée pendant l'enregistrement : on ne sait pas s'il a abouti, donc plus de bouton à retoucher.
      .map(m => (m.etat === 'envoi' ? { ...m, etat: 'validee' as const } : m))]))
  } catch { return {} }
}
export function garderFils(slug: string, fils: Fils, depot: Pick<Storage, 'setItem'>): void {
  try { depot.setItem(cle(slug), JSON.stringify(Object.fromEntries(Object.entries(fils).map(([id, f]) => [id, f.slice(-MAX_PAR_FIL)])))) } catch { /* stockage plein ou refusé : la conversation vit le temps de la page */ }
}

/** « **gras** », tirets et retours à la ligne : la seule mise en forme demandée au collègue. */
export function morceaux(texte: string): { gras: boolean; texte: string }[] {
  return texte.replace(/^[ \t]*[-*] +/gm, '• ').split(/(\*\*[^*\n]+\*\*)/).filter(Boolean).map(x => (/^\*\*[^*]+\*\*$/.test(x) ? { gras: true, texte: x.slice(2, -2) } : { gras: false, texte: x }))
}
