import { NextResponse } from 'next/server'
import { errorResponse, withErrorHandling } from '@/lib/apiError'
import { corpsJson, requeteInvalide } from '@/lib/corpsJson'
import { laveurDuRobot } from '@/lib/robot/acces'

// Allumer ou éteindre le robot.
export const PUT = withErrorHandling('robot.put', async (req: Request) => {
  const acces = await laveurDuRobot()
  if (!acces.ok) return acces.response
  const corps = await corpsJson(req)
  if (typeof corps?.actif !== 'boolean') return requeteInvalide()
  const { admin, washer } = acces
  const { error } = await admin.from('robot_reglages').upsert({ washer_id: washer.id, actif: corps.actif, modifie_le: new Date().toISOString() }, { onConflict: 'washer_id' })
  if (error) return errorResponse('robot.reglage', error, { washerId: washer.id })
  return NextResponse.json({ actif: corps.actif })
})
