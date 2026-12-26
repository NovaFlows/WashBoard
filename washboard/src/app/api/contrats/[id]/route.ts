import { NextResponse } from 'next/server'
import { withErrorHandling } from '@/lib/apiError'
import { uuidValide } from '@/lib/uuid'
import { laveurDesContrats } from '@/lib/contratsRoute'
import { apresReponse } from '@/lib/apresReponse'
import { arreterContrat, chargerContrat, placerDate, retirerDate } from '@/lib/contratsServeur'
import { envoyerASigner, prevenirArret } from '@/lib/contratsEnvois'

type Ctx = { params: Promise<{ id: string }> }
const non = (error: string, status: number) => NextResponse.json({ error }, { status })

async function charger(id: string) {
  const acces = await laveurDesContrats()
  if (!acces.ok) return acces
  const ctx = uuidValide(id) ? await chargerContrat(acces.admin, id) : null
  // Le contrat d'un autre laveur n'existe pas pour celui-ci.
  if (!ctx || ctx.contrat.washer_id !== acces.laveur.id) return { ok: false as const, response: non('Contrat introuvable', 404) }
  return { ok: true as const, admin: acces.admin, ...ctx }
}

/** Le laveur renvoie, arrête, ou place une date restée en attente. */
export const POST = withErrorHandling('contrats.action', async (req: Request, { params }: Ctx) => {
  const acces = await charger((await params).id)
  if (!acces.ok) return acces.response
  const { admin, contrat, laveur, fuseau } = acces
  const corps = await req.json().catch(() => null) as { action?: unknown; date?: unknown; scheduled_at?: unknown } | null

  if (corps?.action === 'envoyer') {
    if (contrat.statut !== 'envoye') return non('Ce contrat n’attend plus de signature.', 409)
    if (!contrat.email) return non('Ce client n’a pas d’e-mail. Envoyez-lui le lien par WhatsApp.', 400)
    return await envoyerASigner(admin, contrat, laveur) ? NextResponse.json({ ok: true }) : non('L’e-mail n’est pas parti. Réessayez dans un instant.', 502)
  }

  if (contrat.statut !== 'actif') return non('Ce contrat n’est plus en cours.', 409)

  if (corps?.action === 'arreter') {
    const gardes = await arreterContrat(admin, contrat, laveur, 'laveur')
    if (!gardes) return non('Ce contrat n’est plus en cours.', 409)
    await apresReponse('contrats.arret.prevenir_failed', () => prevenirArret(admin, contrat, laveur, fuseau, 'laveur', gardes))
    return NextResponse.json({ ok: true })
  }

  const date = String(corps?.date ?? '')
  if (!contrat.a_placer.includes(date)) return non('Cette date est déjà réglée.', 409)
  if (corps?.action === 'ignorer') return await retirerDate(admin, contrat, date) ? NextResponse.json({ ok: true }) : non('Enregistrement impossible. Réessayez.', 503)
  if (corps?.action === 'placer') {
    const debut = new Date(String(corps.scheduled_at ?? ''))
    if (Number.isNaN(debut.getTime()) || debut.getTime() <= Date.now()) return non('Choisissez une date à venir.', 400)
    return await placerDate(admin, contrat, laveur, fuseau, date, debut.toISOString()) ? NextResponse.json({ ok: true }) : non('Enregistrement impossible. Réessayez.', 503)
  }
  return non('Action inconnue', 400)
})

/** Efface un contrat jamais signé. Un contrat signé reste : c'est une preuve pour les deux. Celui que le laveur a saisi lui-même
 *  n'en est pas une : il s'efface une fois arrêté (ses lavages passés restent dans l'agenda). */
export const DELETE = withErrorHandling('contrats.delete', async (_req: Request, { params }: Ctx) => {
  const acces = await charger((await params).id)
  if (!acces.ok) return acces.response
  const { data, error } = await acces.admin.from('contrats').delete().eq('id', acces.contrat.id).in('statut', acces.contrat.papier?.importe ? ['arrete'] : ['envoye', 'refuse']).select('id')
  if (error) throw error
  return data?.length ? NextResponse.json({ ok: true }) : non(acces.contrat.papier?.importe ? 'Arrêtez d’abord ce contrat.' : 'Un contrat signé ne s’efface pas.', 409)
})
