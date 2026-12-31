import { NextResponse } from 'next/server'
import { withErrorHandling } from '@/lib/apiError'
import { requeteInvalide } from '@/lib/corpsJson'
import { MAX_PHOTOS, POIDS_MAX_PHOTO } from '@/lib/demandesDevis'
import { cleanupRateLimit, rateLimit } from '@/lib/rateLimit'
import { laveurDuRobot } from '@/lib/robot/acces'
import { rangerPhotosRobot } from '@/lib/robot/demandesServeur'
import { uuidValide } from '@/lib/uuid'

// Les photos que le « client » de l'essai envoie : rangées dans le stockage privé des demandes de devis. Personne ne les analyse.
export const maxDuration = 60

export const POST = withErrorHandling('robot.photos', async (req: Request) => {
  const acces = await laveurDuRobot()
  if (!acces.ok) return acces.response
  const { admin, washer } = acces
  cleanupRateLimit()
  const limite = rateLimit(`robot-photos:${washer.id}`, 20, 10 * 60_000)
  if (!limite.ok) return NextResponse.json({ error: 'Vous avez envoyé beaucoup de photos. Réessayez dans quelques minutes.' }, { status: 429, headers: { 'Retry-After': String(limite.retryAfter) } })
  const f = await req.formData().catch(() => null), conversation = f?.get('conversation')
  const photos = (f?.getAll('photos') ?? []).filter((x): x is File => x instanceof File && x.size > 0)
  if (typeof conversation !== 'string' || !uuidValide(conversation) || !photos.length || photos.length > MAX_PHOTOS) return requeteInvalide()
  if (photos.some(p => p.size > POIDS_MAX_PHOTO)) return NextResponse.json({ error: 'Une photo est trop lourde.' }, { status: 413 })
  const r = await rangerPhotosRobot(admin, washer.id, conversation, await Promise.all(photos.map(async p => new Uint8Array(await p.arrayBuffer()))))
  return r.ok ? NextResponse.json({ ok: true }, { status: 201 }) : NextResponse.json({ error: r.erreur }, { status: r.statut })
})
