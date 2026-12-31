import { NextRequest, NextResponse } from 'next/server'
import Anthropic from '@anthropic-ai/sdk'
import { requireWasher } from '@/lib/requireWasher'
import { rateLimit } from '@/lib/rateLimit'
import { logger } from '@/lib/logger'
import { createAdminClient } from '@/lib/supabase/admin'
import { chargerDonneesLaveur, questionSurSesDonnees } from '@/lib/washE/donneesLaveur'
import { chargerEtatCompte } from '@/lib/washE/etatCompte'
import { contratsOuverts } from '@/lib/contrats'
import { iaOuverte, museOuvert, terrainOuvert } from '@/lib/ia/services'
import { washEOuvert } from '@/lib/washE/ouverture'
import { MAX_QUESTION, MODELE_WASH_E, SCHEMA_REPONSE, consignes, construireMessages, nettoyerLiens, type Tour } from '@/lib/washE/consignes'

// Le moteur IA de Wash-E : Claude Haiku répond à partir du guide d'aide (lib/washE/consignes.ts). Si la clé n'est pas posée, si le compte n'est pas dans la liste
// ouverte ou si l'IA échoue, la route le dit (503 / 403 / 502) et l'écran retombe sur la recherche dans le guide, sans que le laveur voie d'erreur.
//
// Coût : le guide (≈10 000 jetons) est mis en cache chez Anthropic ; une question coûte alors une fraction de centime. Garde-fous : connexion obligatoire, 15 questions par
// 10 minutes et 80 par jour et par laveur (en mémoire, par instance : voir lib/rateLimit.ts), 500 caractères par question, et le plafond de dépense posé dans la console Anthropic.
// Ce qui part : la question, quelques tours de conversation, la page, le nom de l'offre et les réglages faits / pas faits (lib/washE/etatCompte.ts, sans leur contenu). Quand la question porte sur ses rendez-vous ou son chiffre d'affaires (lib/washE/donneesLaveur.ts),
// un résumé des siens s'y ajoute, avec le PRÉNOM du client seulement (décision d'Alexandre, 2026-12-23) : jamais le nom de famille, le téléphone, l'e-mail ni l'adresse.

export const maxDuration = 30

const TEXTE_MAX = 2200

function tours(valeur: unknown): Tour[] {
  if (!Array.isArray(valeur)) return []
  return valeur
    .filter((t): t is Tour => !!t && (t.de === 'moi' || t.de === 'wash') && typeof t.texte === 'string')
    .map(t => ({ de: t.de, texte: t.texte }))
}

export async function POST(request: NextRequest) {
  const auth = await requireWasher()
  if (!auth.ok) return auth.response
  const { supabase, washerId } = auth.ctx

  const { data: washer } = await supabase.from('washers').select('*').eq('id', washerId).single()
  if (!washEOuvert(washer?.slug as string | null | undefined)) return NextResponse.json({ error: 'Indisponible' }, { status: 403 })

  const cle = process.env.ANTHROPIC_API_KEY
  if (!cle) return NextResponse.json({ error: 'Indisponible' }, { status: 503 })

  const body = await request.json().catch(() => null)
  const question = typeof body?.question === 'string' ? body.question.trim() : ''
  if (!question || question.length > MAX_QUESTION) return NextResponse.json({ error: 'Question invalide' }, { status: 400 })

  const court = rateLimit(`wash-e:${washerId}`, 15, 10 * 60 * 1000)
  const jour = rateLimit(`wash-e-jour:${washerId}`, 80, 24 * 60 * 60 * 1000)
  if (!court.ok || !jour.ok) {
    return NextResponse.json({ error: 'Trop de questions' }, { status: 429, headers: { 'Retry-After': String(Math.max(court.retryAfter, jour.retryAfter)) } })
  }

  // Lues pour CE laveur (`washerId` vient de la session, jamais du corps de la requête). Un échec de lecture ne bloque pas la réponse : Wash-E dira qu'il ne l'a pas.
  const admin = createAdminClient()
  const laveur = { ...washer, id: washerId }
  const [etat, donnees] = await Promise.all([
    chargerEtatCompte(admin, laveur).catch(e => { logger.warn('wash_e.configuration_illisible', { washerId }, e); return undefined }),
    questionSurSesDonnees(question)
      ? chargerDonneesLaveur(admin, laveur).catch(e => { logger.warn('wash_e.donnees_illisibles', { washerId }, e); return undefined })
      : undefined,
  ])

  const messages = construireMessages(tours(body?.historique), question, {
    page: typeof body?.page === 'string' ? body.page.slice(0, 200) : undefined,
    offre: typeof body?.offre === 'string' ? body.offre.slice(0, 40) : undefined,
    donnees,
    etat,
  })

  try {
    const client = new Anthropic({ apiKey: cle })
    const reponse = await client.messages.create({
      model: MODELE_WASH_E,
      max_tokens: 3000,
      // Le guide est le même à chaque question : mis en cache, il n'est facturé plein tarif que la première fois.
      system: [{ type: 'text', text: consignes({ contrats: contratsOuverts(washer?.slug), assistants: iaOuverte(washer?.slug), muse: museOuvert(washer?.slug), terrain: terrainOuvert(washer?.slug) }), cache_control: { type: 'ephemeral' } }],
      messages,
      // Réflexion adaptative (le défaut) et effort moyen : sans elle, Haiku se réfugiait dans « je passe à l'équipe » dès qu'il fallait relier deux passages du guide.
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: SCHEMA_REPONSE as unknown as Record<string, unknown> } },
    })

    logger.info('wash_e.repondu', {
      washerId,
      entree: reponse.usage.input_tokens,
      cacheLu: reponse.usage.cache_read_input_tokens ?? 0,
      cacheEcrit: reponse.usage.cache_creation_input_tokens ?? 0,
      sortie: reponse.usage.output_tokens,
    })

    if (reponse.stop_reason !== 'end_turn') {
      logger.warn('wash_e.arret_inattendu', { washerId, raison: reponse.stop_reason })
      return NextResponse.json({ error: 'Réponse indisponible' }, { status: 502 })
    }
    const bloc = reponse.content.find(b => b.type === 'text')
    const brut = bloc && bloc.type === 'text' ? JSON.parse(bloc.text) : null
    if (!brut || (brut.decision !== 'repondre' && brut.decision !== 'equipe') || typeof brut.reponse !== 'string' || !brut.reponse.trim()) {
      logger.warn('wash_e.format_inattendu', { washerId })
      return NextResponse.json({ error: 'Réponse indisponible' }, { status: 502 })
    }
    return NextResponse.json({ decision: brut.decision, reponse: nettoyerLiens(brut.reponse.trim().slice(0, TEXTE_MAX)) })
  } catch (e) {
    logger.error('wash_e.echec', { washerId }, e)
    return NextResponse.json({ error: 'Réponse indisponible' }, { status: 502 })
  }
}
