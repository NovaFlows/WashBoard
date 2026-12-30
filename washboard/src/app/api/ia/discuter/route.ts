import Anthropic from '@anthropic-ai/sdk'
import { NextRequest, NextResponse } from 'next/server'
import { errorResponse } from '@/lib/apiError'
import { corpsJson, requeteInvalide } from '@/lib/corpsJson'
import { fuseauDuLaveur } from '@/lib/fuseaux'
import {
  CONSIGNES_COMMUNES, MAX_ACTIONS, MAX_DEMANDE, MODELE_EQUIPE, consignesDiscussion, lireActions, lireTours, messagesEquipe, outilsDiscussion, preparerAction,
  type ActionProposee, type RelaisEquipe, type ReponseEquipe, type TourEquipe,
} from '@/lib/ia/discussion'
import { prendreProposition } from '@/lib/ia/discussionsServeur'
import { GROUPE } from '@/lib/ia/equipe'
import { lireEquipe, noterAppel } from '@/lib/ia/equipeServeur'
import { MAX_PARTIE, choisirCollegues, toursPour } from '@/lib/ia/groupe'
import { OUTILS, appelerOutil, type LaveurIA } from '@/lib/ia/outils'
import { iaPermise } from '@/lib/ia/services'
import { ajouterUsage, coutReponse, jourUsage, lireUsage, usagePourEcran } from '@/lib/ia/usage'
import type { ContexteIA } from '@/lib/ia/socle'
import { commeLeLaveur } from '@/lib/ia/session'
import { logger } from '@/lib/logger'
import { cleanupRateLimit, rateLimit } from '@/lib/rateLimit'
import { requireWasher } from '@/lib/requireWasher'
import { createAdminClient } from '@/lib/supabase/admin'

// Un message à un collègue de « Mon équipe », et sa réponse (règles : lib/ia/discussion.ts).
// Coût : outils et règles communes sont mis en cache chez Anthropic, une fois pour tous les collègues, puis le rôle de chacun ; chaque laveur a une limite par jour (lib/ia/usage.ts), en plus du plafond posé dans la console.
export const maxDuration = 60

/** Allers-retours avec les outils pour une seule réponse. */
const MAX_ETAPES = 8
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
/** Au-delà, on arrête de chercher : la page doit répondre avant la limite de 60 s. */
const TEMPS_MAX_MS = 40_000

export async function POST(req: NextRequest) {
  const auth = await requireWasher()
  if (!auth.ok) return auth.response
  const { washerId } = auth.ctx
  const debut = Date.now()

  const corps = await corpsJson(req)
  const tours = lireTours(corps?.tours)
  const actions = corps?.actions === undefined ? null : lireActions(corps.actions)
  if (!corps || (corps.actions !== undefined && !actions)) return requeteInvalide()
  const dernier = tours.at(-1)
  if (!actions && (dernier?.de !== 'moi' || dernier.texte.length > MAX_DEMANDE)) return requeteInvalide()

  const admin = createAdminClient()
  const { data: washer, error } = await admin.from('washers').select('*').eq('id', washerId).maybeSingle()
  if (error || !washer) return errorResponse('ia.fiche_illisible', error ?? new Error('Fiche absente'), { washerId })
  if (!iaPermise(washer) || (washer.account_status && washer.account_status !== 'active')) {
    return NextResponse.json({ error: 'Cette fonction n’est pas encore ouverte sur votre compte.' }, { status: 403 })
  }
  const equipe = await lireEquipe(admin, washerId)
  // Toute l'équipe : qui répond se décide plus bas. Une proposition validée revient à celui qui l'a faite.
  const groupe = corps.agent === GROUPE
  let membre = groupe ? equipe.find(m => m.id === corps.qui) ?? equipe[0] : equipe.find(m => m.id === corps.agent)
  // Un collègue appelé pour sa partie d'un message à plusieurs demandes : le choix est déjà fait.
  const partie = groupe && !actions && typeof corps.partie === 'string' ? corps.partie.trim().slice(0, MAX_PARTIE) : ''
  if (!membre || (partie && membre.id !== corps.qui)) return requeteInvalide()

  const cle = process.env.ANTHROPIC_API_KEY
  if (!cle) return NextResponse.json({ error: 'Votre équipe ne peut pas répondre pour le moment. Réessayez plus tard.' }, { status: 503 })
  cleanupRateLimit()
  const court = partie ? rateLimit(`equipe-relais:${washerId}`, 90, 10 * 60_000) : rateLimit(`equipe:${washerId}`, 30, 10 * 60_000)
  if (!court.ok) {
    return NextResponse.json({ error: 'Vous avez envoyé beaucoup de messages. Réessayez dans quelques minutes.' }, { status: 429, headers: { 'Retry-After': String(court.retryAfter) } })
  }

  const fuseau = fuseauDuLaveur(washer), jour = jourUsage(debut, fuseau)
  let depense = await lireUsage(admin, washer, jour)
  const epuise = usagePourEcran(depense, washer, jour).pourcent >= 100
  // Une modification déjà proposée se valide même à 100 % : la faire ne coûte rien, seule la réponse du collègue manque.
  if (epuise && !actions) {
    return NextResponse.json({ error: 'Votre équipe a atteint sa limite du jour. Elle revient demain.', usage: usagePourEcran(depense, washer, jour) }, { status: 429 })
  }
  const ctx: ContexteIA = {
    admin, washer: washer as LaveurIA, fuseau, peutModifier: true, maintenant: debut, agir: faire => commeLeLaveur(admin, washer.user_id, faire),
  }
  const lancer = async (nom: string, args: unknown) => {
    const r = await appelerOutil(ctx, nom, args, e => logger.error('ia.outil_failed', { washerId, outil: nom }, e))
    if (r && !OUTILS[nom].lecture) logger.info('ia.action', { washerId, service: 'washboard', outil: nom, reussie: !r.isError })
    return { ok: !!r && !r.isError, texte: r?.content[0].text ?? 'Outil inconnu.' }
  }

  // Ce que le laveur vient de valider est fait ici, dans l'ordre, et s'arrête au premier refus : la suite en dépend souvent.
  // La même proposition est visible sur le téléphone et sur l'ordinateur : elle ne part qu'une fois.
  if (actions && typeof corps.proposition === 'string' && UUID.test(corps.proposition) && !await prendreProposition(admin, washerId, corps.proposition)) {
    return NextResponse.json({ error: 'Vous avez déjà répondu à cette proposition sur un autre appareil.' }, { status: 409 })
  }
  const faites: { titre: string; ok: boolean }[] = []
  let note: string | undefined
  if (actions) {
    const resultats: string[] = []
    for (const a of actions) {
      const r = await lancer(a.outil, a.args)
      faites.push({ titre: OUTILS[a.outil].titre, ok: r.ok })
      resultats.push(`${OUTILS[a.outil].titre} : ${r.ok ? 'fait' : 'PAS fait'}. ${r.texte.slice(0, 1200)}`)
      if (!r.ok) break
    }
    if (faites.length < actions.length) resultats.push(`Les ${actions.length - faites.length} modifications suivantes n’ont pas été lancées.`)
    // Un tour relu plus tard est coupé à 3 000 signes (lireTours) : la note aussi, au même endroit.
    note = `Le laveur a touché « Valider ». ${resultats.join(' | ')}`.slice(0, 2900)
    // Le planning ou les réglages viennent de changer : le collègue doit relire la fiche à jour.
    const { data: relue } = await admin.from('washers').select('*').eq('id', washerId).maybeSingle()
    if (relue) ctx.washer = relue as LaveurIA
  }
  let cout = 0
  /** Compté juste avant de répondre, même quand la réponse est ratée : elle a été payée. */
  const compter = async () => { if (cout) { depense = await ajouterUsage(admin, washer, jour, cout); cout = 0 } return usagePourEcran(depense, washer, jour) }
  const repondre = async (r: Pick<ReponseEquipe, 'texte' | 'actions'>) => NextResponse.json({ ...r, usage: await compter(), ...(groupe ? { qui: membre!.id } : {}), ...(note ? { note, faites } : {}) } satisfies ReponseEquipe)
  /** Le collègue n'a pas pu répondre. Si des modifications ont été faites, le laveur doit quand même le savoir : jamais une simple erreur. */
  const muet = async (statut: number) => (note ? repondre({ texte: '', actions: [] }) : NextResponse.json({ error: 'Je n’ai pas réussi à répondre. Réessayez.', usage: await compter() }, { status: statut }))
  if (epuise) return await repondre({ texte: '', actions: [] })

  try {
    const client = new Anthropic({ apiKey: cle, timeout: 30_000, maxRetries: 1 })
    if (groupe && !actions && !partie) {
      const { relais, jetons, panne } = await choisirCollegues(client, tours, equipe)
      if (jetons) cout += coutReponse(jetons)
      if (panne) logger.warn('ia.groupe_choix_failed', { washerId }, panne)
      if (relais.length > 1 && relais.every(r => r.partie)) return NextResponse.json({ relais, usage: await compter() } satisfies RelaisEquipe)
      membre = equipe.find(m => m.id === relais[0].qui)!
    }
    await noterAppel(admin, washerId, membre.id, debut)
    const quand = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'full', timeStyle: 'short', timeZone: fuseau }).format(debut)
    const suite: TourEquipe[] = note ? [...tours, { de: 'note', texte: note }] : tours
    const messages: Anthropic.MessageParam[] = messagesEquipe(groupe ? toursPour(membre, suite, equipe, partie) : suite, quand)
    const outils = outilsDiscussion(washer.slug) as Anthropic.Tool[]
    const usage = { entree: 0, cacheLu: 0, sortie: 0 }

    for (let etape = 1; etape <= MAX_ETAPES; etape++) {
      const reponse = await client.messages.create({
        model: MODELE_EQUIPE, max_tokens: 4000, tools: outils,
        system: [CONSIGNES_COMMUNES, consignesDiscussion(membre, equipe)].map(text => ({ type: 'text' as const, text, cache_control: { type: 'ephemeral' as const } })),
        messages, output_config: { effort: 'medium' },
      })
      cout += coutReponse(reponse.usage)
      usage.entree += reponse.usage.input_tokens; usage.cacheLu += reponse.usage.cache_read_input_tokens ?? 0; usage.sortie += reponse.usage.output_tokens
      const texte = reponse.content.flatMap(b => (b.type === 'text' ? [b.text] : [])).join('\n').trim()

      if (reponse.stop_reason === 'end_turn' && texte) {
        logger.info('ia.discussion', { washerId, agent: membre.id, etapes: etape, cout, ...usage })
        return await repondre({ texte, actions: [] })
      }
      if (reponse.stop_reason !== 'tool_use') {
        logger.warn('ia.discussion_arret', { washerId, agent: membre.id, raison: reponse.stop_reason })
        return await muet(502)
      }

      const appels = reponse.content.filter((b): b is Anthropic.ToolUseBlock => b.type === 'tool_use')
      const prepares = appels.map(b => preparerAction(b.name, b.input, washer.slug))
      const voulues = prepares.flatMap(p => (p && 'action' in p ? [p.action] : [])) as ActionProposee[]
      const fausse = prepares.some(p => p && 'erreur' in p)
      if (voulues.length && !fausse && voulues.length <= MAX_ACTIONS) {
        logger.info('ia.discussion', { washerId, agent: membre.id, etapes: etape, propose: voulues.length, cout, ...usage })
        return await repondre({ texte, actions: voulues })
      }
      if (Date.now() - debut > TEMPS_MAX_MS) break
      const resultats = await Promise.all(appels.map(async (b, i): Promise<Anthropic.ToolResultBlockParam> => {
        const p = prepares[i]
        const r = !p ? await lancer(b.name, b.input)
          : { ok: false, texte: 'erreur' in p ? p.erreur : `Pas encore proposé : corrige les autres modifications, ${MAX_ACTIONS} au plus, puis relance-les toutes ensemble.` }
        return { type: 'tool_result', tool_use_id: b.id, content: r.texte, is_error: !r.ok }
      }))
      messages.push({ role: 'assistant', content: reponse.content }, { role: 'user', content: resultats })
    }
    logger.warn('ia.discussion_trop_longue', { washerId, agent: membre.id })
    return await muet(504)
  } catch (e) {
    logger.error('ia.discussion_failed', { washerId, agent: membre.id }, e)
    return await muet(502)
  }
}
