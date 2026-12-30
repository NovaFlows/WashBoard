import { NextResponse } from 'next/server'
import { errorResponse, withErrorHandling } from '@/lib/apiError'
import { corpsJson, introuvable, requeteInvalide } from '@/lib/corpsJson'
import { laveurDuRobot } from '@/lib/robot/acces'
import { MAX_APPRISES, MAX_QUESTION, MAX_REPONSE } from '@/lib/robot/regles'
import { createAdminClient } from '@/lib/supabase/admin'
import { uuidValide } from '@/lib/uuid'

// Ce que le robot a transmis, et ce que le laveur lui apprend.

const texte = (v: unknown, max: number) => (typeof v === 'string' && v.trim() && v.trim().length <= max ? v.trim() : null)

async function tropDeReponses(admin: ReturnType<typeof createAdminClient>, washerId: string) {
  const { count, error } = await admin.from('robot_questions').select('id', { count: 'exact', head: true }).eq('washer_id', washerId).not('reponse', 'is', null)
  if (error) return errorResponse('robot.questions.compte', error, { washerId })
  return (count ?? 0) >= MAX_APPRISES ? NextResponse.json({ error: 'Votre robot connaît déjà 100 réponses. Supprimez-en une pour en ajouter.' }, { status: 409 }) : null
}

/** Le laveur apprend une réponse de lui-même, sans qu'un client ait demandé. */
export const POST = withErrorHandling('robot.questions.post', async (req: Request) => {
  const acces = await laveurDuRobot()
  if (!acces.ok) return acces.response
  const { admin, washer } = acces, corps = await corpsJson(req)
  const question = texte(corps?.question, MAX_QUESTION), reponse = texte(corps?.reponse, MAX_REPONSE)
  if (!question || !reponse) return requeteInvalide()
  const plein = await tropDeReponses(admin, washer.id)
  if (plein) return plein
  const { error } = await admin.from('robot_questions').insert({ washer_id: washer.id, question, reponse, essai: false, reglee_le: new Date().toISOString() })
  return error ? errorResponse('robot.questions.ajout', error, { washerId: washer.id }) : NextResponse.json({ ok: true })
})

/** Une question transmise est réglée : avec `reponse`, le robot la retient ; sans, elle quitte seulement la liste. */
export const PATCH = withErrorHandling('robot.questions.patch', async (req: Request) => {
  const acces = await laveurDuRobot()
  if (!acces.ok) return acces.response
  const { admin, washer } = acces, corps = await corpsJson(req)
  if (typeof corps?.id !== 'string' || !uuidValide(corps.id)) return requeteInvalide()
  const reponse = corps.reponse === undefined ? undefined : texte(corps.reponse, MAX_REPONSE)
  // La question retenue peut être réécrite : celle du client est souvent trop précise pour resservir.
  const question = corps.question === undefined ? undefined : texte(corps.question, MAX_QUESTION)
  if (reponse === null || question === null) return requeteInvalide()
  const plein = reponse ? await tropDeReponses(admin, washer.id) : null
  if (plein) return plein
  const { data, error } = await admin.from('robot_questions')
    .update({ reglee_le: new Date().toISOString(), ...(reponse ? { reponse } : {}), ...(question ? { question } : {}) })
    .eq('id', corps.id).eq('washer_id', washer.id).select('id')
  if (error) return errorResponse('robot.questions.reponse', error, { washerId: washer.id })
  return data?.length ? NextResponse.json({ ok: true }) : introuvable()
})

export const DELETE = withErrorHandling('robot.questions.delete', async (req: Request) => {
  const acces = await laveurDuRobot()
  if (!acces.ok) return acces.response
  const id = new URL(req.url).searchParams.get('id') ?? ''
  if (!uuidValide(id)) return requeteInvalide()
  const { error } = await acces.admin.from('robot_questions').delete().eq('id', id).eq('washer_id', acces.washer.id)
  return error ? errorResponse('robot.questions.retrait', error, { washerId: acces.washer.id }) : NextResponse.json({ ok: true })
})
