import type { SupabaseClient } from '@supabase/supabase-js'
import { ajouterJours } from '@/lib/chiffresPeriode'
import { fuseauDuLaveur, type SourceFuseau } from '@/lib/fuseaux'
import { logger } from '@/lib/logger'
import { migrationEnAttente } from '@/lib/migrationEnAttente'
import { COMPTES_INTERNES_EXCLUS_DIFFUSION, planEffectif, type AbonnementInfo } from '@/lib/plan'
import { FICHES, GROUPE } from './equipe'
import { jourUsage, pourcentage } from './usage'

// Outil interne : quel laveur parle à « Mon équipe », et combien de messages il envoie (Alexandre, 2026-12-28). JAMAIS ce qu'il écrit :
// la requête ne demande pas le texte, il ne sort donc pas de la base.

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Admin = SupabaseClient<any, any, any>
type Laveur = AbonnementInfo & SourceFuseau & { id: string; name: string; slug: string }
export type Periode = 'jour' | 'hier' | 'semaine'
/** `pourcent` : part de la limite du jour, la plus haute de la période. `messages` à 0 : il l'a utilisée puis a effacé ses discussions. */
export type LigneUsage = { id: string; name: string; interne: boolean; messages: number; avec: string[]; pourcent: number }
export type SuiviUsage = Record<Periode, LigneUsage[]>

const INTERNES = new Set([...COMPTES_INTERNES_EXCLUS_DIFFUSION, 'autonettoyage'])
const JOUR_MS = 86_400_000

export function resumerUsage(laveurs: readonly Laveur[], messages: readonly { washer_id: string; agent: string; cree_le: string }[], usages: readonly { washer_id: string; jour: string; montant: number | string }[], maintenant: number): SuiviUsage {
  const r: SuiviUsage = { jour: [], hier: [], semaine: [] }
  for (const w of laveurs) {
    const fuseau = fuseauDuLaveur(w), auj = jourUsage(maintenant, fuseau)
    const siens = messages.filter(m => m.washer_id === w.id).map(m => ({ agent: m.agent, jour: jourUsage(Date.parse(m.cree_le), fuseau) }))
    const depenses = usages.filter(u => u.washer_id === w.id && Number(u.montant) > 0)
    const plages: [Periode, string, string][] = [['jour', auj, auj], ['hier', ajouterJours(auj, -1), ajouterJours(auj, -1)], ['semaine', ajouterJours(auj, -6), auj]]
    for (const [periode, du, au] of plages) {
      const m = siens.filter(x => x.jour >= du && x.jour <= au), d = depenses.filter(u => u.jour >= du && u.jour <= au)
      if (!m.length && !d.length) continue
      const parAgent = new Map<string, number>()
      for (const x of m) parAgent.set(x.agent, (parAgent.get(x.agent) ?? 0) + 1)
      r[periode].push({
        id: w.id, name: w.name, interne: INTERNES.has(w.slug), messages: m.length,
        avec: [...parAgent].sort((a, b) => b[1] - a[1]).map(([a]) => (a === GROUPE ? 'Toute l’équipe' : FICHES[a]?.prenom ?? a)),
        pourcent: Math.max(0, ...d.map(u => pourcentage(Number(u.montant), planEffectif(w), u.jour))),
      })
    }
  }
  for (const p of Object.values(r)) p.sort((a, b) => Number(a.interne) - Number(b.interne) || b.messages - a.messages || b.pourcent - a.pourcent)
  return r
}

/** `null` : la base n'a pas répondu. L'espace équipe s'affiche quand même. */
export async function chargerSuiviUsage(admin: Admin, maintenant = Date.now()): Promise<SuiviUsage | null> {
  const depuis = maintenant - 8 * JOUR_MS
  const messages: { id: string; washer_id: string; agent: string; cree_le: string }[] = []
  const rate = (table: string, error: unknown) => { if (!migrationEnAttente(error)) logger.error('equipe.usage_ia_illisible', { table }, error); return null }
  const lireMessages = async () => {
    for (let de = 0; ; de += 1000) {
      const { data, error } = await admin.from('discussions_equipe').select('id, washer_id, agent, cree_le').eq('contenu->>de', 'moi').gte('cree_le', new Date(depuis).toISOString()).order('cree_le').order('id').range(de, de + 999)
      if (error) return error
      messages.push(...data)
      if (data.length < 1000) return null
    }
  }
  const [panne, usages] = await Promise.all([lireMessages(), admin.from('usage_equipe_ia').select('washer_id, jour, montant').gte('jour', new Date(depuis).toISOString().slice(0, 10))])
  if (panne) return rate('discussions_equipe', panne)
  if (usages.error) return rate('usage_equipe_ia', usages.error)
  const ids = [...new Set([...messages, ...usages.data].map(x => x.washer_id as string))]
  if (!ids.length) return { jour: [], hier: [], semaine: [] }
  const { data: laveurs, error } = await admin.from('washers').select('*').in('id', ids)
  if (error) return rate('washers', error)
  return resumerUsage(laveurs as Laveur[], messages, usages.data, maintenant)
}
